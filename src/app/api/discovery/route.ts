import { NextResponse } from "next/server";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { discoverNovelFoods } from "@/lib/cognitive/curiosity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const url = new URL(request.url);
  const curiosity = Number(url.searchParams.get("curiosity") ?? 0.5);
  const maxBudget = url.searchParams.get("max_budget_inr")
    ? Number(url.searchParams.get("max_budget_inr"))
    : undefined;
  const data = await discoverNovelFoods(user, {
    curiosity: Number.isFinite(curiosity) ? curiosity : 0.5,
    max_budget_inr: maxBudget,
    limit: 6,
  });
  return NextResponse.json(data);
}

