import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { Router, type NextFunction, type Request, type Response } from "express";
import { resolveMcpToken } from "../services/auth.service.js";
import { ServiceError } from "../services/techpack.service.js";
import { createMcpServer } from "./server.js";

const router = Router({ mergeParams: true });

function getTokenParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

router.all("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const mcpToken = getTokenParam(req.params.mcpToken);
    let userId: string;
    try {
      userId = await resolveMcpToken(mcpToken);
    } catch (error) {
      if (error instanceof ServiceError && error.statusCode === 401) {
        res.status(401).json({
          error: { message: "Invalid MCP token" },
        });
        return;
      }
      throw error;
    }

    const server = createMcpServer(userId);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    res.on("close", () => {
      void transport.close();
      void server.close();
    });

    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    if (!res.headersSent) {
      next(error);
    }
  }
});

export default router;
