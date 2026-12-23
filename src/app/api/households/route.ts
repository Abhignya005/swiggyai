import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { addHouseholdPantryItem, createHousehold, joinHousehold, listUserHouseholds } from "@/lib/lifestyle/household";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  return NextResponse.json({ households: await listUserHouseholds(user.id) });
}

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const parsed = z.object({
    action: z.enum(["create", "join", "pantry_add"]).default("create"),
    name: z.string().min(1).max(80).optional(),
    monthly_budget_inr: z.number().int().min(500).max(200000).optional(),
    invite_code: z.string().optional(),
    household_id: z.string().optional(),
    quantity: z.number().optional(),
    unit: z.string().optional(),
  }).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });

  if (parsed.data.action === "join" && parsed.data.invite_code) {
    const res = await joinHousehold(user.id, user.name, parsed.data.invite_code);
    return NextResponse.json(res, { status: res.joined ? 200 : 404 });
  }
  if (parsed.data.action === "pantry_add" && parsed.data.household_id && parsed.data.name) {
    const res = await addHouseholdPantryItem(user.id, parsed.data.household_id, {
      name: parsed.data.name,
      quantity: parsed.data.quantity,
      unit: parsed.data.unit,
    });
    return NextResponse.json(res, { status: res.ok ? 201 : 403 });
  }
  const hh = await createHousehold(user.id, user.name, parsed.data.name || "My Family", parsed.data.monthly_budget_inr);
  return NextResponse.json({ household: hh }, { status: 201 });
}
