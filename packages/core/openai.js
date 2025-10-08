"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.openai = void 0;
exports.jsonResponse = jsonResponse;
exports.textResponse = textResponse;
const openai_1 = __importDefault(require("openai"));
exports.openai = new openai_1.default({
    apiKey: process.env.OPENAI_API_KEY
});
async function jsonResponse(args) {
    const { model = "gpt-4o-mini", system, user } = args;
    const resp = await exports.openai.responses.create({
        model,
        input: [
            { role: "system", content: system },
            { role: "user", content: user }
        ],
        response_format: { type: "json_object" }
    });
    const text = resp.output_text ?? resp.output?.[0]?.content?.[0]?.text ?? "{}";
    return JSON.parse(text);
}
async function textResponse(args) {
    const { model = "gpt-4o-mini", system, user } = args;
    const resp = await exports.openai.responses.create({
        model,
        input: [
            { role: "system", content: system },
            { role: "user", content: user }
        ]
    });
    return resp.output_text ?? "";
}
