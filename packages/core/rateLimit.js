"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.rateLimit = rateLimit;
const buckets = new Map();
function rateLimit(key, limit = 60, windowMs = 60000) {
    const now = Date.now();
    const b = buckets.get(key) ?? { ts: now, count: 0 };
    if (now - b.ts > windowMs) {
        b.ts = now;
        b.count = 0;
    }
    b.count++;
    buckets.set(key, b);
    if (b.count > limit)
        return { allowed: false, retryAfterMs: b.ts + windowMs - now };
    return { allowed: true };
}
