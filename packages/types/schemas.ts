export const FamilyCoachSchema = {
  type: "object",
  properties: {
    mood_tip: { type: "string" },
    family_task: { type: "string" },
    dialogue_suggestion: { type: "string" },
    safety_flag: { type: "boolean" }
  },
  required: ["mood_tip", "family_task", "dialogue_suggestion"],
  additionalProperties: false
} as const;

export const NFTRenderSchema = {
  type: "object",
  properties: {
    style: { type: "string", enum: ["Dark-Tech", "Aurora", "Golden Balance"] },
    prompt: { type: "string" },
    size: { type: "string", pattern: "^[0-9]+x[0-9]+$" },
    background: { type: "string" },
    layers: { type: "array", items: { type: "string" } },
    c2pa: { type: "boolean" }
  },
  required: ["style", "prompt", "size", "background", "layers"],
  additionalProperties: true
} as const;

export const MentorPlanSchema = {
  type: "object",
  properties: {
    day_number: { type: "number" },
    focus: { type: "string" },
    tasks: {
      type: "array",
      items: { type: "string" },
      minItems: 1,
      maxItems: 5
    },
    quote: { type: "string" }
  },
  required: ["day_number", "focus", "tasks"],
  additionalProperties: false
} as const;
