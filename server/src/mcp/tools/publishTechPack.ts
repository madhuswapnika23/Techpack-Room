import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { env } from "../../config/env.js";
import { publishTechPack } from "../../services/techpack.service.js";
import { mcpError, mcpSuccess } from "./toolResult.js";

export const publishTechPackInputSchema = z.object({
  id: z.string().trim().min(1, "Tech pack ID is required"),
});

export function registerPublishTechPackTool(
  server: McpServer,
  userId: string
): void {
  server.registerTool(
    "publish_tech_pack",
    {
      title: "Publish Tech Pack",
      description:
        "Publish a tech pack so a factory can review it via a public link. Idempotent: reuses the existing publicToken if already published and returns factoryUrl.",
      inputSchema: publishTechPackInputSchema,
    },
    async (args) => {
      try {
        const parsed = publishTechPackInputSchema.parse(args);
        const pack = await publishTechPack(userId, parsed.id);
        const id = pack._id.toString();

        return mcpSuccess({
          id,
          name: pack.name,
          status: pack.status,
          version: pack.currentVersion,
          factoryUrl: `${env.PUBLIC_APP_URL}/factory/${pack.publicToken}`,
          appUrl: `${env.CLIENT_URL}/techpacks/${id}`,
        });
      } catch (error) {
        return mcpError(error);
      }
    }
  );
}
