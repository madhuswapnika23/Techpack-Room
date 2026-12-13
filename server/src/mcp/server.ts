import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerCreateTechPackTool } from "./tools/createTechPack.js";
import { registerGetTechPackTool } from "./tools/getTechPack.js";
import { registerListTechPacksTool } from "./tools/listTechPacks.js";
import { registerPublishTechPackTool } from "./tools/publishTechPack.js";
import { registerUpdateTechPackTool } from "./tools/updateTechPack.js";

export function createMcpServer(userId: string): McpServer {
  const server = new McpServer({
    name: "techpack-room",
    version: "1.0.0",
  });

  registerCreateTechPackTool(server, userId);
  registerListTechPacksTool(server, userId);
  registerGetTechPackTool(server, userId);
  registerUpdateTechPackTool(server, userId);
  registerPublishTechPackTool(server, userId);

  return server;
}
