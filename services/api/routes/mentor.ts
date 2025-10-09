import { Router, Request, Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { jsonResponse } from "@gad/core";
import { MentorPlanResponse } from "@gad/types";

const router: Router = Router();

const system = fs.readFileSync(
  path.join(__dirname, "../../..", "packages/prompts/mentor.system.md"),
  "utf8"
);

router.post("/", async (req: Request, res: Response) => {
  const { day = 1, goal = "awareness" } = (req.body ?? {}) as { day?: number; goal?: string };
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

export default router;
