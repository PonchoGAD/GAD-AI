import { Router, Request, Response } from "express";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { openai, jsonResponse } from "@gad/core";
import { NFTRenderResponse } from "@gad/types";
import { toFile } from "openai/uploads";
import { ipfsUploadBuffer, ipfsPinJSON } from "../storage/ipfs";

// 👇 NEW: blockchain helpers
import { mint721WithFee, readContractSummary } from "../blockchain/eth";

const router: Router = Router();

const system = fs.readFileSync(
  path.join(__dirname, "../../..", "packages/prompts/nft.system.md"),
  "utf8"
);

// Allowed size unions per OpenAI typings
type GenSize =
  | "auto"
  | "256x256"
  | "512x512"
  | "1024x1024"
  | "1536x1024"
  | "1024x1536"
  | "1792x1024"
  | "1024x1792";

type EditSize =
  | "auto"
  | "256x256"
  | "512x512"
  | "1024x1024"
  | "1536x1024"
  | "1024x1536";

const GEN_SIZES = new Set<GenSize>([
  "auto","256x256","512x512","1024x1024","1536x1024","1024x1536","1792x1024","1024x1792",
]);
const EDIT_SIZES = new Set<EditSize>(["auto","256x256","512x512","1024x1024","1536x1024","1024x1536"]);

function normalizeGenSize(input?: string): GenSize {
  const s = (input ?? "").trim() as GenSize;
  return GEN_SIZES.has(s) ? s : "1024x1024";
}
function normalizeEditSize(input?: string): EditSize {
  const s = (input ?? "").trim() as EditSize;
  return EDIT_SIZES.has(s) ? s : "1024x1024";
}

/** Ensure folder exists */
async function ensureDir(dir: string) {
  await fsp.mkdir(dir, { recursive: true });
}
function getOutDir() {
  return process.env.OUTPUT_DIR || path.resolve(process.cwd(), "output", "images");
}

/** Save base64 PNG/JPEG to disk; returns saved path */
async function saveBase64Image(b64: string, baseName: string): Promise<string> {
  const outDir = getOutDir();
  await ensureDir(outDir);

  const cleaned = b64.includes(",") ? b64.split(",").pop()! : b64;
  const buf = Buffer.from(cleaned, "base64");

  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const filePath = path.join(outDir, `${baseName}-${ts}.png`);
  await fsp.writeFile(filePath, buf);
  return filePath;
}

