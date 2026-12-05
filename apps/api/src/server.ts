import { app } from "./app.js";
import { connectDatabase } from "./config/database.js";
import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
async function start(): Promise<void> {
  await connectDatabase();
  const server = app.listen(env.API_PORT, () => logger.info({ port: env.API_PORT }, "QualityLoop API listening"));
  const shutdown = (signal: string) => { logger.info({ signal }, "Graceful shutdown requested"); server.close(() => { logger.info("HTTP server closed"); process.exit(0); }); setTimeout(() => process.exit(1), 10000).unref(); };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}
start().catch((error: unknown) => { logger.fatal({ err: error }, "API startup failed"); process.exit(1); });
