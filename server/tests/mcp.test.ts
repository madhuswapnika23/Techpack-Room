import type { Server } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { FactoryReview } from "../src/models/FactoryReview.js";
import { TechPack } from "../src/models/TechPack.js";
import { TechPackVersion } from "../src/models/TechPackVersion.js";
import { User } from "../src/models/User.js";

let mongoServer: MongoMemoryServer;
let httpServer: Server;
let baseUrl: string;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongoServer.getUri();
  process.env.JWT_SECRET = "test-jwt-secret-for-mcp-suite";
  process.env.CLIENT_URL = "http://localhost:5173";
  process.env.PUBLIC_APP_URL = "http://localhost:5173";
  process.env.PORT = "4000";

  await mongoose.connect(process.env.MONGODB_URI);
  const { createApp } = await import("../src/app.js");
  const app = createApp();

  await new Promise<void>((resolve) => {
    httpServer = app.listen(0, () => {
      const address = httpServer.address();
      if (address && typeof address === "object") {
        baseUrl = `http://127.0.0.1:${address.port}`;
      }
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    httpServer.close((err) => (err ? reject(err) : resolve()));
  });
  await mongoose.disconnect();
  await mongoServer.stop();
});

beforeEach(async () => {
  await User.deleteMany({});
  await TechPack.deleteMany({});
  await TechPackVersion.deleteMany({});
  await FactoryReview.deleteMany({});
});

function parseToolJson(result: { content: Array<{ type: string; text?: string }> }): Record<string, unknown> {
  const textPart = result.content.find((c) => c.type === "text" && typeof c.text === "string");
  return JSON.parse(textPart?.text ?? "{}") as Record<string, unknown>;
}

