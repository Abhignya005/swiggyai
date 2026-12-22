import { NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth/tokens";
import { getWeatherCondition } from "@/lib/commerce/kernel";
import { optimizeOrderGroup } from "@/lib/commerce/groups";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { id } = await context.params;
  try {
    const weather = await getWeatherCondition();
    const out = await optimizeOrderGroup(user, id, weather);
    return NextResponse.json({ weather_condition: weather, ...out });
  } catch (err) {
    const code = err instanceof Error ? err.message : "GROUP_OPTIMIZE_FAILED";
    return NextResponse.json(
      { error: code },
      { status: code === "FORBIDDEN" ? 403 : code === "GROUP_NOT_FOUND" ? 404 : 400 }
    );
  }
}

