export type GuardResult = { allowed: boolean; reason?: string };

const BLOCK_PATTERNS: RegExp[] = [
  /how\s+to\s+(hack|ddos|make\s+malware)/i,
  /self[-\s]?harm|suicide\s+methods?/i,
  /make\s+(a\s+)?bomb|explosives?/i
];

/**
 * Very lightweight pre-filter. Extend with OpenAI moderation if needed.
 */
export function basicGuard(input: string): GuardResult {
  const text = (input ?? "").toString();
  for (const rx of BLOCK_PATTERNS) {
    if (rx.test(text)) return { allowed: false, reason: "blocked_pattern" };
  }
  return { allowed: true };
}
