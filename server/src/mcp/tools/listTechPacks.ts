import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { env } from "../../config/env.js";
import { garmentTypeSchema } from "../../schemas/techpack.schema.js";
import { listTechPacks } from "../../services/techpack.service.js";
import { mcpError, mcpSuccess } from "./toolResult.js";

export const listTechPacksInputSchema = z.object({
  status: z
    .enum(["draft", "published", "changes_requested", "approved"])
    .optional(),
  garmentType: garmentTypeSchema.optional(),
  search: z.string().trim().optional(),
  limit: z.number().int().positive().max(100).optional(),
});

export function registerListTechPacksTool(
  server: McpServer,
  userId: string
): void {
  server.registerTool(
    "list_tech_packs",
    {
      title: "List Tech Packs",
      description:
        "List the brand's tech packs, optionally filtered by status, garmentType, search term, or limit.",
      inputSchema: listTechPacksInputSchema,
    },
    async (args) => {
      try {
        const parsed = listTechPacksInputSchema.parse(args);
        const packs = await listTechPacks(userId, parsed);

        return mcpSuccess({
          techPacks: packs.map((pack) => {
            const id = pack._id.toString();
            return {
              id,
              name: pack.name,
              styleNumber: pack.styleNumber,
              season: pack.season,
              garmentType: pack.garmentType,
              status: pack.status,
              version: pack.currentVersion,
              updatedAt: pack.updatedAt,
              appUrl: `${env.CLIENT_URL}/techpacks/${id}`,
            };
          }),
        });
      } catch (error) {
        return mcpError(error);
      }
    }
  );
}
