import { Router } from "express";
import { databaseReady } from "../config/database.js";
export const healthRouter = Router();
healthRouter.get("/", (_req, res) => { const ready = databaseReady(); res.status(ready ? 200 : 503).json({ status: ready ? "ok" : "degraded", service: "qualityloop-api", timestamp: new Date().toISOString(), dependencies: { database: ready ? "connected" : "unavailable" } }); });
healthRouter.get("/live", (_req, res) => { res.status(200).json({ status: "alive" }); });
