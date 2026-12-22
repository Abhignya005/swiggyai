import { NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth/tokens";
import { getSpendingAnalytics } from "@/lib/commerce/analytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await authenticateRequest(request);
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const data = await getSpendingAnalytics(user);
  const format = new URL(request.url).searchParams.get("format");

  if (format === "csv") {
    const lines = [
      "date,spent_inr,orders",
      ...data.daily_trend.map((d) => `${d.date},${d.spent_inr},${d.orders}`),
    ];
    return new Response(lines.join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="twiggy-spending.csv"',
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}

