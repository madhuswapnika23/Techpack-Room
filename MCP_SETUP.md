# Connecting TechPack Room to Claude (MCP)

## 1. Prerequisites
- Your TechPack Room server is deployed over HTTPS (for example, `https://techpack-room-server.onrender.com`).
- You have registered a brand account and generated an MCP token via `POST /api/auth/mcp-token`.
- Your full MCP connector URL is:
  ```text
  https://<your-server-domain>/mcp/<your-mcp-token>
  ```

## 2. Add the Custom Connector in Claude
1. Open Claude and go to **Settings**.
2. Navigate to **Connectors**.
3. Click **Add custom connector**.
4. Enter a name (e.g. `TechPack Room`) and paste your MCP URL:
   `https://<your-server-domain>/mcp/<your-mcp-token>`
5. Save the connector.
6. Start a **new chat**, open the tools/connectors menu, and **enable** the `TechPack Room` connector.

> **Note:** Claude's exact menu names and UI flow may change over time. Check Anthropic's current Claude Connectors / MCP documentation if any label differs.

## 3. Quick Test in Claude
In a new chat with the connector enabled, ask:
> "Create a tech pack called Test Polo, garment top, sizes S and M, chest 50 and 52 in cm."

Claude will call `create_tech_pack` and return the created tech pack ID, version (`1`), status (`draft`), and app URL.
