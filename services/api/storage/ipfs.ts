import path from "node:path";

type UploadResult = {
  cid: string;
  uri: string;        // ipfs://<cid>
  gatewayUrl: string; // https gateway (best-effort)
  provider: "pinata" | "infura";
};

type PinJSONResult = UploadResult & { pinName?: string };

const PROVIDER = (process.env.IPFS_PROVIDER || "").toLowerCase() as "pinata" | "infura";
const API_URL = process.env.IPFS_API_URL || "";
const API_KEY = process.env.IPFS_API_KEY || "";
const API_SECRET = process.env.IPFS_API_SECRET || "";

// простая эвристика для выбора публичного гейтвея
function guessGateway(cid: string): string {
  if (PROVIDER === "pinata") {
    // pinata public gateway
    return `https://gateway.pinata.cloud/ipfs/${cid}`;
  }
  // infura/ipfs.io как дефолт
  return `https://ipfs.io/ipfs/${cid}`;
}

function ensureProvider() {
  if (!PROVIDER) throw new Error("IPFS_PROVIDER is not set (pinata|infura)");
  if (!API_URL) throw new Error("IPFS_API_URL is not set");
  if (!API_SECRET) throw new Error("IPFS_API_SECRET is not set");
}

/** Upload binary buffer as a file to IPFS. */
export async function ipfsUploadBuffer(
  fileName: string,
  buf: Buffer,
  contentType = "application/octet-stream"
): Promise<UploadResult> {
  ensureProvider();

  if (PROVIDER === "pinata") {
    // Pinata: POST /pinning/pinFileToIPFS  (Auth: Bearer <JWT>)
    const form = new FormData();
    // ВАЖНО: BlobPart — Uint8Array, а не Buffer (для TS типов)
    const blob = new Blob([new Uint8Array(buf)], { type: contentType });
    // File доступен в Node >= 18 (undici)
    const file = new File([blob], fileName, { type: contentType });
    form.append("file", file);

    const r = await fetch(`${API_URL}/pinning/pinFileToIPFS`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${API_SECRET}`,
      },
      body: form as any,
    });

    if (!r.ok) {
      const t = await r.text();
      throw new Error(`Pinata upload failed: ${r.status} ${r.statusText} :: ${t}`);
    }

    const data = (await r.json()) as any; // { IpfsHash, PinSize, Timestamp }
    const cid = data?.IpfsHash;
    if (!cid) throw new Error("Pinata: no IpfsHash in response");

    return {
      cid,
      uri: `ipfs://${cid}`,
      gatewayUrl: guessGateway(cid),
      provider: "pinata",
    };
  }

  // INFURA: POST /api/v0/add  (Basic Auth: ProjectID:ProjectSecret)
  const form = new FormData();
  const blob = new Blob([new Uint8Array(buf)], { type: contentType });
  const file = new File([blob], path.basename(fileName), { type: contentType });
  form.append("file", file);

  const auth = Buffer.from(`${API_KEY}:${API_SECRET}`).toString("base64");
  const addUrl = `${API_URL.replace(/\/+$/,"")}/api/v0/add?pin=true`;

  const resp = await fetch(addUrl, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}` },
    body: form as any,
  });

  if (!resp.ok) {
    const t = await resp.text();
    throw new Error(`Infura add failed: ${resp.status} ${resp.statusText} :: ${t}`);
  }

  // Ответ у инфуры может приходить как NDJSON (несколько строк JSON).
  const text = await resp.text();
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  let cid = "";
  for (const line of lines) {
    try {
      const obj = JSON.parse(line);
      cid = obj.Hash || obj.Cid?.["/"] || obj.cid || cid;
      if (cid) break;
    } catch { /* ignore */ }
  }
  if (!cid) throw new Error(`Infura: could not parse CID from response: ${text}`);

  return {
    cid,
    uri: `ipfs://${cid}`,
    gatewayUrl: guessGateway(cid),
    provider: "infura",
  };
}

/** Pin arbitrary JSON to IPFS (as a small metadata object). */
export async function ipfsPinJSON(
  obj: Record<string, any>,
  pinName?: string
): Promise<PinJSONResult> {
  ensureProvider();

  if (PROVIDER === "pinata") {
    const r = await fetch(`${API_URL}/pinning/pinJSONToIPFS`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${API_SECRET}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        pinataMetadata: pinName ? { name: pinName } : undefined,
        pinataContent: obj,
      }),
    });
    if (!r.ok) {
      const t = await r.text();
      throw new Error(`Pinata JSON failed: ${r.status} ${r.statusText} :: ${t}`);
    }
    const data = (await r.json()) as any; // { IpfsHash, PinSize, Timestamp, isDuplicate? }
    const cid = data?.IpfsHash;
    if (!cid) throw new Error("Pinata JSON: no IpfsHash in response");

    return {
      cid,
      uri: `ipfs://${cid}`,
      gatewayUrl: guessGateway(cid),
      provider: "pinata",
      pinName,
    };
  }

  // INFURA: JSON кладём как файл .json через /add
  const jsonBuf = Buffer.from(JSON.stringify(obj), "utf8");
  const up = await ipfsUploadBuffer(`${pinName || "metadata"}.json`, jsonBuf, "application/json");
  return { ...up, pinName };
}
