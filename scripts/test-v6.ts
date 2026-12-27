import assert from "node:assert/strict";
import { provisionUserWithToken } from "../src/lib/auth/tokens";
import { ensureDatabaseReady } from "../src/lib/db";
import { MCP_TOOLS, getExposedMcpTools } from "../src/lib/mcp/tools";
import { compileMealRequest, parseMealSpec } from "../src/lib/v6/meal-compiler";
import { generateReverseOffers } from "../src/lib/v6/reverse-marketplace";
import { runBoundedNegotiation } from "../src/lib/v6/negotiator";
import { createDecisionReceipt, getDecisionReceiptForUser } from "../src/lib/v6/decision-receipt";
import { findSimilarByFoodDna } from "../src/lib/v6/food-dna";
import { createOrderDispute, listDisputesForOrder } from "../src/lib/v6/disputes";

async function main() {
  console.log("Running Twiggy Genie 6.0 flagship verification suite...");
  await ensureDatabaseReady();

  const { user } = await provisionUserWithToken({
    name: "V6 Test User",
    diet: "VEG",
    allergens: ["PEANUTS"],
    city: "Bengaluru",
    ttl_seconds: 300,
    is_eval_user: true,
    label: "v6-test-user",
  });
  const { user: otherUser } = await provisionUserWithToken({
    name: "V6 Other User",
    diet: "ANY",
    allergens: [],
    city: "Bengaluru",
    ttl_seconds: 300,
    is_eval_user: true,
    label: "v6-other-user",
  });

  // 1. GenieMealCompiler: spec extraction + feasible compilation
  const spec = parseMealSpec(
    user,
    "I need dinner for four people under ₹1200. One person wants Jain food, no peanuts, spicy."
  );
  assert.equal(spec.people, 4, "Should parse 4 people");
  assert.equal(spec.budget_inr, 1200, "Should parse ₹1200 budget");
  assert.equal(spec.require_jain_count, 1, "Should parse 1 Jain meal");
  assert.ok(spec.allergens_avoided.includes("PEANUTS"), "Should preserve PEANUTS hard constraint");
  assert.equal(spec.prefer_spicy, true, "Should detect spicy preference");

  const compiled = await compileMealRequest(
    user,
    "I need dinner for four people under ₹2000. One person wants Jain food, no peanuts."
  );
  assert.equal(compiled.spec.people, 4);
  if (compiled.feasible) {
    assert.ok(compiled.plans[0].true_cost.total_inr <= 2000, "True cost must fit budget");
    assert.ok(compiled.plans[0].items.some((i) => i.is_jain_compatible), "Must include Jain item");
  }
  console.log(`PASS: GenieMealCompiler (feasible=${compiled.feasible}, plans=${compiled.plans.length})`);

  // 2. Constraint debugger on impossible budget (never relaxes diet/allergens!)
  const impossible = await compileMealRequest(
    user,
    "Dinner for four people under ₹120 with Jain food and no peanuts"
  );
  assert.equal(impossible.feasible, false, "₹120 for 4 should be infeasible");
  assert.ok(impossible.conflicts.length > 0, "Must provide conflict explanation");
  console.log("PASS: GenieMealCompiler constraint debugging on impossible budget");

  // 3. GenieReverse simulated competing offers
  const reverse = await generateReverseOffers(
    user,
    "Dinner for two under ₹1200, vegetarian, no peanuts"
  );
  assert.equal(reverse.simulated, true, "Must explicitly tag simulated offers");
  assert.ok(reverse.offers.length > 0, "Should return at least one offer");
  console.log(`PASS: GenieReverse (${reverse.offers.length} simulated competing offer(s))`);

  // 4. GenieNegotiator bounded 3-round AI-to-AI protocol
  const neg = await runBoundedNegotiation(
    user,
    "Dinner for two under ₹1200, vegetarian, no peanuts"
  );
  assert.ok(neg.rounds_completed <= neg.max_rounds, "Must respect max rounds");
  assert.equal(neg.simulated, true, "Must label negotiation simulated");
  assert.ok(neg.messages.some((m) => m.type === "VERIFICATION_RESULT"), "Verification agent must participate");
  console.log(`PASS: GenieNegotiator (${neg.rounds_completed} rounds, status=${neg.status})`);

  // 5. GenieDecisionReceipt ownership & SHA-256 hash
  const rcpt = createDecisionReceipt({
    user_id: user.id,
    decision_type: "CHALLENGE",
    compilation: compiled,
    selected_plan: compiled.plans[0] ?? null,
  });
  assert.equal(rcpt.content_hash_sha256.length, 64, "SHA-256 hash must be 64 hex chars");
  assert.ok(getDecisionReceiptForUser(rcpt.receipt_id, user.id), "Owner must read receipt");
  assert.equal(getDecisionReceiptForUser(rcpt.receipt_id, otherUser.id), null, "Other user must be blocked");
  console.log("PASS: GenieDecisionReceipt hash + ownership isolation");

  // 6. GenieFoodDNA similarity finder
  const dna = await findSimilarByFoodDna(user, { query: "paneer", less_spicy: true, limit: 3 });
  assert.ok(dna.reference !== null, "Should resolve a reference dish");
  console.log(`PASS: GenieFoodDNA (ref=${dna.reference?.dish_name}, matches=${dna.matches.length})`);

  // 7. GenieDispute isolation
  const disp = createOrderDispute({
    order_id: "ord_test_v6",
    user_id: user.id,
    category: "DELAYED_ORDER",
    description: "Arrived 20 mins late during rain.",
  });
  assert.equal(listDisputesForOrder("ord_test_v6", user.id).length, 1);
  assert.equal(listDisputesForOrder("ord_test_v6", otherUser.id).length, 0);
  assert.equal(disp.simulated, true);
  console.log("PASS: GenieDispute creation + cross-user isolation");

  // 8. MCP contract & strict mode preserved
  assert.equal(MCP_TOOLS.length, 8, "Exactly 8 core required MCP tools");
  const prevStrict = process.env.MCP_LEGACY_STRICT;
  process.env.MCP_LEGACY_STRICT = "true";
  assert.equal(getExposedMcpTools().length, 8, "MCP_LEGACY_STRICT=true must return 8");
  process.env.MCP_LEGACY_STRICT = prevStrict;
  const totalTools = getExposedMcpTools().length;
  assert.ok(totalTools >= 57, `Expected >=57 tools with V6 added (got ${totalTools})`);
  console.log(`PASS: MCP 8-tool contract preserved (${totalTools} total registered tools)`);

  console.log("ALL TWIGGY GENIE 6.0 TESTS PASSED!");
}

main().catch((err) => {
  console.error("V6 TEST FAILED:", err);
  process.exit(1);
});

