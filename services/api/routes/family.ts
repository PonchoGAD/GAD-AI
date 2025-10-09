import { Router, Request, Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { basicGuard, jsonResponse } from "@gad/core";
import { FamilyCoachResponse } from "@gad/types";

const router: Router = Router();

const system = fs.readFileSync(
  path.join(__dirname, "../../..", "packages/prompts/family.system.md"),
  "utf8"
);

router.post("/", async (req: Request, res: Response) => {
  const { message = "" } = (req.body ?? {}) as { message?: string };
  const guard = basicGuard(message);
  if (!guard.allowed) return res.status(400).json({ error: "Blocked content" });

  try {
    const data = await jsonResponse<FamilyCoachResponse>({
      system,
      user: message,
      model: "gpt-4o-mini"
    });
    res.json(data);
  } catch (e: any) {
    res.status(500).json({ error: "Family assistant failed", detail: e?.message });
  }
});

export default router;
