import { NextResponse } from "next/server";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { searchTemporalGraphRag } from "@/lib/cognitive/graph";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const url = new URL(request.url);
  const query = url.searchParams.get("q") || "paneer";
  const excludeTried = url.searchParams.get("new_only") === "true";
  const res = await searchTemporalGraphRag(user, { query, exclude_tried_restaurants: excludeTried });
  return NextResponse.json(res);
}
