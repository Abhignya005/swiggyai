import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import {
  applySimulationScenario,
  listUserScenarios,
  simulateWhatIfScenario,
} from "@/lib/cognitive/imagination";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const simSchema = z.object({
  action: z.enum(["simulate", "apply"]).default("simulate"),
  scenario_id: z.string().optional(),
  title: z.string().max(120).optional(),
  budget_inr: z.number().int().min(50).max(50000).default(400),
  people_count: z.number().int().min(1).max(12).optional(),
  cuisine_or_query: z.string().max(120).optional(),
  high_protein: z.boolean().optional(),
  exclude_restaurant_id: z.string().optional(),
});

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const scenarios = await listUserScenarios(user.id, 10);
  return NextResponse.json({ scenarios });
}

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = simSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }

  if (parsed.data.action === "apply") {
    if (!parsed.data.scenario_id) {
      return NextResponse.json({ error: "MISSING_SCENARIO_ID" }, { status: 400 });
    }
    const res = await applySimulationScenario(user, parsed.data.scenario_id);
    if (!res.applied) return NextResponse.json(res, { status: 400 });
    return NextResponse.json(res);
  }

  const scenario = await simulateWhatIfScenario(user, parsed.data);
  return NextResponse.json({ scenario }, { status: 201 });
}

