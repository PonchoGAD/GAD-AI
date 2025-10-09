import path from "node:path";
import { config } from "dotenv";

// ✅ читаем .env из КОРНЯ монорепо, а не из services/api
config({ path: path.resolve(__dirname, "../../.env") });

import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import { audit, rateLimit } from "@gad/core";
import familyRouter from "./routes/family";
import nftRouter from "./routes/nft";
import mentorRouter from "./routes/mentor";
import realtimeRouter from "./routes/realtime";

const app = express();
app.use(cors());
app.use(express.json({ limit: "5mb" }));

// simple per-user rate limit (header x-user)
app.use((req: Request, res: Response, next: NextFunction) => {
  const key = (req.headers["x-user"] as string) || "anon";
  const rl = rateLimit(`api:${key}`, 120, 60_000);
  if (!rl.allowed) return res.status(429).json({ error: "Rate limit", retryAfterMs: rl.retryAfterMs });
  next();
});

app.use("/api/family", familyRouter);
app.use("/api/nft", nftRouter);
app.use("/api/mentor", mentorRouter);
app.use("/api/realtime", realtimeRouter);

app.get("/health", (_: Request, res: Response) => res.json({ ok: true }));

const port = process.env.PORT || 8787;
app.listen(port, () => audit("api.start", { port, hasKey: !!process.env.OPENAI_API_KEY }));
