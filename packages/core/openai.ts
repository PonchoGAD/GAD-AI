import OpenAI from "openai";

export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

type JsonResponseParams = {
  system: string;
  user: string;
  model?: string;
  temperature?: number;
};

/** Extract the first top-level JSON object from a string and parse it safely. */
function extractAndParseJSON<T = unknown>(raw: string): T {
  if (!raw) throw new Error("Empty model output");

  // 1) strip code fences ```json ... ``` / ``` ... ```
  let text = raw.trim();
  const fence = /^```(?:json)?\s*([\s\S]*?)\s*```$/i;
  const m = text.match(fence);
  if (m) text = m[1].trim();

  // 2) if still has extra prose, try to slice first {...} balanced block
  if (!text.trim().startsWith("{")) {
    const first = text.indexOf("{");
    const last = text.lastIndexOf("}");
    if (first >= 0 && last > first) {
      text = text.slice(first, last + 1);
    }
  }

  // 3) final parse
  try {
    return JSON.parse(text) as T;
  } catch (e) {
    // try mild cleanup of trailing commas
    const cleaned = text
      .replace(/,\s*}/g, "}")
      .replace(/,\s*]/g, "]");
    return JSON.parse(cleaned) as T;
  }
}

/**
 * Ask a model for STRICT JSON. Robust against fences/extra prose.
 * Uses Chat Completions for maximum compatibility.
 */
export async function jsonResponse<T = unknown>({
  system,
  user,
  model = "gpt-4o-mini",
  temperature = 0.2,
}: JsonResponseParams): Promise<T> {
  const sys = [
    system.trim(),
    "",
    "Return ONLY a single valid JSON object.",
    "Do NOT include code fences, Markdown, comments, or any extra text.",
  ].join("\n");

  const resp = await openai.chat.completions.create({
    model,
    temperature,
    messages: [
      { role: "system", content: sys },
      { role: "user", content: user },
    ],
  });

  const text =
    resp.choices?.[0]?.message?.content ??
    "";

  return extractAndParseJSON<T>(text);
}