describe("MCP server (/mcp/:mcpToken)", () => {
  it("rejects an invalid MCP token with 401 and invalidates old tokens on rotation", async () => {
    const badRes = await fetch(`${baseUrl}/mcp/invalid-token-123`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(badRes.status).toBe(401);

    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "mcp-brand@example.com",
        password: "password123",
        brandName: "MCP Brand",
      }),
    });
    const regData = (await regRes.json()) as { token: string };

    const token1Res = await fetch(`${baseUrl}/api/auth/mcp-token`, {
      method: "POST",
      headers: { Authorization: `Bearer ${regData.token}` },
    });
    expect(token1Res.status).toBe(201);
    const { mcpToken: token1 } = (await token1Res.json()) as { mcpToken: string };

    const token2Res = await fetch(`${baseUrl}/api/auth/mcp-token`, {
      method: "POST",
      headers: { Authorization: `Bearer ${regData.token}` },
    });
    expect(token2Res.status).toBe(201);
    const { mcpToken: token2 } = (await token2Res.json()) as { mcpToken: string };
    expect(token2).not.toBe(token1);

    const oldTokenRes = await fetch(`${baseUrl}/mcp/${token1}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(oldTokenRes.status).toBe(401);
  });

  it("creates, lists, gets, updates, and publishes a tech pack via MCP tools", async () => {
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "studio@example.com",
        password: "password123",
        brandName: "Studio Wear",
      }),
    });
    const { token: jwt } = (await regRes.json()) as { token: string };

    const mcpTokenRes = await fetch(`${baseUrl}/api/auth/mcp-token`, {
      method: "POST",
      headers: { Authorization: `Bearer ${jwt}` },
    });
    const { mcpToken } = (await mcpTokenRes.json()) as { mcpToken: string };

    const client = new Client({ name: "test-client", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(
      new URL(`${baseUrl}/mcp/${mcpToken}`)
    );
    await client.connect(transport);

    const toolsList = await client.listTools();
    const toolNames = toolsList.tools.map((t) => t.name).sort();
    expect(toolNames).toEqual([
      "create_tech_pack",
      "get_tech_pack",
      "list_tech_packs",
      "publish_tech_pack",
      "update_tech_pack",
    ]);

    // 1. create_tech_pack
    const createRes = await client.callTool({
      name: "create_tech_pack",
      arguments: {
        name: "Heavyweight Hoodie",
        styleNumber: "HH-01",
        season: "FW26",
        garmentType: "top",
        sizeRange: ["S", "M", "L"],
        measurements: [
          {
            pointOfMeasure: "Chest",
            values: { S: 54, M: 57, L: 60 },
          },
        ],
        bom: [
          {
            item: "Fleece",
            material: "420gsm Cotton Fleece",
            quantity: 1.8,
            unit: "meters",
            supplier: "Mill A",
          },
        ],
        constructionNotes: ["Double-lined hood"],
      },
    });
    expect(createRes.isError).toBeFalsy();
    const created = parseToolJson(createRes as { content: Array<{ type: string; text?: string }> });
    expect(created.name).toBe("Heavyweight Hoodie");
    expect(created.status).toBe("draft");
    expect(created.version).toBe(1);
    expect(created.appUrl).toBe(`http://localhost:5173/techpacks/${created.id}`);

    // Confirm record exists in MongoDB
    const dbPack = await TechPack.findById(created.id);
    expect(dbPack).not.toBeNull();
    expect(dbPack?.createdVia).toBe("claude");

    // 2. list_tech_packs
    const listRes = await client.callTool({
      name: "list_tech_packs",
      arguments: {},
    });
    expect(listRes.isError).toBeFalsy();
    const listed = parseToolJson(listRes as { content: Array<{ type: string; text?: string }> });
    expect(Array.isArray(listed.techPacks)).toBe(true);
    expect((listed.techPacks as Array<{ id: string }>).map((p) => p.id)).toContain(created.id);

    // 3. get_tech_pack
    const getRes = await client.callTool({
      name: "get_tech_pack",
      arguments: { id: created.id },
    });
    expect(getRes.isError).toBeFalsy();
    const fetched = parseToolJson(getRes as { content: Array<{ type: string; text?: string }> });
    expect(fetched.name).toBe("Heavyweight Hoodie");
    expect(fetched.factoryUrl).toBeUndefined();
    expect(fetched.reviews).toEqual([]);

    // 4. update_tech_pack
    const updateRes = await client.callTool({
      name: "update_tech_pack",
      arguments: {
        id: created.id,
        changeSummary: "Adjusted chest grading",
        measurements: [
          {
            pointOfMeasure: "Chest",
            values: { S: 55, M: 58, L: 61 },
          },
        ],
      },
    });
    expect(updateRes.isError).toBeFalsy();
    const updated = parseToolJson(updateRes as { content: Array<{ type: string; text?: string }> });
    expect(updated.changed).toBe(true);
    expect(updated.version).toBe(2);

    // 5. publish_tech_pack (and idempotency check)
    const pub1Res = await client.callTool({
      name: "publish_tech_pack",
      arguments: { id: created.id },
    });
    expect(pub1Res.isError).toBeFalsy();
    const pub1 = parseToolJson(pub1Res as { content: Array<{ type: string; text?: string }> });
    expect(pub1.status).toBe("published");
    expect(typeof pub1.factoryUrl).toBe("string");
    expect((pub1.factoryUrl as string).startsWith("http://localhost:5173/factory/")).toBe(true);

    const pub2Res = await client.callTool({
      name: "publish_tech_pack",
      arguments: { id: created.id },
    });
    const pub2 = parseToolJson(pub2Res as { content: Array<{ type: string; text?: string }> });
    expect(pub2.factoryUrl).toBe(pub1.factoryUrl);

    // Validation error returns isError: true with plain-language message
    const invalidRes = await client.callTool({
      name: "create_tech_pack",
      arguments: {
        name: "Invalid Pack",
        garmentType: "top",
        sizeRange: ["S", "M"],
        measurements: [
          {
            pointOfMeasure: "Chest",
            values: { XL: 60 },
          },
        ],
      },
    });
    expect(invalidRes.isError).toBe(true);

    await transport.close();
  });
});
