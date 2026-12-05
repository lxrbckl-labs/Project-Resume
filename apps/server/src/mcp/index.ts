import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  CallToolRequestSchema,
  type CallToolResult,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import type { Actor, ApiError } from "@resume/schema";
import { type Context, Hono } from "hono";
import { z } from "zod";
import { AppError } from "../errors.js";
import type { Services } from "../services/index.js";
import { TOOLS, type ToolContext, type ToolDef } from "./tools.js";

const MAX_TEXT = 60_000;

const INSTRUCTIONS =
  "Resume is a resume builder for one person. You operate it for them. Call start_here first: it gives the job in order, the rules (never invent facts) and the user's build instructions.";

/** Tokens allowed 120 calls at once, refilled at 2 per second. */
function createRateLimiter() {
  const buckets = new Map<string, { tokens: number; at: number }>();
  return (key: string): number => {
    const now = Date.now();
    const bucket = buckets.get(key) ?? { tokens: 120, at: now };
    bucket.tokens = Math.min(120, bucket.tokens + ((now - bucket.at) / 1000) * 2);
    bucket.at = now;
    buckets.set(key, bucket);
    if (bucket.tokens < 1) return Math.ceil((1 - bucket.tokens) / 2);
    bucket.tokens -= 1;
    return 0;
  };
}

/** The name the activity log shows for an agent: its X-Agent-Label, what its User-Agent says, or the token's name. */
function agentLabel(c: Context, tokenName: string): string {
  const label = c.req.header("x-agent-label")?.trim().slice(0, 60);
  if (label) return label;
  const ua = c.req.header("user-agent") ?? "";
  if (/claude-code|claude-cli/i.test(ua)) return "Claude Code";
  if (/codex/i.test(ua)) return "Codex";
  if (/cursor/i.test(ua)) return "Cursor";
  return tokenName;
}

function errorResult(error: ApiError): CallToolResult {
  const lines = [`Error ${error.code}: ${error.message}`];
  if (error.hint) lines.push(`Hint: ${error.hint}`);
  if (error.example !== undefined) lines.push(`Example: ${JSON.stringify(error.example)}`);
  return { isError: true, content: [{ type: "text", text: lines.join("\n") }] };
}

/** Some models send an array or object argument as a JSON string; take the parsed value. */
function unstringify(args: unknown): unknown {
  if (!args || typeof args !== "object" || Array.isArray(args)) return args;
  const out: Record<string, unknown> = { ...(args as Record<string, unknown>) };
  for (const [key, value] of Object.entries(out)) {
    if (typeof value !== "string") continue;
    const text = value.trim();
    if (!(text.startsWith("[") || text.startsWith("{"))) continue;
    if (key === "content" || key === "text" || key === "body") continue;
    try {
      out[key] = JSON.parse(text);
    } catch {
      // Leave it: the schema error will name the field.
    }
  }
  return out;
}

async function callTool(
  tool: ToolDef | undefined,
  name: string,
  args: unknown,
  ctx: ToolContext,
): Promise<CallToolResult> {
  if (!tool)
    return errorResult({
      code: "not_found",
      message: `There is no tool named "${name}" on this server.`,
      hint: `Tools here: ${TOOLS.map((t) => t.name).join(", ")}. Start with start_here.`,
    });
  try {
    const parsed = tool.schema.strict().safeParse(unstringify(args ?? {}));
    if (!parsed.success) {
      throw new AppError(
        "invalid_input",
        `Invalid input for ${tool.name}: ${parsed.error.issues
          .slice(0, 8)
          .map((i) => `${i.path.join(".") || "(input)"}: ${i.message}`)
          .join("; ")}`,
        { example: tool.example },
      );
    }
    const input = parsed.data as Record<string, unknown>;
    if (tool.writes(input) && ctx.scope !== "write") {
      throw new AppError(
        "read_only_token",
        `This token is read-only, so ${tool.name}${input.action ? ` (${String(input.action)})` : ""} is refused. Reading works.`,
        { hint: "Ask the user for a read and write token: in the app, Settings, Agent tokens." },
      );
    }
    const output = await tool.run(ctx, input as never);
    let text = output.text;
    if (text.length > MAX_TEXT)
      text = `${text.slice(0, MAX_TEXT)}\n... (cut at ${MAX_TEXT} characters)`;
    // Claude Code shows structuredContent and drops the text block when both are present; Codex
    // shows both. So the full text rides in structuredContent.message and the text block is its
    // first line (measured in Project-NotesHannah, docs/mcp.md "Results").
    return {
      content: [{ type: "text", text: text.split("\n", 1)[0] ?? "" }],
      structuredContent: { message: text, ...(output.data ?? {}) },
    };
  } catch (error) {
    if (error instanceof AppError) return errorResult(error.toApiError());
    console.error(`mcp tool ${tool.name} failed`, error);
    return errorResult({ code: "internal", message: "Something went wrong on the server." });
  }
}

const toolList = TOOLS.map((tool) => {
  const schema = z.toJSONSchema(tool.schema, { io: "input" }) as Record<string, unknown>;
  delete schema.$schema;
  return {
    name: tool.name,
    title: tool.title,
    description: tool.description,
    inputSchema: schema as { type: "object"; [key: string]: unknown },
    annotations: {
      title: tool.title,
      readOnlyHint: tool.readOnly,
      destructiveHint: tool.destructive,
      idempotentHint: tool.readOnly,
      openWorldHint: tool.name === "job_posting",
    },
  };
});

/** `POST /mcp`: stateless Streamable HTTP with JSON responses, agent tokens only. */
export function mcpRoutes(services: Services, origin: (c: Context) => string): Hono {
  const app = new Hono();
  const limit = createRateLimiter();

  app.all("/mcp", async (c) => {
    const header = c.req.header("authorization");
    const secret = header?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
    const token = secret ? services.accounts.authenticateToken(secret) : undefined;
    if (!token) {
      c.header(
        "WWW-Authenticate",
        header ? 'Bearer realm="resume", error="invalid_token"' : 'Bearer realm="resume"',
      );
      const error: ApiError = {
        code: "unauthenticated",
        message: header
          ? "The agent token was not accepted: it is wrong or revoked."
          : "An agent token is required.",
        hint: `The user makes one in the app under Settings, Agent tokens. Send it as "Authorization: Bearer <token>". Setup: ${origin(c)}/agents.txt`,
      };
      return c.json({ error }, 401);
    }
    if (c.req.method !== "POST") {
      c.header("Allow", "POST");
      return c.json(
        {
          jsonrpc: "2.0",
          error: {
            code: -32000,
            message: "Method not allowed: this MCP server is stateless; use POST.",
          },
          id: null,
        },
        405,
      );
    }
    const actor: Actor = { type: "agent", label: agentLabel(c, token.name), tokenId: token.id };
    const ctx: ToolContext = { services, actor, scope: token.scope, origin: origin(c) };
    const server = new Server(
      { name: "resume", version: services.config.VERSION },
      { capabilities: { tools: {} }, instructions: INSTRUCTIONS },
    );
    server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: toolList }));
    server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const wait = limit(token.id);
      if (wait > 0)
        return errorResult({
          code: "rate_limited",
          message: "Too many calls with this token in a short time.",
          hint: `Wait ${wait} second(s), then continue.`,
        });
      const name = request.params.name;
      return callTool(
        TOOLS.find((t) => t.name === name),
        name,
        request.params.arguments,
        ctx,
      );
    });
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    await server.connect(transport);
    try {
      return await transport.handleRequest(c.req.raw);
    } finally {
      await server.close();
    }
  });
  return app;
}
