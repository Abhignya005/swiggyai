import { NextResponse } from "next/server";
import { getDatasetStats, getWeatherCondition } from "@/lib/commerce/kernel";
import { getDbDialect } from "@/lib/db";
import { DEMO_USERS } from "@/lib/db/seed";
import { MCP_TOOLS } from "@/lib/mcp/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const stats = await getDatasetStats();
  const weather = await getWeatherCondition();
  return NextResponse.json({
    ok: true,
    service: "twiggy-genie",
    version: "1.0.0",
    db_dialect: getDbDialect(),
    weather_condition: weather,
    mcp_endpoint: "/mcp",
    mcp_tools: MCP_TOOLS.map((t) => t.name),
    dataset: stats,
    demo_accounts: DEMO_USERS.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      diet_preference: u.diet_preference,
      allergens: u.allergens,
      default_city: u.default_city,
      demo_token: u.demo_token,
    })),
  });
}

