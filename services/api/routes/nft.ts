import { Router } from "express";
import fs from "node:fs";
import path from "node:path";
import { openai, jsonResponse } from "@gad/core";
import { NFTRenderResponse } from "@gad/types";

const router = Router();
const system = fs.readFileSync(
  path.join(__dirname, "../../..", "packages/prompts/nft.system.md"),
  "utf8"
);

// Step 1: get structured render spec
router.post("/spec", async (req, res) => {
  const {
    prompt,
    style = "Dark-Tech",
    size = "1080x1920",
    background = "transparent",
    c2pa = false
  } = req.body ?? {};

  try {
    const spec = await jsonResponse<NFTRenderResponse>({
      system,
      user: `Prompt: ${prompt}\nStyle: ${style}\nSize: ${size}\nBackground: ${background}\nC2PA: ${c2pa}`,
      model: "gpt-4o-mini"
    });
    res.json(spec);
  } catch (e: any) {
    res.status(500).json({ error: "Spec generation failed", detail: e?.message });
  }
});

// Step 2: generate an image
router.post("/generate", async (req, res) => {
  const { prompt, style = "Dark-Tech", size = "1080x1920" } = req.body ?? {};

  try {
    const result = await openai.images.generate({
      model: "gpt-image-1",
      prompt: `${prompt}. ${style} style. Premium, clean composition, crisp focal point.`,
      size
    });

    const url = (result as any).data?.[0]?.url;
    if (!url) return res.status(500).json({ error: "No image URL returned" });
    res.json({ url });
  } catch (e: any) {
    res.status(500).json({ error: "Image generation failed", detail: e?.message });
  }
});

// Step 3: edit with mask (transparent background, etc.)
router.post("/edit", async (req, res) => {
  const { baseUrl, maskUrl, prompt, size = "1080x1920" } = req.body ?? {};
  if (!baseUrl || !maskUrl) {
    return res.status(400).json({ error: "baseUrl and maskUrl are required" });
    }

  try {
    // NOTE: openai.images.edit (NOT edits)
    const edited = await openai.images.edit({
      model: "gpt-image-1",
      image: baseUrl,
      mask: maskUrl,
      prompt,
      size
    });

    const url = (edited as any).data?.[0]?.url;
    if (!url) return res.status(500).json({ error: "No edited image URL returned" });
    res.json({ url });
  } catch (e: any) {
    res.status(500).json({ error: "Image edit failed", detail: e?.message });
  }
});

export default Router().use("/", router);
