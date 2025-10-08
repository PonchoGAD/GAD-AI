export function audit(event: string, payload?: unknown) {
  try {
    const ts = new Date().toISOString();
    // keep logs minimal; attach payload only if small
    console.log(`[AUDIT] ${ts} ${event}`, payload ?? "");
  } catch {
    /* noop */
  }
}
