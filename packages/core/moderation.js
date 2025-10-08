"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.basicGuard = basicGuard;
function basicGuard(text) {
    // Simple heuristic check; add OpenAI moderation if нужно
    const banned = [/violence\s*guide/i, /self\-harm/i, /how to hack/i];
    for (const r of banned)
        if (r.test(text))
            return { allowed: false, reason: "blocked" };
    return { allowed: true };
}
