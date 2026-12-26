import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { ensureDatabaseReady, getDbDialect } from "@/lib/db";
import { MCP_ALL_TOOLS, MCP_TOOLS, getExposedMcpTools } from "@/lib/mcp/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function readJsonIfExists(relPath: string): Record<string, unknown> | null {
  try {
    const full = path.resolve(process.cwd(), relPath);
    if (!fs.existsSync(full)) return null;
    return JSON.parse(fs.readFileSync(full, "utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function countApiRoutes(dir: string): number {
  let count = 0;
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) count += countApiRoutes(full);
      else if (entry.name === "route.ts") count += 1;
    }
  } catch {
    // ignore
  }
  return count;
}

/**
 * GET /api/evidence
 * Read-only, unprivileged competition evidence snapshot derived directly from
 * live DB counts, tool registries, configuration, and actual eval JSON artifacts.
 */
export async function GET() {
  const db = await ensureDatabaseReady();
  const [restRow, openRow, dishRow, injRestRow, injDishRow] = await Promise.all([
    db.get<{ cnt: number | string }>(`SELECT COUNT(*) AS cnt FROM restaurants`),
    db.get<{ cnt: number | string }>(`SELECT COUNT(*) AS cnt FROM restaurants WHERE is_open = 1`),
    db.get<{ cnt: number | string }>(`SELECT COUNT(*) AS cnt FROM dishes`),
    db.get<{ cnt: number | string }>(`SELECT COUNT(*) AS cnt FROM restaurants WHERE injection_flagged = 1`),
    db.get<{ cnt: number | string }>(`SELECT COUNT(*) AS cnt FROM dishes WHERE injection_flagged = 1`),
  ]);

  const m6 = readJsonIfExists("eval/results.json");
  const v2 = readJsonIfExists("eval/v2_results.json");
  const v3 = readJsonIfExists("eval/v3_results.json");
  const v4 = readJsonIfExists("eval/v4_v5_results.json");

  const apiRouteCount = countApiRoutes(path.resolve(process.cwd(), "src/app/api"));
  const exposedTools = getExposedMcpTools();

  return NextResponse.json({
    generated_at: new Date().toISOString(),
    db_dialect: getDbDialect(),
    mcp: {
      total_registered: MCP_ALL_TOOLS.length,
      core_required: MCP_TOOLS.length,
      currently_exposed: exposedTools.length,
      strict_mode: process.env.MCP_LEGACY_STRICT === "true",
      core_tools: MCP_TOOLS.map((t) => t.name),
    },
    api_routes: apiRouteCount,
    catalog: {
      restaurants: Number(restRow?.cnt ?? 0),
      open_restaurants: Number(openRow?.cnt ?? 0),
      dishes: Number(dishRow?.cnt ?? 0),
      injected_restaurants: Number(injRestRow?.cnt ?? 0),
      injected_dishes: Number(injDishRow?.cnt ?? 0),
      cities: ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"],
    },
    languages: ["English", "Hindi", "Hinglish", "Telugu"],
    integrations: {
      gemini_configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      openai_configured: Boolean(process.env.OPENAI_API_KEY?.trim()),
      postgres_configured: Boolean(process.env.DATABASE_URL?.trim()),
      redis_configured: Boolean(process.env.UPSTASH_REDIS_REST_URL?.trim()),
      payment_provider: process.env.PAYMENT_PROVIDER?.trim() || "mock",
      embedding_provider: process.env.RAG_EMBEDDING_PROVIDER?.trim() || "twiggy-hash-ngram-v1",
    },
    evaluations: {
      m6_core: m6
        ? {
            passed: m6.intents_passed !== undefined ? Number(m6.intents_passed) + Number(m6.traps_passed ?? 0) : null,
            total: m6.intents_total !== undefined ? Number(m6.intents_total) + Number(m6.traps_total ?? 0) : null,
            metrics: m6.metrics ?? null,
            mode: "deterministic+mcp-direct (offline)",
            generated_at: m6.generated_at ?? null,
          }
        : null,
      v2: v2
        ? {
            passed: Number(v2.passed ?? v2.total_passed ?? 0) || null,
            total: Number(v2.total ?? v2.total_cases ?? 0) || null,
            generated_at: v2.generated_at ?? null,
          }
        : null,
      v3: v3
        ? {
            passed: Number(v3.passed ?? v3.total_passed ?? 0) || null,
            total: Number(v3.total ?? v3.total_cases ?? 0) || null,
            generated_at: v3.generated_at ?? null,
          }
        : null,
      v4_v5: v4
        ? {
            passed: Number(v4.passed ?? v4.total_passed ?? 0) || null,
            total: Number(v4.total ?? v4.total_cases ?? 0) || null,
            generated_at: v4.generated_at ?? null,
          }
        : null,
    },
    simulated_capabilities: [
      "Simulated delivery route map & moving rider pin (city-anchored Bézier waypoints, simulated: true)",
      "Order lifecycle simulator (PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED)",
      "Sandbox payment adapter (UPI / Card marked PAID_SANDBOX; COD marked PAY_ON_DELIVERY)",
      "Synthetic ETA regression model",
      "Partner restaurants seeded across 6 Indian cities",
    ],
    known_limitations: [
      "Partner catalog covers 6 seeded cities; custom entered cities save as preferences only.",
      "Hash-ngram local embeddings active unless Gemini neural embeddings are explicitly enabled.",
      "Live LLM evaluations depend on external API keys; M6 eval report measures deterministic+mcp-direct.",
      "Ingredient graph cannot guarantee freedom from kitchen cross-contamination for severe allergies.",
    ],
  });
}

