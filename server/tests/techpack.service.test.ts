import mongoose, { Types } from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { TechPack } from "../src/models/TechPack.js";
import { TechPackVersion } from "../src/models/TechPackVersion.js";
import {
  createTechPack,
  getTechPack,
  listTechPacks,
  ServiceError,
  updateTechPack,
} from "../src/services/techpack.service.js";

let mongoServer: MongoMemoryServer;

const ownerA = new Types.ObjectId();
const ownerB = new Types.ObjectId();

const baseInput = {
  name: "Classic Crewneck Tee",
  styleNumber: "ST-101",
  season: "SS26",
  garmentType: "top" as const,
  sizeRange: ["S", "M", "L"],
  measurements: [
    {
      pointOfMeasure: "Chest Width",
      tolerance: "+/- 0.5 cm",
      values: { S: 48, M: 51, L: 54 },
    },
  ],
  bom: [
    {
      item: "Main Fabric",
      material: "100% Organic Cotton Jersey 180gsm",
      quantity: 1.4,
      unit: "meters",
      supplier: "EcoTextiles Ltd",
    },
  ],
  constructionNotes: ["Double needle hem", "Reinforced shoulder tape"],
  createdVia: "app" as const,
};

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

beforeEach(async () => {
  await TechPack.deleteMany({});
  await TechPackVersion.deleteMany({});
});

describe("techpack.service", () => {
  it("create produces version 1 and one version record", async () => {
    const pack = await createTechPack(ownerA, baseInput);

    expect(pack.currentVersion).toBe(1);
    expect(pack.status).toBe("draft");
    expect(pack.name).toBe(baseInput.name);

    const versions = await TechPackVersion.find({ techPack: pack._id }).sort({
      versionNumber: 1,
    });
    expect(versions).toHaveLength(1);
    expect(versions[0].versionNumber).toBe(1);
    expect(versions[0].changeSummary).toBe("Created");
    expect(versions[0].changedBy).toBe("user");
  });

  it("update creates version 2 with the changeSummary", async () => {
    const pack = await createTechPack(ownerA, baseInput);

    const result = await updateTechPack(
      ownerA,
      pack._id.toString(),
      "Updated chest measurements",
      {
        measurements: [
          {
            pointOfMeasure: "Chest Width",
            tolerance: "+/- 0.5 cm",
            values: { S: 49, M: 52, L: 55 },
          },
        ],
      },
      "claude"
    );

    expect(result.changed).toBe(true);
    expect(result.techPack.currentVersion).toBe(2);

    const versions = await TechPackVersion.find({ techPack: pack._id }).sort({
      versionNumber: 1,
    });
    expect(versions).toHaveLength(2);
    expect(versions[1].versionNumber).toBe(2);
    expect(versions[1].changeSummary).toBe("Updated chest measurements");
    expect(versions[1].changedBy).toBe("claude");
  });

  it("update with identical fields returns changed false and creates no version", async () => {
    const pack = await createTechPack(ownerA, baseInput);

    const result = await updateTechPack(
      ownerA,
      pack._id.toString(),
      "No-op update",
      {
        name: baseInput.name,
        sizeRange: ["S", "M", "L"],
        measurements: [
          {
            pointOfMeasure: "Chest Width",
            tolerance: "+/- 0.5 cm",
            values: { L: 54, M: 51, S: 48 },
          },
        ],
      },
      "user"
    );

    expect(result.changed).toBe(false);
    expect(result.techPack.currentVersion).toBe(1);

    const versions = await TechPackVersion.find({ techPack: pack._id });
    expect(versions).toHaveLength(1);
  });

  it("invalid size key in measurements is rejected", async () => {
    await expect(
      createTechPack(ownerA, {
        ...baseInput,
        measurements: [
          {
            pointOfMeasure: "Chest Width",
            tolerance: "+/- 0.5 cm",
            values: { S: 48, XL: 58 },
          },
        ],
      })
    ).rejects.toThrow(ServiceError);

    const pack = await createTechPack(ownerA, baseInput);
    await expect(
      updateTechPack(
        ownerA,
        pack._id.toString(),
        "Add invalid size XL",
        {
          measurements: [
            {
              pointOfMeasure: "Chest Width",
              tolerance: "+/- 0.5 cm",
              values: { S: 48, XL: 58 },
            },
          ],
        },
        "user"
      )
    ).rejects.toThrow(ServiceError);
  });

  it("another owner cannot read the pack", async () => {
    const pack = await createTechPack(ownerA, baseInput);

    await expect(getTechPack(ownerB, pack._id.toString())).rejects.toThrow(
      ServiceError
    );

    const ownerBList = await listTechPacks(ownerB);
    expect(ownerBList).toHaveLength(0);

    const ownerAPack = await getTechPack(ownerA, pack._id.toString());
    expect(ownerAPack._id.toString()).toBe(pack._id.toString());
  });
});
