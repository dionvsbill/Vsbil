import { Router, type Request, type Response } from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { attachBusinessStream } from "../services/businessRealtime.js";

const router = Router();

router.get("/", requireAuth, (req: Request, res: Response) => {
  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  res.write(`event: ready\ndata: {"connected":true}\n\n`);
  const detach = attachBusinessStream(req.user!.id, res);
  const heartbeat = setInterval(() => {
    if (!res.destroyed && !res.writableEnded) res.write(": keep-alive\n\n");
  }, 25_000);

  req.on("close", () => {
    clearInterval(heartbeat);
    detach();
  });
});

export default router;
