import { Router, Request, Response } from "express";

const router: Router = Router();

router.get("/token", (_req: Request, res: Response) => {
  const token = process.env.REALTIME_SHARED_SECRET || "dev-secret";
  res.json({ token, expiresIn: 300 });
});

export default router;
