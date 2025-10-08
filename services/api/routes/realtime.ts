import { Router } from "express";

const router = Router();

router.get("/token", (req, res) => {
  const token = process.env.REALTIME_SHARED_SECRET || "dev-secret";
  res.json({ token, expiresIn: 300 });
});

export default Router().use("/", router);
