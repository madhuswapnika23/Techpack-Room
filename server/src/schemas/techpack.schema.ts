import { z } from "zod";

export const garmentTypeSchema = z.enum([
  "top",
  "bottom",
  "dress",
  "outerwear",
  "other",
]);

export const measurementSchema = z.object({
  pointOfMeasure: z.string().trim().min(1, "pointOfMeasure is required"),
  tolerance: z.string().trim().min(1, "tolerance is required"),
  values: z.record(
    z.string().min(1),
    z.number().positive("Measurement value must be a positive number")
  ),
});

export const bomItemSchema = z.object({
  item: z.string().trim().min(1, "BOM item is required"),
  material: z.string().trim().min(1, "BOM material is required"),
  quantity: z.number().positive("BOM quantity must be a positive number"),
  unit: z.string().trim().min(1, "BOM unit is required"),
  supplier: z.string().trim().min(1, "BOM supplier is required"),
});

export const sizeRangeSchema = z
  .array(z.string().trim().min(1, "Size label cannot be empty"))
  .min(1, "sizeRange must contain at least one size");

export function findInvalidMeasurementSizeKeys(
  measurements: Array<{ pointOfMeasure: string; values: Record<string, number> }>,
  sizeRange: string[]
): string[] {
  const allowed = new Set(sizeRange);
  const invalid: string[] = [];

  for (const measurement of measurements) {
    for (const sizeKey of Object.keys(measurement.values)) {
      if (!allowed.has(sizeKey)) {
        invalid.push(`${measurement.pointOfMeasure}:${sizeKey}`);
      }
    }
  }

  return invalid;
}

const baseTechPackFields = {
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(120, "Name must be at most 120 characters"),
  styleNumber: z.string().trim().optional(),
  season: z.string().trim().optional(),
  garmentType: garmentTypeSchema,
  sizeRange: sizeRangeSchema,
  measurements: z.array(measurementSchema).default([]),
  bom: z.array(bomItemSchema).default([]),
  constructionNotes: z.array(z.string().trim().min(1)).default([]),
  createdVia: z.enum(["claude", "app"]).default("app"),
};

export const createTechPackSchema = z
  .object(baseTechPackFields)
  .superRefine((data, ctx) => {
    const invalid = findInvalidMeasurementSizeKeys(data.measurements, data.sizeRange);
    if (invalid.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["measurements"],
        message: `Measurement size keys must exist in sizeRange. Invalid: ${invalid.join(", ")}`,
      });
    }
  });

export const updateTechPackSchema = z
  .object({
    name: baseTechPackFields.name.optional(),
    styleNumber: z.string().trim().optional(),
    season: z.string().trim().optional(),
    garmentType: garmentTypeSchema.optional(),
    sizeRange: sizeRangeSchema.optional(),
    measurements: z.array(measurementSchema).optional(),
    bom: z.array(bomItemSchema).optional(),
    constructionNotes: z.array(z.string().trim().min(1)).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.sizeRange && data.measurements) {
      const invalid = findInvalidMeasurementSizeKeys(data.measurements, data.sizeRange);
      if (invalid.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["measurements"],
          message: `Measurement size keys must exist in sizeRange. Invalid: ${invalid.join(", ")}`,
        });
      }
    }
  });

export type CreateTechPackInput = z.input<typeof createTechPackSchema>;
export type UpdateTechPackInput = z.input<typeof updateTechPackSchema>;
