// POST /api/chat: Genie, the web agent. Streams text + tool calls to the browser.
// Uses the SAME tool registry as /mcp, for the logged-in user, plus the confirmation gate.
import { convertToModelMessages, createUIMessageStreamResponse, streamText, tool, toUIMessageStream, type ToolSet, type UIMessage } from "ai";
import { userFromSession } from "@/lib/auth";
import { TOOLS, runTool } from "@/lib/tools";
import { getModel } from "@/lib/llm";
import { agentLoopSettings, systemPrompt, withConfirmationGate } from "@/lib/agent";
import { unauthorized } from "@/lib/http";
import type { User } from "@/db/schema";

export const maxDuration = 60; // seconds (Vercel function limit)

function agentTools(u: User): ToolSet {
  const out: ToolSet = {};
  for (const t of TOOLS) {
    out[t.name] = tool({
      description: t.description,
      inputSchema: t.input,
      // Return the same {ok, data | error} envelope MCP clients get.
      execute: async (args: unknown) => runTool(t.name, u, args),
    });
  }
  return out;
}

function lastUserText(messages: UIMessage[]): string {
  const m = [...messages].reverse().find((x) => x.role === "user");
  return (m?.parts ?? []).map((p) => (p.type === "text" ? p.text : "")).join(" ").trim();
}

export async function POST(req: Request) {
  const u = await userFromSession();
  if (!u) return unauthorized();
  const { messages }: { messages: UIMessage[] } = await req.json();
  // Keep the last 30 messages: enough context for multi-turn edits, bounded cost.
  const recent = messages.slice(-30);
  const tools = withConfirmationGate(agentTools(u), lastUserText(recent));
  const result = streamText({
    model: getModel(),
    instructions: systemPrompt(u),
    messages: await convertToModelMessages(recent),
    tools,
    ...agentLoopSettings(tools),
    maxRetries: 1, // the model wrapper already fails over between models; long retry waits only add silence
  });
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      redactToolErrors: false, // tool errors keep their real text (the model reads them to recover)
      onError: (e) => {
        console.error("[chat]", e);
        return "Genie couldn't reach the AI model just now (the free tier may be busy). Please tap Retry";
      },
    }),
  });
}
