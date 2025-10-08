"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.audit = audit;
function audit(event, payload) {
    try {
        console.log(`[AUDIT] ${new Date().toISOString()} ${event}`, payload ?? "");
    }
    catch { }
}