/** Download image from URL to disk; returns saved path */
async function saveImageFromUrl(url: string, baseName: string): Promise<string> {
  const outDir = getOutDir();
  await ensureDir(outDir);

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: ${res.status} ${res.statusText}`);
  const buf = Buffer.from(await res.arrayBuffer());

  const ct = res.headers.get("content-type") || "";
  const ext = ct.includes("png") ? "png" : ct.includes("jpeg") || ct.includes("jpg") ? "jpg" : "png";
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const filePath = path.join(outDir, `${baseName}-${ts}.${ext}`);
  await fsp.writeFile(filePath, buf);
  return filePath;
}

/**
 * Convert input to Uploadable for OpenAI SDK (Node):
 * - remote URL -> FileLike via toFile(Buffer, name, { type })
 * - data URL   -> FileLike via toFile(Buffer, name, { type })
 * - local path -> fs.ReadStream
 * - raw base64 -> FileLike via toFile(Buffer, name, { type })
 */
async function toUploadableFile(input: string, defaultName: string): Promise<any> {
  // Remote URL
  if (/^https?:\/\//i.test(input)) {
    const r = await fetch(input);
    if (!r.ok) throw new Error(`Fetch failed: ${r.status} ${r.statusText}`);
    const ab = await r.arrayBuffer();
    const type = r.headers.get("content-type") || "application/octet-stream";
    return await toFile(Buffer.from(ab), defaultName, { type });
  }

  // Data URL
  if (/^data:/i.test(input)) {
    const [meta, b64] = input.split(",", 2);
    const type = (meta.match(/data:([^;]+);/) || [,"application/octet-stream"])[1];
    const buf = Buffer.from(b64, "base64");
    return await toFile(buf, defaultName, { type });
  }

  // Local file path
  if (fs.existsSync(input)) {
    return fs.createReadStream(input);
  }

  // Raw base64
  try {
    const buf = Buffer.from(input, "base64");
    return await toFile(buf, defaultName, { type: "application/octet-stream" });
  } catch {
    throw new Error("Unsupported image input format");
  }
}

// -------------------- SPEC --------------------
router.post("/spec", async (req: Request, res: Response) => {
  const { prompt, style = "Dark-Tech", size = "1080x1920", background = "transparent", c2pa = false } =
    (req.body ?? {}) as {
      prompt?: string;
      style?: "Dark-Tech" | "Aurora" | "Golden Balance";
      size?: string;
      background?: string;
      c2pa?: boolean;
    };

  try {
    const spec = await jsonResponse<NFTRenderResponse>({
      system,
      user: `Prompt: ${prompt}\nStyle: ${style}\nSize: ${size}\nBackground: ${background}\nC2PA: ${c2pa}`,
      model: "gpt-4o-mini",
    });
    res.json(spec);
  } catch (e: any) {
    if (process.env.OPENAI_MOCK === "1" || String(e?.message || "").includes("quota")) {
      const mock: NFTRenderResponse = {
        style: (style as any) || "Golden Balance",
        prompt: `${prompt ?? "Golden coin with soft inner glow"}. Premium, minimal, centered subject.`,
        size: "1024x1024",
        background: background || "transparent",
        layers: ["coin","aura","glow"],
        c2pa: !!c2pa
      };
      return res.json(mock);
    }
    res.status(500).json({ error: "Spec generation failed", detail: e?.message });
  }
});

// -------------------- GENERATE --------------------
router.post("/generate", async (req: Request, res: Response) => {
  const { prompt, style = "Dark-Tech", size } = (req.body ?? {}) as {
    prompt?: string; style?: "Dark-Tech" | "Aurora" | "Golden Balance"; size?: string;
  };

  try {
    const result = await openai.images.generate({
      model: "gpt-image-1",
      prompt: `${prompt ?? ""}. ${style} style. Premium, clean composition, crisp focal point.`,
      size: normalizeGenSize(size)
    });

    const item = (result as any).data?.[0];
    const b64 = item?.b64_json as string | undefined;
    const url = item?.url as string | undefined;

    if (b64) {
      const savedPath = await saveBase64Image(b64, "nft-generate");
      return res.json({ savedPath, response: "b64_json" });
    }
    if (url) {
      const savedPath = await saveImageFromUrl(url, "nft-generate");
      return res.json({ url, savedPath, response: "url" });
    }
    return res.status(500).json({ error: "No image from model (no b64_json or url)" });
  } catch (e: any) {
    if (process.env.OPENAI_MOCK === "1" || String(e?.message || "").includes("quota")) {
      const url = "https://picsum.photos/1024";
      const savedPath = await saveImageFromUrl(url, "nft-generate-mock");
      return res.json({ url, savedPath, mock: true });
    }
    res.status(500).json({ error: "Image generation failed", detail: e?.message });
  }
});

// -------------------- EDIT --------------------
router.post("/edit", async (req: Request, res: Response) => {
  const { baseUrl, maskUrl, prompt, size } = (req.body ?? {}) as {
    baseUrl?: string; maskUrl?: string; prompt?: string; size?: string;
  };
  if (!baseUrl || !maskUrl) return res.status(400).json({ error: "baseUrl and maskUrl are required" });

  try {
    const imageFile = await toUploadableFile(baseUrl, "image.png");
    const maskFile  = await toUploadableFile(maskUrl,  "mask.png");

    const edited = await openai.images.edit({
      model: "gpt-image-1",
      image: imageFile as any,
      mask: maskFile as any,
      prompt: prompt ?? "",
      size: normalizeEditSize(size)
    });

    const item = (edited as any).data?.[0];
    const b64 = item?.b64_json as string | undefined;
    const url = item?.url as string | undefined;

    if (b64) {
      const savedPath = await saveBase64Image(b64, "nft-edit");
      return res.json({ savedPath, response: "b64_json" });
    }
    if (url) {
      const savedPath = await saveImageFromUrl(url, "nft-edit");
      return res.json({ url, savedPath, response: "url" });
    }
    return res.status(500).json({ error: "No edited image from model" });
  } catch (e: any) {
    if (process.env.OPENAI_MOCK === "1" || String(e?.message || "").includes("quota")) {
      const url = "https://picsum.photos/1024";
      const savedPath = await saveImageFromUrl(url, "nft-edit-mock");
      return res.json({ url, savedPath, mock: true });
    }
    res.status(500).json({ error: "Image edit failed", detail: e?.message });
  }
});

// -------------------- UPLOAD (to IPFS) --------------------
router.post("/upload", async (req: Request, res: Response) => {
  try {
    const { url, dataUrl, base64, fileName = "asset.png", contentType = "image/png" } =
      (req.body ?? {}) as {
        url?: string;
        dataUrl?: string;
        base64?: string;
        fileName?: string;
        contentType?: string;
      };

    let buf: Buffer | null = null;

    if (url) {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`Fetch failed: ${r.status} ${r.statusText}`);
      const ab = await r.arrayBuffer();
      buf = Buffer.from(ab);
    } else if (dataUrl) {
      const [, b64] = dataUrl.split(",", 2);
      if (!b64) throw new Error("Invalid dataUrl");
      buf = Buffer.from(b64, "base64");
    } else if (base64) {
      buf = Buffer.from(base64, "base64");
    } else {
      return res.status(400).json({ error: "Provide one of: url | dataUrl | base64" });
    }

    const result = await ipfsUploadBuffer(fileName, buf!, contentType);
    return res.status(201).json(result);
  } catch (e: any) {
    return res.status(500).json({ error: "Upload failed", detail: e?.message });
  }
});

// -------------------- Pin JSON metadata to IPFS --------------------
router.post("/pin-json", async (req: Request, res: Response) => {
  try {
    const { metadata, name } = (req.body ?? {}) as { metadata?: any; name?: string };
    if (!metadata || typeof metadata !== "object") {
      return res.status(400).json({ error: "metadata object is required" });
    }
    const result = await ipfsPinJSON(metadata, name || "gad-nft-metadata");
    return res.status(201).json(result);
  } catch (e: any) {
    return res.status(500).json({ error: "Pin JSON failed", detail: e?.message });
  }
});

// ==================== NEW ENDPOINTS FOR CHAIN/NFT ====================

// --- GET /api/nft/config : summary for UI (fee, next token id, address, chain)
router.get("/config", async (_req: Request, res: Response) => {
  try {
    const info = await readContractSummary();
    return res.json(info);
  } catch (e: any) {
    return res.status(500).json({ error: "Config read failed", detail: e?.message });
  }
});

// --- POST /api/nft/mint : mint with fee (reads fee from contract if not provided)
router.post("/mint", async (req: Request, res: Response) => {
  try {
    const { to, metadataCid, tokenURI, feeWei } = (req.body ?? {}) as {
      to?: string;
      metadataCid?: string;
      tokenURI?: string;
      feeWei?: string; // optional override, string in wei
    };

    if (!to) return res.status(400).json({ error: "'to' (recipient) is required" });
    const uri = tokenURI || (metadataCid ? `ipfs://${metadataCid}` : undefined);
    if (!uri) return res.status(400).json({ error: "Provide tokenURI or metadataCid" });

    const fee = feeWei ? BigInt(feeWei) : undefined;
    const result = await mint721WithFee(to, uri, fee);

    // optional: save to Firestore when enabled
    if (process.env.SAVE_MINT_TO_DB === "1") {
      try {
        const { getFirestore } = await import("firebase-admin/firestore");
        const db = getFirestore();
        await db.collection("nft").doc(result.hash).set({
          to,
          tokenURI: uri,
          tokenId: result.tokenId,
          txHash: result.hash,
          status: result.status,
          chainId: result.chainId,
          valueWei: result.valueSentWei,
          createdAt: new Date().toISOString()
        });
      } catch (e: any) {
        console.warn("[mint] failed to save to Firestore:", e?.message);
      }
    }

    return res.status(201).json(result);
  } catch (e: any) {
    return res.status(500).json({ error: "Mint failed", detail: e?.message });
  }
});

export default router;
