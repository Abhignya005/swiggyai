import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { getWeatherCondition, setWeatherCondition } from "@/lib/commerce/kernel";
import { WEATHER_BUFFER_MINS, WEATHER_SURGE_INR } from "@/lib/policy/engine";
import { ALL_WEATHER_CONDITIONS } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  condition: z.enum(ALL_WEATHER_CONDITIONS as [string, ...string[]]),
});

export async function GET() {
  const condition = await getWeatherCondition();
  return NextResponse.json({
    condition,
    buffer_mins: WEATHER_BUFFER_MINS[condition],
    surge_inr: WEATHER_SURGE_INR[condition],
    options: ALL_WEATHER_CONDITIONS.map((c) => ({
      condition: c,
      buffer_mins: WEATHER_BUFFER_MINS[c],
      surge_inr: WEATHER_SURGE_INR[c],
    })),
  });
}

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_WEATHER", issues: parsed.error.issues }, { status: 400 });
  }
  const condition = await setWeatherCondition(parsed.data.condition as never);
  return NextResponse.json({
    condition,
    buffer_mins: WEATHER_BUFFER_MINS[condition],
    surge_inr: WEATHER_SURGE_INR[condition],
  });
}
