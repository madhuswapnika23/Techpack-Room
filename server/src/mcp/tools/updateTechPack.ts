import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { env } from "../../config/env.js";
import {
  bomItemSchema,
  garmentTypeSchema,
} from "../../schemas/techpack.schema.js";
import { updateTechPack } from "../../services/techpack.service.js";
import { mcpError, mcpSuccess } from "./toolResult.js";

const mcpMeasurementUpdateSchema = z.object({
  pointOfMeasure: z.string().trim().min(1, "pointOfMeasure is required"),
  tolerance: z.string().trim().optional(),
  values: z.record(
    z.string().min(1),
    z.number().positive("Measurement value must be a positive number")
  ),
});

export const updateTechPackInputSchema = z.object({
  id: z.string().trim().min(1, "Tech pack ID is required"),
  changeSummary: z.string().trim().min(1, "changeSummary is required"),
  name: z.string().trim().min(1).max(120).optional(),
  styleNumber: z.string().trim().optional(),
  season: z.string().trim().optional(),
  garmentType: garmentTypeSchema.optional(),
  sizeRange: z.array(z.string().trim().min(1)).min(1).max(12).optional(),
  measurements: z.array(mcpMeasurementUpdateSchema).optional(),
  bom: z.array(bomItemSchema).optional(),
  constructionNotes: z.array(z.string().trim().min(1)).optional(),
});

export function registerUpdateTechPackTool(
  server: McpServer,
  userId: string
): void {
  server.registerTool(
    "update_tech_pack",
    {
      title: "Update Tech Pack",
      description:
        "Update an existing tech pack with a required changeSummary. Increments the version and creates a snapshot when fields actually change; returns a changed boolean.",
      inputSchema: updateTechPackInputSchema,
    },
    async (args) => {
      try {
        const parsed = updateTechPackInputSchema.parse(args);
        const { id, changeSummary, measurements, ...rest } = parsed;

        const result = await updateTechPack(
          userId,
          id,
          changeSummary,
          {
            ...rest,
            ...(measurements
              ? {
                  measurements: measurements.map((m) => ({
                    pointOfMeasure: m.pointOfMeasure,
                    tolerance:
                      m.tolerance && m.tolerance.length > 0
                        ? m.tolerance
                        : "+/- 0.5 cm",
                    values: m.values,
                  })),
                }
              : {}),
          },
          "claude"
        );

        const packId = result.techPack._id.toString();
        return mcpSuccess({
          changed: result.changed,
          id: packId,
          name: result.techPack.name,
          status: result.techPack.status,
          version: result.techPack.currentVersion,
          appUrl: `${env.CLIENT_URL}/techpacks/${packId}`,
        });
      } catch (error) {
        return mcpError(error);
      }
    }
  );
}
