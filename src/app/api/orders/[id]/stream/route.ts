import { NextResponse } from "next/server";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { CommerceError, trackOrder } from "@/lib/commerce/kernel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/orders/[id]/stream — Server-Sent Events (SSE) live order tracker.
 * Accepts either Authorization: Bearer <token> OR ?token=<token> (for browser EventSource).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const sp = new URL(request.url).searchParams;
  const authHeader =
    request.headers.get("authorization") ||
    (sp.get("token") ? `Bearer ${sp.get("token")}` : null);

  const user = await authenticateBearerToken(authHeader);
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const { id } = await context.params;

  try {
    // Verify order ownership before opening SSE stream
    await trackOrder(user, id);
  } catch (err) {
    if (err instanceof CommerceError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: err.httpStatus });
    }
    throw err;
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const sendEvent = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          closed = true;
        }
      };

      const pushUpdate = async () => {
        try {
          const order = await trackOrder(user, id);
          sendEvent("order", order);
          if (order.status === "DELIVERED" || order.status === "CANCELLED") {
            sendEvent("done", { id: order.id, status: order.status });
            clearInterval(timer);
            closed = true;
            try {
              controller.close();
            } catch {
              // ignore
            }
          }
        } catch (err) {
          sendEvent("error", {
            message: err instanceof Error ? err.message : "Stream error",
          });
          clearInterval(timer);
          closed = true;
          try {
            controller.close();
          } catch {
            // ignore
          }
        }
      };

      const timer = setInterval(() => {
        if (!closed) void pushUpdate();
      }, 2500);

      request.signal.addEventListener("abort", () => {
        closed = true;
        clearInterval(timer);
        try {
          controller.close();
        } catch {
          // ignore
        }
      });

      await pushUpdate();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

