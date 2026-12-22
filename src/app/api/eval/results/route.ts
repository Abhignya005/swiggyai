import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const resultsPath = path.resolve(process.cwd(), "eval", "results.json");
  if (!fs.existsSync(resultsPath)) {
    return NextResponse.json({ available: false, results: null });
  }
  const raw = JSON.parse(fs.readFileSync(resultsPath, "utf8"));
  return NextResponse.json({ available: true, results: raw });
}

