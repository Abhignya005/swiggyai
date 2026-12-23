import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import { getNextPreferenceQuestion, respondToPreferenceQuestion } from "@/lib/cognitive/curiosity/active";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const question = await getNextPreferenceQuestion(user.id);
  return NextResponse.json({ question });
}

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = z.object({
    question_id: z.string().min(1),
    action: z.enum(["ANSWER", "SKIP", "DISMISS"]),
    answer_value: z.string().max(80).optional(),
  }).safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  const res = await respondToPreferenceQuestion(
    user.id,
    parsed.data.question_id,
    parsed.data.action,
    parsed.data.answer_value
  );
  return NextResponse.json(res);
}
