import express, { type Express } from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env.js";
import mcpRouter from "./mcp/router.js";
import { errorHandler } from "./middleware/errorHandler.js";
import authRoutes from "./routes/auth.routes.js";
import healthRoutes from "./routes/health.routes.js";
import publicRoutes from "./routes/public.routes.js";
import techpackRoutes from "./routes/techpack.routes.js";

export function createApp(): Express {
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(express.json());

  const apiCors = cors({
    origin: env.CLIENT_URL,
    credentials: true,
  });

  app.use("/api", apiCors, healthRoutes);
  app.use("/api/auth", apiCors, authRoutes);
  app.use("/api/techpacks", apiCors, techpackRoutes);
  app.use("/api/public", apiCors, publicRoutes);

  // Allow MCP clients (Claude and MCP Inspector) over HTTPS without CLIENT_URL origin restriction
  app.use("/mcp/:mcpToken", cors(), mcpRouter);

  app.use(errorHandler);

  return app;
}
