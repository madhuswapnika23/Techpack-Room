import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { env } from "../../config/env.js";
import { FactoryReview } from "../../models/FactoryReview.js";
import { getTechPack } from "../../services/techpack.service.js";
import { mcpError, mcpSuccess } from "./toolResult.js";

export const getTechPackInputSchema = z.object({
  id: z.string().trim().min(1, "Tech pack ID is required"),
});

export function registerGetTechPackTool(
  server: McpServer,
  userId: string
): void {
  server.registerTool(
    "get_tech_pack",
    {
      title: "Get Tech Pack",
      description:
        "Fetch full details of a tech pack by ID, including measurements, BOM, construction notes, latest 5 factory reviews, and factoryUrl when published.",
      inputSchema: getTechPackInputSchema,
    },
    async (args) => {
      try {
        const parsed = getTechPackInputSchema.parse(args);
        const pack = await getTechPack(userId, parsed.id);
        const reviews = await FactoryReview.find({ techPack: pack._id })
          .sort({ createdAt: -1 })
          .limit(5);

        const id = pack._id.toString();
        const factoryUrl =
          pack.publicToken && pack.publishedAt
            ? `${env.PUBLIC_APP_URL}/factory/${pack.publicToken}`
            : undefined;

        return mcpSuccess({
          id,
          name: pack.name,
          styleNumber: pack.styleNumber,
          season: pack.season,
          garmentType: pack.garmentType,
          sizeRange: pack.sizeRange,
          measurements: pack.measurements,
          bom: pack.bom,
          constructionNotes: pack.constructionNotes,
          status: pack.status,
          version: pack.currentVersion,
          publishedAt: pack.publishedAt,
          appUrl: `${env.CLIENT_URL}/techpacks/${id}`,
          ...(factoryUrl ? { factoryUrl } : {}),
          reviews: reviews.map((r) => ({
            versionNumber: r.versionNumber,
            decision: r.decision,
            comment: r.comment,
            reviewerName: r.reviewerName,
            createdAt: r.createdAt,
          })),
        });
      } catch (error) {
        return mcpError(error);
      }
    }
  );
}
