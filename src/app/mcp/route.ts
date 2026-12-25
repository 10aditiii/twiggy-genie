// MCP endpoint: POST/GET/DELETE /mcp (Streamable HTTP, stateless, JSON responses).
// Auth: "Authorization: Bearer <token>" where the token comes from /api/eval/token
// or from the Profile page in the web app.
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { userFromBearer } from "@/lib/auth";
import { buildMcpServer } from "@/mcp/server";


function unauthorized() {
  return new Response(
    JSON.stringify({ jsonrpc: "2.0", error: { code: -32001, message: "Missing or invalid bearer token. Get one with POST /api/eval/token or from your Twiggy profile page." }, id: null }),
    { status: 401, headers: { "content-type": "application/json", "www-authenticate": 'Bearer realm="twiggy"' } },
  );
}

async function handle(req: Request) {
  const user = await userFromBearer(req.headers.get("authorization"));
  if (!user) return unauthorized();
  const server = buildMcpServer(user);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless
    enableJsonResponse: true, // plain JSON replies: simplest on serverless
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req, { authInfo: { token: "redacted", clientId: user.id, scopes: [] } });
  } finally {
    // The response body is already fully built (JSON mode), so we can close.
    void server.close();
  }
}

export { handle as GET, handle as POST, handle as DELETE };
