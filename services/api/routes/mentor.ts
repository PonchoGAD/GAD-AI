import { Router } from "express";
import fs from "node:fs";
import path from "node:path";
import { jsonResponse } from "@gad/core";
import { MentorPlanResponse } from "@gad/types";

const router = Router();
const system = fs.readFileSync(
  path.join(__dirname, "../../..", "packages/prompts/mentor.system.md"),
  "utf8"
);

router.post("/", async (req, res) => {
  const { day = 1, goal = "awareness" } = req.body ?? {};
  try {
    const data = await jsonResponse<MentorPlanResponse>({
      system,
      user: `Today is day ${day}. Goal: ${goal}.`,
      model: "gpt-4o-mini"
    });
    res.json(data);
  } catch (e: any) {
    res.status(500).json({ error: "Mentor failed", detail: e?.message });
  }
});

export default Router().use("/", router);
