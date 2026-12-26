import assert from "node:assert/strict";
import { provisionUserWithToken } from "../src/lib/auth/tokens";
import { executeQuantityIntent, parseQuantityIntent } from "../src/lib/chat/quantity";
import { buildSmartRecommendationCards } from "../src/lib/chat/recommendations";
import { addToCart, getMenu, searchRestaurants, viewCart } from "../src/lib/commerce/kernel";
import { MCP_TOOLS, getExposedMcpTools } from "../src/lib/mcp/tools";
import { ensureDatabaseReady } from "../src/lib/db";

async function main() {
  console.log("Running Twiggy Genie competition-final verification suite...");
  await ensureDatabaseReady();

  // 1. Quantity intent parsing (SET vs INCREMENT vs MULTIPLY vs DECREMENT vs REMOVE)
  assert.equal(parseQuantityIntent("Make it two")?.op, "SET");
  assert.equal(parseQuantityIntent("Make it two")?.value, 2);
  assert.equal(parseQuantityIntent("do kar do")?.op, "SET");
  assert.equal(parseQuantityIntent("do kar do")?.value, 2);
  assert.equal(parseQuantityIntent("Add two more")?.op, "INCREMENT");
  assert.equal(parseQuantityIntent("Add two more")?.value, 2);
  assert.equal(parseQuantityIntent("Double it")?.op, "MULTIPLY");
  assert.equal(parseQuantityIntent("Double it")?.value, 2);
  assert.equal(parseQuantityIntent("Remove one")?.op, "DECREMENT");
  assert.equal(parseQuantityIntent("Remove one")?.value, 1);
  assert.equal(parseQuantityIntent("Remove it")?.op, "REMOVE");
  assert.equal(parseQuantityIntent("Show my bill"), null);
  assert.equal(parseQuantityIntent("Find paneer biryani"), null);
  console.log("PASS: Quantity intent parsing (SET/INC/MULT/DEC/REM + Hinglish)");

  // 2. Live cart quantity operations against kernel (SET=2 must NOT become 3!)
  const { user } = await provisionUserWithToken({
    name: "CompTest Qty",
    diet: "VEG",
    allergens: ["PEANUTS"],
    city: "Bengaluru",
    ttl_seconds: 300,
    is_eval_user: true,
    label: "comp-test-qty",
  });
  const sr = await searchRestaurants(user, { city: "Bengaluru", diet: "PURE_VEG", open_only: true, limit: 1 }, "mcp");
  const menu = await getMenu(user, { restaurant_id: sr.restaurants[0].id, include_blocked: false }, "mcp");
  const allowed = menu.dishes.filter((d) => d.guardrail_status === "ALLOWED" && d.price_inr < 1000);
  assert.ok(allowed.length >= 2, "Need at least 2 allowed dishes");

  await addToCart(user, { dish_id: allowed[0].id, quantity: 1, replace_cart: true }, "mcp");
  const setRes = await executeQuantityIntent(user, parseQuantityIntent("Make it two")!);
  assert.equal(setRes.nextQty, 2, "SET must set qty to 2, not 3!");
  const incRes = await executeQuantityIntent(user, parseQuantityIntent("Add two more")!);
  assert.equal(incRes.nextQty, 4, "INCREMENT by 2 should yield 4");
  const mulRes = await executeQuantityIntent(user, parseQuantityIntent("Double it")!);
  assert.equal(mulRes.nextQty, 8, "MULTIPLY by 2 should yield 8");
  const decRes = await executeQuantityIntent(user, parseQuantityIntent("Remove one")!);
  assert.equal(decRes.nextQty, 7, "DECREMENT by 1 should yield 7");
  console.log("PASS: Quantity SET/INC/MULT/DEC end-to-end against commerce kernel");

  // 3. Ambiguous multi-item cart reference asks 1 clarifying question instead of guessing
  await addToCart(user, { dish_id: allowed[1].id, quantity: 1, replace_cart: false }, "mcp");
  const ambRes = await executeQuantityIntent(user, parseQuantityIntent("Make it two")!);
  assert.equal(ambRes.ambiguous, true, "Multiple items without dish name must ask clarification");
  const cartAfterAmb = await viewCart(user, "mcp");
  assert.equal(cartAfterAmb.items[0].quantity, 7, "Ambiguous request must not mutate cart");

  const remRes = await executeQuantityIntent(user, parseQuantityIntent(`Remove ${allowed[0].name}`)!);
  assert.equal(remRes.nextQty, 0, "Targeted REMOVE should clear matched dish");
  console.log("PASS: Ambiguous multi-item clarification + targeted REMOVE");

  // 4. Smart Recommendation Cards integrity & hard allergen filtering before ranking
  const cardsBalanced = await buildSmartRecommendationCards(user, "Find vegetarian food under ₹350. Avoid peanuts.", {
    decisionMode: "balanced",
    limit: 4,
  });
  assert.ok(cardsBalanced.length > 0, "Expected verified recommendation cards");
  for (const c of cardsBalanced) {
    assert.equal(c.guardrail_status, "ALLOWED", "Only ALLOWED dishes may appear");
    assert.ok(!c.allergens.includes("PEANUTS"), "PEANUTS dish must never appear");
    assert.ok(c.estimated_total_inr >= c.price_inr, "Estimated total must include fees");
    assert.ok(c.evidence.length >= 4, "Evidence items required");
  }

  const cardsCheap = await buildSmartRecommendationCards(user, "Find vegetarian dinner", {
    decisionMode: "lowest_price",
    limit: 4,
  });
  const cardsFast = await buildSmartRecommendationCards(user, "Find vegetarian dinner", {
    decisionMode: "fastest",
    limit: 4,
  });
  assert.ok(cardsCheap.length > 0 && cardsFast.length > 0, "Decision modes must return cards");
  console.log("PASS: Smart recommendation card integrity & decision modes");

  // 5. Required 8 MCP contract tools present & first, plus strict mode
  const requiredNames = [
    "search_restaurants",
    "get_menu",
    "add_to_cart",
    "view_cart",
    "preview_order",
    "place_order",
    "track_order",
    "cancel_order",
  ];
  assert.deepEqual(
    MCP_TOOLS.map((t) => t.name),
    requiredNames,
    "Exact 8 required MCP contract tools must match"
  );
  const prevStrict = process.env.MCP_LEGACY_STRICT;
  process.env.MCP_LEGACY_STRICT = "true";
  assert.equal(getExposedMcpTools().length, 8, "MCP_LEGACY_STRICT=true must expose exactly 8 tools");
  process.env.MCP_LEGACY_STRICT = prevStrict;
  assert.equal(getExposedMcpTools().length, 50, "Default mode must expose all 50 tools");
  console.log("PASS: MCP 8-tool contract order & MCP_LEGACY_STRICT=true");

  console.log("ALL COMPETITION-FINAL TESTS PASSED!");
}

main().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});

