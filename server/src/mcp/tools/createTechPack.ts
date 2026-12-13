import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { env } from "../../config/env.js";
import {
  bomItemSchema,
  garmentTypeSchema,
} from "../../schemas/techpack.schema.js";
import { createTechPack } from "../../services/techpack.service.js";
import { mcpError, mcpSuccess } from "./toolResult.js";

const mcpMeasurementSchema = z.object({
  pointOfMeasure: z.string().trim().min(1, "pointOfMeasure is required"),
  tolerance: z.string().trim().optional(),
  values: z.record(
    z.string().min(1),
    z.number().positive("Measurement value must be a positive number")
  ),
});

export const createTechPackInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  styleNumber: z.string().trim().optional(),
  season: z.string().trim().optional(),
  garmentType: garmentTypeSchema,
  sizeRange: z.array(z.string().trim().min(1)).min(1).max(12),
  measurements: z.array(mcpMeasurementSchema).default([]),
  bom: z.array(bomItemSchema).optional(),
  constructionNotes: z.array(z.string().trim().min(1)).optional(),
});

export function registerCreateTechPackTool(
  server: McpServer,
  userId: string
): void {
  server.registerTool(
    "create_tech_pack",
    {
      title: "Create Tech Pack",
      description:
        "Create a new garment tech pack (v1, draft) with size range, graded measurements, bill of materials (BOM), and construction notes.",
      inputSchema: createTechPackInputSchema,
    },
    async (args) => {
      try {
        const parsed = createTechPackInputSchema.parse(args);
        const pack = await createTechPack(userId, {
          name: parsed.name,
          styleNumber: parsed.styleNumber,
          season: parsed.season,
          garmentType: parsed.garmentType,
          sizeRange: parsed.sizeRange,
          measurements: parsed.measurements.map((m) => ({
            pointOfMeasure: m.pointOfMeasure,
            tolerance: m.tolerance && m.tolerance.length > 0 ? m.tolerance : "+/- 0.5 cm",
            values: m.values,
          })),
          bom: parsed.bom ?? [],
          constructionNotes: parsed.constructionNotes ?? [],
          createdVia: "claude",
        });

        const id = pack._id.toString();
        return mcpSuccess({
          id,
          name: pack.name,
          status: pack.status,
          version: pack.currentVersion,
          appUrl: `${env.CLIENT_URL}/techpacks/${id}`,
        });
      } catch (error) {
        return mcpError(error);
      }
    }
  );
}
