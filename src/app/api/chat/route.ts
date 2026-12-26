import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { runGenieChatTurn } from "@/lib/chat/planner";
import { gatherCognitiveContext } from "@/lib/cognitive/context";
import { runGlobalCognitiveWorkspace } from "@/lib/cognitive/workspace";
import { isFeatureEnabled } from "@/lib/cognitive/policies/feature-flags";
import { viewCart } from "@/lib/commerce/kernel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const chatSchema = z.object({
  message: z.string().min(1).max(1500),
  selected_restaurant_id: z.string().nullable().optional(),
  active_order_id: z.string().nullable().optional(),
  decision_mode: z
    .enum([
      "balanced",
      "lowest_price",
      "fastest",
      "highest_rated",
      "variety",
      "preference_match",
    ])
    .optional(),
});

/**
 * POST /api/chat — Streaming SSE Chat Endpoint
 * Streams tool-call traces, guardrail verdicts, assistant text deltas,
 * and updated cart state in real time.
 */
export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const parsed = chatSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "INVALID_INPUT", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      try {
        send("status", { stage: "planning", message: "Analyzing intent through zero-trust planner..." });
        if (isFeatureEnabled("ENABLE_GLOBAL_COGNITIVE_WORKSPACE")) {
          const ws = await runGlobalCognitiveWorkspace(user, parsed.data.message);
          send("context", {
            workspace_mode: ws.mode,
            goal_type: ws.goal.goal_type,
            attention_tokens_before: ws.attention.tokens_before,
            attention_tokens_after: ws.attention.tokens_after,
          });
        } else if (isFeatureEnabled("ENABLE_COGNITIVE_CORE")) {
          const ctx = await gatherCognitiveContext(
            user,
            `chat_${Date.now()}`,
            {
              diet_preference: user.diet_preference,
              allergens: user.allergens,
              strict_allergy_mode: Boolean(user.strict_allergy_mode),
              city: user.default_city,
              excluded_restaurant_ids: [],
            },
            { query: parsed.data.message }
          );
          send("context", {
            time_of_day: ctx.time_of_day,
            weather: ctx.weather,
            expressed_mood: ctx.expressed_mood,
            signals_count: ctx.signals.length,
          });
        }
        const result = await runGenieChatTurn(user, parsed.data.message, {
          selected_restaurant_id: parsed.data.selected_restaurant_id,
          active_order_id: parsed.data.active_order_id,
          decision_mode: parsed.data.decision_mode,
        });

        // Stream each tool trace event visibly
        for (const trace of result.traces) {
          send("trace", trace);
          await new Promise((r) => setTimeout(r, 90));
        }

        // Stream structured server-verified recommendation cards
        if (result.recommendations && result.recommendations.length > 0) {
          send("recommendations", result.recommendations);
        }

        // Stream assistant reply word chunks for smooth live streaming UX
        const words = result.reply.split(/(\s+)/);
        const chunkSize = 4;
        for (let i = 0; i < words.length; i += chunkSize) {
          send("token", { delta: words.slice(i, i + chunkSize).join("") });
          await new Promise((r) => setTimeout(r, 20));
        }

        const cart = await viewCart(user, "chat");
        send("cart", cart);
        send("done", {
          suggested_actions: result.suggested_actions,
          active_order_id: result.active_order_id ?? null,
          weather_condition: result.weather_condition,
          trace_count: result.traces.length,
          recommendation_count: result.recommendations?.length ?? 0,
          planner_mode: result.planner_mode,
          estimated_cost_usd: result.estimated_cost_usd,
        });
      } catch (err) {
        send("error", {
          message: err instanceof Error ? err.message : "Failed to process chat turn.",
        });
      } finally {
        controller.close();
      }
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

