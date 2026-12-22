import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateRequest } from "@/lib/auth/tokens";
import { predictDeliveryEta } from "@/lib/ml/eta-predictor";
import { ALL_WEATHER_CONDITIONS } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  avg_prep_mins: z.number().min(5).max(120),
  distance_km: z.number().min(0.2).max(30),
  item_count: z.number().int().min(1).max(50).optional(),
  weather_condition: z.enum(ALL_WEATHER_CONDITIONS as [string, ...string[]]).optional(),
  hour_of_day: z.number().int().min(0).max(23).optional(),
  workload_index: z.number().min(0).max(2).optional(),
});

export async function POST(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }
  return NextResponse.json(await predictDeliveryEta(parsed.data as never));
}

