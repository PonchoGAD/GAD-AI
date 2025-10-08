import OpenAI from "openai";

export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

/**
 * Ask the Responses API and return plain text.
 * No structured forcing here; caller decides how to parse.
 */
export async function textResponse(args: {
  model?: string;
  system: string;
  user: string;
}) {
  const { model = "gpt-4o-mini", system, user } = args;

  const resp = await openai.responses.create({
    model,
    input: [
      { role: "system", content: system },
      { role: "user", content: user }
    ]
  });

  // Prefer the helper, fallback to deep path if needed
  return resp.output_text ?? ((resp as any).output?.[0]?.content?.[0]?.text ?? "");
}

/**
 * Ask the Responses API and try to parse JSON from its output.
 * We DO NOT use response_format to avoid SDK type errors;
 * instead we parse what's returned.
 */
export async function jsonResponse<TExpected extends object = object>(args: {
  model?: string;
  system: string;
  user: string;
}) {
  const { model = "gpt-4o-mini", system, user } = args;

  const resp = await openai.responses.create({
    model,
    input: [
      { role: "system", content: system },
      { role: "user", content: user }
    ]
  });

  const raw = resp.output_text ?? ((resp as any).output?.[0]?.content?.[0]?.text ?? "{}");
  try {
    return JSON.parse(raw) as TExpected;
  } catch {
    // if not valid JSON, wrap into a default envelope
    return { error: "Invalid JSON", raw } as unknown as TExpected;
  }
}
