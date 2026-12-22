import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerToken } from "@/lib/auth/tokens";
import {
  generateGroupNegotiation,
  voteOnGroupProposal,
} from "@/lib/cognitive/negotiation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const negSchema = z.object({
  action: z.enum(["propose", "vote"]),
  group_id: z.string().min(1),
  objective: z
    .enum(["BALANCE_SATISFACTION_AND_COST", "MINIMIZE_TOTAL_COST", "MINIMIZE_COST_INEQUALITY"])
    .optional(),
  proposal_id: z.string().optional(),
});

export async function POST(request: Request) {
  const user = await authenticateBearerToken(request.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = negSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", issues: parsed.error.issues }, { status: 400 });
  }

  if (parsed.data.action === "vote") {
    if (!parsed.data.proposal_id) {
      return NextResponse.json({ error: "MISSING_PROPOSAL_ID" }, { status: 400 });
    }
    const res = await voteOnGroupProposal(parsed.data.group_id, parsed.data.proposal_id, user.id);
    if (!res.ok) return NextResponse.json(res, { status: 403 });
    return NextResponse.json(res);
  }

  const session = await generateGroupNegotiation(user, parsed.data.group_id, parsed.data.objective);
  return NextResponse.json({ session });
}
