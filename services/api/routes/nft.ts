// services/api/routes/nft.ts
import { Router, Request, Response } from "express";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { openai, jsonResponse } from "@gad/core";
import { NFTRenderResponse } from "@gad/types";
import { toFile } from "openai/uploads";
import { ipfsUploadBuffer, ipfsPinJSON } from "../storage/ipfs";
import { readContractSummary } from "../blockchain/eth";

const router: Router = Router();

const system = fs.readFileSync(
  path.join(__dirname, "../../..", "packages/prompts/nft.system.md"),
  "utf8"
);

// ---------- Размеры ----------
type GenSize =
  | "auto" | "256x256" | "512x512" | "1024x1024"
  | "1536x1024" | "1024x1536" | "1792x1024" | "1024x1792";
type EditSize = "auto" | "256x256" | "512x512" | "1024x1024" | "1536x1024" | "1024x1536";

const GEN_SIZES = new Set<GenSize>([
  "auto","256x256","512x512","1024x1024","1536x1024","1024x1536","1792x1024","1024x1792"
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

// ---------- Helpers ----------
async function ensureDir(dir: string) { await fsp.mkdir(dir, { recursive: true }); }
function getOutDir() {
  return process.env.OUTPUT_DIR || path.resolve(process.cwd(), "output", "images");
}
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
async function saveImageFromUrl(url: string, baseName: string): Promise<string> {
  const outDir = getOutDir();
  await ensureDir(outDir);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: ${res.status} ${res.statusText}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const ct = res.headers.get("content-type") || "";
  const ext = ct.includes("png") ? "png" : ct.includes("jpeg") ? "jpg" : "png";
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const filePath = path.join(outDir, `${baseName}-${ts}.${ext}`);
  await fsp.writeFile(filePath, buf);
  return filePath;
}

// ---------- toUploadableFile ----------
async function toUploadableFile(input: string, defaultName: string): Promise<any> {
  if (/^https?:\/\//i.test(input)) {
    const r = await fetch(input);
    if (!r.ok) throw new Error(`Fetch failed: ${r.status} ${r.statusText}`);
    const ab = await r.arrayBuffer();
    const type = r.headers.get("content-type") || "application/octet-stream";
    return await toFile(Buffer.from(ab), defaultName, { type });
  }
  if (/^data:/i.test(input)) {
    const [meta, b64] = input.split(",", 2);
    const type = (meta.match(/data:([^;]+);/) || [,"application/octet-stream"])[1];
    const buf = Buffer.from(b64, "base64");
    return await toFile(buf, defaultName, { type });
  }
  if (fs.existsSync(input)) return fs.createReadStream(input);
  try {
    const buf = Buffer.from(input, "base64");
    return await toFile(buf, defaultName, { type: "application/octet-stream" });
  } catch {
    throw new Error("Unsupported image input format");
  }
}

// ---------- SPEC ----------
router.post("/spec", async (req: Request, res: Response) => {
  const { prompt, style = "Dark-Tech", size = "1080x1920", background = "transparent", c2pa = false } =
    (req.body ?? {}) as any;

  try {
    const spec = await jsonResponse<NFTRenderResponse>({
      system,
      user: `Prompt: ${prompt}\nStyle: ${style}\nSize: ${size}\nBackground: ${background}\nC2PA: ${c2pa}`,
      model: "gpt-4o-mini",
    });
    res.json(spec);
  } catch (e: any) {
    if (process.env.OPENAI_MOCK === "1" || String(e?.message || "").includes("quota")) {
      return res.json({
        style,
        prompt: `${prompt ?? "Golden coin with soft inner glow"}`,
        size: "1024x1024",
        background,
        layers: ["coin", "aura", "glow"],
        c2pa,
      });
    }
    res.status(500).json({ error: "Spec generation failed", detail: e?.message });
  }
});

// ---------- GENERATE ----------
router.post("/generate", async (req: Request, res: Response) => {
  const { prompt, style = "Dark-Tech", size } = (req.body ?? {}) as any;
  try {
    const result = await openai.images.generate({
      model: "gpt-image-1",
      prompt: `${prompt ?? ""}. ${style} style.`,
      size: normalizeGenSize(size)
    });

    const item = (result as any).data?.[0];
    const b64 = item?.b64_json;
    const url = item?.url;
    if (b64) {
      const savedPath = await saveBase64Image(b64, "nft-gen");
      return res.json({ savedPath, response: "b64_json" });
    }
    if (url) {
      const savedPath = await saveImageFromUrl(url, "nft-gen");
      return res.json({ url, savedPath, response: "url" });
    }
    res.status(500).json({ error: "No image" });
  } catch (e: any) {
    res.status(500).json({ error: "Image generation failed", detail: e?.message });
  }
});

// ---------- EDIT ----------
router.post("/edit", async (req: Request, res: Response) => {
  const { baseUrl, maskUrl, prompt, size } = (req.body ?? {}) as any;
  if (!baseUrl || !maskUrl) return res.status(400).json({ error: "baseUrl and maskUrl required" });

  try {
    const imageFile = await toUploadableFile(baseUrl, "image.png");
    const maskFile = await toUploadableFile(maskUrl, "mask.png");

    const edited = await openai.images.edit({
      model: "gpt-image-1",
      image: imageFile as any,
      mask: maskFile as any,
      prompt: prompt ?? "",
      size: normalizeEditSize(size)
    });

    const item = (edited as any).data?.[0];
    const b64 = item?.b64_json;
    const url = item?.url;
    if (b64) {
      const savedPath = await saveBase64Image(b64, "nft-edit");
      return res.json({ savedPath });
    }
    if (url) {
      const savedPath = await saveImageFromUrl(url, "nft-edit");
      return res.json({ url, savedPath });
    }
    res.status(500).json({ error: "No edited image" });
  } catch (e: any) {
    res.status(500).json({ error: "Edit failed", detail: e?.message });
  }
});

// ---------- UPLOAD ----------
router.post("/upload", async (req: Request, res: Response) => {
  try {
    const { url, dataUrl, base64, fileName = "asset.png", contentType = "image/png" } = (req.body ?? {}) as any;
    let buf: Buffer | null = null;
    if (url) {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`Fetch failed: ${r.status}`);
      buf = Buffer.from(await r.arrayBuffer());
    } else if (dataUrl) {
      const [, b64] = dataUrl.split(",", 2);
      buf = Buffer.from(b64, "base64");
    } else if (base64) {
      buf = Buffer.from(base64, "base64");
    } else {
      return res.status(400).json({ error: "Provide url | dataUrl | base64" });
    }
    const result = await ipfsUploadBuffer(fileName, buf!, contentType);
    res.status(201).json(result);
  } catch (e: any) {
    res.status(500).json({ error: "Upload failed", detail: e?.message });
  }
});

// ---------- PIN JSON ----------
router.post("/pin-json", async (req: Request, res: Response) => {
  try {
    const { metadata, name } = (req.body ?? {}) as any;
    if (!metadata) return res.status(400).json({ error: "metadata required" });
    const result = await ipfsPinJSON(metadata, name || "gad-nft-metadata");
    res.status(201).json(result);
  } catch (e: any) {
    res.status(500).json({ error: "Pin JSON failed", detail: e?.message });
  }
});

// ---------- CONFIG ----------
router.get("/config", async (_req: Request, res: Response) => {
  try {
    const info = await readContractSummary();
    res.json(info);
  } catch (e: any) {
    res.status(500).json({ error: "Config read failed", detail: e?.message });
  }
});

// ---------- MINT (DISABLED ON SERVER) ----------
router.post("/mint", (_req: Request, res: Response) => {
  return res.status(403).json({
    error: "Server-side mint disabled",
    detail: "Use client-side mintWithFee(to, tokenURI, { value: mintFeeWei }) from user's wallet"
  });
});

export default router;
