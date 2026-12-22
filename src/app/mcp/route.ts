import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { MCP_TOOLS, getExposedMcpTools, invokeMcpTool } from "@/lib/mcp/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PROTOCOL_VERSION = "2025-03-26";
const SERVER_INFO = {
  name: "twiggy-genie-mcp",
  version: "1.0.0",
};

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Accept, Mcp-Session-Id, Last-Event-ID, MCP-Protocol-Version",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
};

function jsonRpcError(
  id: string | number | null,
  code: number,
  message: string,
  status = 200,
  extraHeaders: Record<string, string> = {}
) {
  return NextResponse.json(
    {
      jsonrpc: "2.0",
      id: id ?? null,
      error: { code, message },
    },
    { status, headers: { ...CORS_HEADERS, ...extraHeaders } }
  );
}

function formatMcpResponse(
  request: Request,
  payload: unknown,
  sessionId: string
): Response {
  const accept = request.headers.get("accept") || "";
  const headers: Record<string, string> = {
    ...CORS_HEADERS,
    "Mcp-Session-Id": sessionId,
    "Cache-Control": "no-store",
  };

  // Support both JSON and SSE responses per MCP Streamable HTTP specification
  if (accept.includes("text/event-stream") && !accept.includes("application/json")) {
    const sseBody = `event: message\ndata: ${JSON.stringify(payload)}\n\n`;
    return new Response(sseBody, {
      status: 200,
      headers: {
        ...headers,
        "Content-Type": "text/event-stream; charset=utf-8",
      },
    });
  }

  return NextResponse.json(payload, { status: 200, headers });
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function DELETE() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * GET /mcp — Streamable HTTP capability / SSE health endpoint.
 * Requires valid per-user Bearer token.
 */
export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) {
    return NextResponse.json(
      {
        error: "UNAUTHORIZED",
        message: "Missing or invalid Bearer token. Mint a scoped token via POST /api/eval/token.",
      },
      {
        status: 401,
        headers: {
          ...CORS_HEADERS,
          "WWW-Authenticate": 'Bearer realm="twiggy-genie-mcp"',
        },
      }
    );
  }

  const accept = request.headers.get("accept") || "";
  if (accept.includes("text/event-stream")) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            `event: ready\ndata: ${JSON.stringify({
              server: SERVER_INFO,
              protocolVersion: PROTOCOL_VERSION,
              user_id: user.id,
              tools_count: MCP_TOOLS.length,
            })}\n\n`
          )
        );
        const timer = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(`: keepalive\n\n`));
          } catch {
            clearInterval(timer);
          }
        }, 15000);
        request.signal.addEventListener("abort", () => {
          clearInterval(timer);
          try {
            controller.close();
          } catch {
            // Stream already closed
          }
        });
      },
    });
    return new Response(stream, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  }

  return NextResponse.json(
    {
      name: SERVER_INFO.name,
      version: SERVER_INFO.version,
      transport: "streamable-http",
      protocolVersion: PROTOCOL_VERSION,
      authenticated_user_id: user.id,
      tools: MCP_TOOLS.map((t) => t.name),
    },
    { status: 200, headers: CORS_HEADERS }
  );
}

/**
 * POST /mcp — Remote Streamable HTTP MCP Server (JSON-RPC 2.0)
 * Enforces per-user Bearer authentication before any tool discovery or invocation.
 */
export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) {
    return jsonRpcError(
      null,
      -32001,
      "Unauthorized: provide a valid Authorization: Bearer <token> header (mint via POST /api/eval/token).",
      401,
      { "WWW-Authenticate": 'Bearer realm="twiggy-genie-mcp"' }
    );
  }

  let body: JsonRpcRequest | JsonRpcRequest[];
  try {
    body = (await request.json()) as JsonRpcRequest | JsonRpcRequest[];
  } catch {
    return jsonRpcError(null, -32700, "Parse error: invalid JSON body.", 400);
  }

  const sessionId =
    request.headers.get("mcp-session-id") || `mcp_${crypto.randomUUID()}`;

  const handleSingle = async (req: JsonRpcRequest): Promise<unknown | null> => {
    const id = req.id ?? null;
    const method = req.method;

    if (!method || req.jsonrpc !== "2.0") {
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32600, message: "Invalid Request: expected jsonrpc '2.0' and method." },
      };
    }

    // Notifications return no JSON-RPC body
    if (method.startsWith("notifications/")) {
      return null;
    }

    if (method === "initialize") {
      const requestedVersion =
        typeof req.params?.protocolVersion === "string"
          ? req.params.protocolVersion
          : PROTOCOL_VERSION;
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion:
            requestedVersion === "2024-11-05" || requestedVersion === "2025-03-26" || requestedVersion === "2025-06-18"
              ? requestedVersion
              : PROTOCOL_VERSION,
          capabilities: {
            tools: { listChanged: false },
          },
          serverInfo: SERVER_INFO,
          instructions:
            "Twiggy Genie Zero-Trust MCP Food Commerce server. All diet, Jain, allergen, open-restaurant, prompt-injection sanitization, SHA-256 cart_hash lease, and >₹2,000 step-up rules are enforced deterministically in code.",
        },
      };
    }

    if (method === "ping") {
      return { jsonrpc: "2.0", id, result: {} };
    }

    if (method === "resources/list") {
      return { jsonrpc: "2.0", id, result: { resources: [] } };
    }

    if (method === "prompts/list") {
      return { jsonrpc: "2.0", id, result: { prompts: [] } };
    }

    if (method === "tools/list") {
      const exposed = getExposedMcpTools();
      return {
        jsonrpc: "2.0",
        id,
        result: {
          tools: exposed.map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.inputSchema,
          })),
        },
      };
    }

    if (method === "tools/call") {
      const toolName = String(req.params?.name || "");
      const toolArgs = req.params?.arguments ?? {};
      const outcome = await invokeMcpTool(user, toolName, toolArgs, "mcp");

      return {
        jsonrpc: "2.0",
        id,
        result: {
          isError: outcome.isError,
          content: [
            {
              type: "text",
              text: JSON.stringify(outcome.data),
            },
          ],
          structuredContent: outcome.data,
        },
      };
    }

    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    };
  };

  if (Array.isArray(body)) {
    const results = (await Promise.all(body.map(handleSingle))).filter(
      (r) => r !== null
    );
    if (results.length === 0) {
      return new Response(null, {
        status: 202,
        headers: { ...CORS_HEADERS, "Mcp-Session-Id": sessionId },
      });
    }
    return formatMcpResponse(request, results, sessionId);
  }

  const singleResult = await handleSingle(body);
  if (singleResult === null) {
    return new Response(null, {
      status: 202,
      headers: { ...CORS_HEADERS, "Mcp-Session-Id": sessionId },
    });
  }
  return formatMcpResponse(request, singleResult, sessionId);
}

