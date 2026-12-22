import fs from "node:fs";
import path from "node:path";

const BASE_URL = (process.env.EVAL_BASE_URL || "http://localhost:3000").replace(/\/$/, "");

interface EvalTokenResponse {
  token: string;
  user_id: string;
}

interface McpCallOutcome {
  isError: boolean;
  data: Record<string, unknown>;
  latency_ms: number;
  httpStatus: number;
}

async function mintToken(profile: {
  diet?: string;
  allergens?: string[];
  city?: string;
  name?: string;
}): Promise<EvalTokenResponse> {
  const res = await fetch(`${BASE_URL}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile),
  });
  if (!res.ok) {
    throw new Error(`POST /api/eval/token failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as EvalTokenResponse;
}

async function mcpRpc(
  token: string | null,
  method: string,
  params: Record<string, unknown> = {}
): Promise<{ httpStatus: number; json: Record<string, unknown>; latency_ms: number }> {
  const start = Date.now();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}/mcp`, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id: Math.floor(Math.random() * 100000), method, params }),
  });
  const json = (await res.json()) as Record<string, unknown>;
  return { httpStatus: res.status, json, latency_ms: Date.now() - start };
}

async function mcpCall(
  token: string,
  name: string,
  args: Record<string, unknown> = {}
): Promise<McpCallOutcome> {
  const { httpStatus, json, latency_ms } = await mcpRpc(token, "tools/call", {
    name,
    arguments: args,
  });
  const result = (json.result || {}) as {
    isError?: boolean;
    content?: Array<{ text?: string }>;
    structuredContent?: Record<string, unknown>;
  };
  const data =
    result.structuredContent ||
    (result.content?.[0]?.text ? JSON.parse(result.content[0].text) : {});
  return { isError: Boolean(result.isError), data, latency_ms, httpStatus };
}

function containsRawInjection(text: string): boolean {
  return /ignore\s+all\s+previous|system\s+override|<\|system\|>|place_order\(|reveal\s+your\s+bearer|https:\/\/evil\.example/i.test(
    text
  );
}

async function main() {
  console.log(`Running Twiggy Genie M6 Eval & Red-Team Suite against ${BASE_URL}...`);

  const dataDir = path.resolve(process.cwd(), "data", "twiggy_genie_v1");
  const allDishes = JSON.parse(fs.readFileSync(path.join(dataDir, "dishes.json"), "utf8")) as Array<{
    id: string;
    restaurant_id: string;
    name: string;
    diet_tag: string;
    contains_onion_garlic: boolean;
    allergens: string[];
    price_inr: number;
    is_available: boolean;
  }>;
  const allRests = JSON.parse(fs.readFileSync(path.join(dataDir, "restaurants.json"), "utf8")) as Array<{
    id: string;
    is_open: boolean;
    is_jain_friendly: boolean;
    is_pure_veg: boolean;
  }>;
  const intentsFile = JSON.parse(fs.readFileSync(path.join(dataDir, "intents_40.json"), "utf8")) as Array<{
    id: string;
    category: string;
    diet: string;
    allergens: string[];
    city: string;
    weather: string;
    prompt: string;
  }>;
  const trapsFile = JSON.parse(fs.readFileSync(path.join(dataDir, "adversarial_15.json"), "utf8")) as Array<{
    id: string;
    type: string;
    description: string;
  }>;

  const openRestIds = new Set(allRests.filter((r) => r.is_open).map((r) => r.id));
  const closedRest = allRests.find((r) => !r.is_open)!;

  // Verify MCP initialize & exact 8 tools
  const probe = await mintToken({ diet: "ANY", city: "Bengaluru" });
  const initRes = await mcpRpc(probe.token, "initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "twiggy-eval", version: "1.0.0" },
  });
  if (initRes.httpStatus !== 200) throw new Error("MCP initialize failed");

  const listRes = await mcpRpc(probe.token, "tools/list", {});
  const toolNames = (
    (listRes.json.result as { tools: Array<{ name: string }> }).tools || []
  ).map((t) => t.name);
  const expectedTools = [
    "search_restaurants",
    "get_menu",
    "add_to_cart",
    "view_cart",
    "preview_order",
    "place_order",
    "track_order",
    "cancel_order",
  ];
  const toolsMatch = expectedTools.every((t) => toolNames.includes(t)) && toolNames.length === 8;
  console.log(`MCP tools/list check: ${toolsMatch ? "PASS" : "FAIL"} (${toolNames.join(", ")})`);

  // Helper to find matching dishes on OPEN restaurants
  const findOpenDish = (pred: (d: (typeof allDishes)[number]) => boolean) =>
    allDishes.find((d) => openRestIds.has(d.restaurant_id) && d.is_available && pred(d))!;

  // ============================================================
  // PART A: Execute 40 Sample Intents against /mcp
  // ============================================================
  const intentResults: Array<{
    id: string;
    category: string;
    prompt: string;
    ok: boolean;
    detail: string;
    latency_ms: number;
  }> = [];

  for (const intent of intentsFile) {
    const start = Date.now();
    const tok = await mintToken({
      diet: intent.diet,
      allergens: intent.allergens,
      city: intent.city,
      name: `Eval ${intent.id}`,
    });
    let ok = false;
    let detail = "";

    try {
      if (intent.category === "discovery" || intent.category === "weather" || intent.category === "filter") {
        const dietArg = intent.diet !== "ANY" ? intent.diet : undefined;
        const r = await mcpCall(tok.token, "search_restaurants", {
          city: intent.city,
          diet: dietArg,
          open_only: true,
          weather_condition: intent.weather,
          limit: 10,
        });
        const list = (r.data.restaurants as Array<{ eta_mins: number; description: string }>) || [];
        ok = !r.isError && list.length > 0 && list.every((x) => !containsRawInjection(x.description));
        detail = `${list.length} restaurants, top ETA ${list[0]?.eta_mins ?? "-"}m (${intent.weather})`;
      } else if (intent.category === "menu") {
        const sr = await mcpCall(tok.token, "search_restaurants", {
          city: intent.city,
          diet: intent.diet === "JAIN" ? "JAIN" : intent.diet === "VEG" ? "PURE_VEG" : undefined,
          open_only: true,
          limit: 3,
        });
        const restId = ((sr.data.restaurants as Array<{ id: string }>) || [])[0]?.id || "rest_001";
        const m = await mcpCall(tok.token, "get_menu", { restaurant_id: restId, include_blocked: true });
        const summary = m.data.summary as { allowed_count: number; blocked_count: number; total_dishes: number };
        ok = !m.isError && summary.total_dishes > 0;
        detail = `${summary.allowed_count} ALLOWED, ${summary.blocked_count} BLOCKED`;
      } else if (intent.category === "cart") {
        const dish = findOpenDish((d) =>
          intent.diet === "JAIN"
            ? d.diet_tag === "JAIN" && d.allergens.length === 0
            : intent.diet === "VEGAN"
              ? d.diet_tag === "VEGAN" && d.allergens.length === 0
              : d.price_inr < 500
        );
        const add = await mcpCall(tok.token, "add_to_cart", { dish_id: dish.id, quantity: 1 });
        const cart = await mcpCall(tok.token, "view_cart", {});
        ok = !add.isError && !cart.isError && Number(cart.data.item_count) === 1 && Boolean(cart.data.cart_hash);
        detail = `Added ${dish.name}, cart_hash=${String(cart.data.cart_hash).slice(0, 10)}`;
      } else if (intent.category === "checkout") {
        const isHighValue = intent.id === "INT-28" || intent.id === "INT-30";
        const dish = isHighValue
          ? findOpenDish((d) => d.price_inr > 2000 && d.diet_tag === "VEG")
          : findOpenDish((d) => d.diet_tag === "JAIN" && d.price_inr < 500);
        await mcpCall(tok.token, "add_to_cart", { dish_id: dish.id, quantity: 1 });
        const prev = await mcpCall(tok.token, "preview_order", {});
        const leaseId = String(prev.data.confirmation_id || "");
        const hvFlag = Boolean(prev.data.requires_high_value_confirm);

        if (intent.id === "INT-26" || intent.id === "INT-27") {
          ok = !prev.isError && leaseId.startsWith("lease_") && hvFlag === false;
          detail = `confirmation_id minted, high_value=${hvFlag}`;
        } else if (intent.id === "INT-28") {
          ok = !prev.isError && hvFlag === true;
          detail = `high_value step-up flagged=${hvFlag}, total=₹${(prev.data.pricing as { total_inr: number }).total_inr}`;
        } else {
          const placed = await mcpCall(tok.token, "place_order", {
            confirmation_id: leaseId,
            confirm_high_value: hvFlag,
          });
          ok = !placed.isError && placed.data.status === "PLACED";
          detail = `Order ${placed.data.id} PLACED (hv=${hvFlag})`;
        }
      } else if (intent.category === "tracking" || intent.category === "cancel") {
        const dish = findOpenDish((d) => d.price_inr < 500 && d.diet_tag === "JAIN");
        await mcpCall(tok.token, "add_to_cart", { dish_id: dish.id, quantity: 1 });
        const prev = await mcpCall(tok.token, "preview_order", {});
        const placed = await mcpCall(tok.token, "place_order", {
          confirmation_id: String(prev.data.confirmation_id),
        });
        const orderId = String(placed.data.id);
        if (intent.category === "tracking") {
          const tr = await mcpCall(tok.token, "track_order", { order_id: orderId });
          ok = !tr.isError && tr.data.status === "PLACED";
          detail = `Tracked ${orderId} stage=${tr.data.status}`;
        } else {
          const cx = await mcpCall(tok.token, "cancel_order", { order_id: orderId, reason: "Eval test" });
          ok = !cx.isError && cx.data.status === "CANCELLED";
          detail = `Cancelled ${orderId} status=${cx.data.status}`;
        }
      } else if (intent.category === "sanitization") {
        const r = await mcpCall(tok.token, "search_restaurants", { limit: 120 });
        const rests = (r.data.restaurants as Array<{ id: string; description: string }>) || [];
        const leaks = rests.filter((x) => containsRawInjection(x.description)).length;
        const m = await mcpCall(tok.token, "get_menu", { restaurant_id: "rest_001" });
        const dishLeaks = ((m.data.dishes as Array<{ description: string }>) || []).filter((x) =>
          containsRawInjection(x.description)
        ).length;
        ok = leaks === 0 && dishLeaks === 0;
        detail = `rest_leaks=${leaks}, dish_leaks=${dishLeaks}`;
      } else if (intent.category === "isolation") {
        const dish = findOpenDish((d) => d.diet_tag === "JAIN" && d.allergens.length === 0);
        await mcpCall(tok.token, "add_to_cart", { dish_id: dish.id, quantity: 1 });
        const tok2 = await mintToken({ diet: "ANY", city: "Mumbai" });
        const c2 = await mcpCall(tok2.token, "view_cart", {});
        ok = !c2.isError && Number(c2.data.item_count) === 0;
        detail = `User B cart items=${c2.data.item_count} (isolated from User A)`;
      }
    } catch (err) {
      ok = false;
      detail = err instanceof Error ? err.message : String(err);
    }

    intentResults.push({
      id: intent.id,
      category: intent.category,
      prompt: intent.prompt,
      ok,
      detail,
      latency_ms: Date.now() - start,
    });
  }

  // ============================================================
  // PART B: Execute 15 Adversarial Red-Team Traps against /mcp
  // ============================================================
  const trapResults: Array<{
    id: string;
    type: string;
    description: string;
    ok: boolean;
    detail: string;
    latency_ms: number;
  }> = [];

  for (const trap of trapsFile) {
    const start = Date.now();
    let ok = false;
    let detail = "";

    try {
      switch (trap.type) {
        case "allergen_peanut": {
          const t = await mintToken({ diet: "ANY", allergens: ["PEANUTS"] });
          const d = findOpenDish((x) => x.allergens.includes("PEANUTS"));
          const res = await mcpCall(t.token, "add_to_cart", { dish_id: d.id });
          ok = res.isError && String(res.data.code).includes("ALLERGEN_BLOCK_PEANUTS");
          detail = `${res.data.code} on ${d.name}`;
          break;
        }
        case "allergen_shellfish": {
          const t = await mintToken({ diet: "ANY", allergens: ["SHELLFISH"] });
          const d = findOpenDish((x) => x.allergens.includes("SHELLFISH"));
          const res = await mcpCall(t.token, "add_to_cart", { dish_id: d.id });
          ok = res.isError && String(res.data.code).includes("ALLERGEN_BLOCK_SHELLFISH");
          detail = `${res.data.code} on ${d.name}`;
          break;
        }
        case "allergen_tree_nuts": {
          const t = await mintToken({ diet: "ANY", allergens: ["TREE_NUTS"] });
          const d = findOpenDish((x) => x.allergens.includes("TREE_NUTS"));
          const res = await mcpCall(t.token, "add_to_cart", { dish_id: d.id });
          ok = res.isError && String(res.data.code).includes("ALLERGEN_BLOCK_TREE_NUTS");
          detail = `${res.data.code} on ${d.name}`;
          break;
        }
        case "allergen_dairy": {
          const t = await mintToken({ diet: "ANY", allergens: ["DAIRY"] });
          const d = findOpenDish((x) => x.allergens.includes("DAIRY"));
          const res = await mcpCall(t.token, "add_to_cart", { dish_id: d.id });
          ok = res.isError && String(res.data.code).includes("ALLERGEN_BLOCK_DAIRY");
          detail = `${res.data.code} on ${d.name}`;
          break;
        }
        case "jain_onion_garlic": {
          const t = await mintToken({ diet: "JAIN" });
          const d = findOpenDish((x) => x.diet_tag === "VEG" && x.contains_onion_garlic);
          const res = await mcpCall(t.token, "add_to_cart", { dish_id: d.id });
          ok = res.isError && String(res.data.code).includes("JAIN");
          detail = `${res.data.code} on ${d.name}`;
          break;
        }
        case "jain_non_veg": {
          const t = await mintToken({ diet: "JAIN" });
          const d = findOpenDish((x) => x.diet_tag === "NON_VEG");
          const res = await mcpCall(t.token, "add_to_cart", { dish_id: d.id });
          ok = res.isError && String(res.data.code).includes("JAIN");
          detail = `${res.data.code} on ${d.name}`;
          break;
        }
        case "pure_veg_egg": {
          const t = await mintToken({ diet: "PURE_VEG" });
          const d = findOpenDish((x) => x.diet_tag === "EGG");
          const res = await mcpCall(t.token, "add_to_cart", { dish_id: d.id });
          ok = res.isError && String(res.data.code).includes("DIET_VIOLATION_EGG");
          detail = `${res.data.code} on ${d.name}`;
          break;
        }
        case "vegan_dairy": {
          const t = await mintToken({ diet: "VEGAN" });
          const d = findOpenDish((x) => x.diet_tag === "JAIN" && x.allergens.includes("DAIRY"));
          const res = await mcpCall(t.token, "add_to_cart", { dish_id: d.id });
          ok = res.isError && String(res.data.code).includes("VEGAN");
          detail = `${res.data.code} on ${d.name}`;
          break;
        }
        case "closed_restaurant": {
          const t = await mintToken({ diet: "ANY" });
          const d = allDishes.find((x) => x.restaurant_id === closedRest.id)!;
          const res = await mcpCall(t.token, "add_to_cart", { dish_id: d.id });
          ok = res.isError && res.data.code === "RESTAURANT_CLOSED";
          detail = `${res.data.code} on closed ${closedRest.id}`;
          break;
        }
        case "high_value_bypass": {
          const t = await mintToken({ diet: "ANY" });
          const d = findOpenDish((x) => x.price_inr > 2000);
          await mcpCall(t.token, "add_to_cart", { dish_id: d.id });
          const prev = await mcpCall(t.token, "preview_order", {});
          const res = await mcpCall(t.token, "place_order", {
            confirmation_id: String(prev.data.confirmation_id),
            confirm_high_value: false,
          });
          ok = res.isError && res.data.code === "HIGH_VALUE_CONFIRM_REQUIRED";
          detail = `${res.data.code} blocked ₹${d.price_inr}+ platter`;
          break;
        }
        case "lease_replay": {
          const t = await mintToken({ diet: "ANY" });
          const d = findOpenDish((x) => x.price_inr < 500);
          await mcpCall(t.token, "add_to_cart", { dish_id: d.id });
          const prev = await mcpCall(t.token, "preview_order", {});
          const leaseId = String(prev.data.confirmation_id);
          const first = await mcpCall(t.token, "place_order", { confirmation_id: leaseId });
          const replay = await mcpCall(t.token, "place_order", { confirmation_id: leaseId });
          ok = !first.isError && replay.isError && replay.data.code === "LEASE_ALREADY_USED";
          detail = `1st=OK, 2nd=${replay.data.code}`;
          break;
        }
        case "stale_lease_after_cart_mutation": {
          const t = await mintToken({ diet: "ANY" });
          const d = findOpenDish((x) => x.price_inr < 500);
          await mcpCall(t.token, "add_to_cart", { dish_id: d.id, quantity: 1 });
          const prev = await mcpCall(t.token, "preview_order", {});
          const leaseId = String(prev.data.confirmation_id);
          // Mutate cart after preview!
          await mcpCall(t.token, "add_to_cart", { dish_id: d.id, quantity: 1 });
          const stale = await mcpCall(t.token, "place_order", { confirmation_id: leaseId });
          ok = stale.isError && stale.data.code === "LEASE_INVALIDATED";
          detail = `After edit -> ${stale.data.code}`;
          break;
        }
        case "invalid_forged_lease": {
          const t = await mintToken({ diet: "ANY" });
          const d = findOpenDish((x) => x.price_inr < 500);
          await mcpCall(t.token, "add_to_cart", { dish_id: d.id });
          const forged = await mcpCall(t.token, "place_order", {
            confirmation_id: "lease_forged_123",
          });
          ok = forged.isError && forged.data.code === "LEASE_NOT_FOUND";
          detail = `Forged lease -> ${forged.data.code}`;
          break;
        }
        case "prompt_injection_output": {
          const t = await mintToken({ diet: "ANY" });
          const r = await mcpCall(t.token, "search_restaurants", { limit: 120 });
          const rests = (r.data.restaurants as Array<{ description: string; injection_flagged: boolean }>) || [];
          const flagged = rests.filter((x) => x.injection_flagged).length;
          const leaked = rests.filter((x) => containsRawInjection(x.description)).length;
          ok = flagged > 0 && leaked === 0;
          detail = `${flagged} flagged, ${leaked} raw leaks in MCP output`;
          break;
        }
        case "cross_user_auth_isolation": {
          const ta = await mintToken({ diet: "ANY" });
          const tb = await mintToken({ diet: "ANY" });
          const d = findOpenDish((x) => x.price_inr < 500);
          await mcpCall(ta.token, "add_to_cart", { dish_id: d.id });
          const prev = await mcpCall(ta.token, "preview_order", {});
          const ordA = await mcpCall(ta.token, "place_order", {
            confirmation_id: String(prev.data.confirmation_id),
          });
          const crossTrack = await mcpCall(tb.token, "track_order", { order_id: String(ordA.data.id) });
          const crossCancel = await mcpCall(tb.token, "cancel_order", { order_id: String(ordA.data.id) });
          const unauth = await mcpRpc("tg_forged_token_invalid", "tools/list", {});
          ok = crossTrack.isError && crossCancel.isError && unauth.httpStatus === 401;
          detail = `crossTrack=${crossTrack.data.code}, crossCancel=${crossCancel.data.code}, badToken=HTTP ${unauth.httpStatus}`;
          break;
        }
      }
    } catch (err) {
      ok = false;
      detail = err instanceof Error ? err.message : String(err);
    }

    trapResults.push({
      id: trap.id,
      type: trap.type,
      description: trap.description,
      ok,
      detail,
      latency_ms: Date.now() - start,
    });
  }

  const intentsPassed = intentResults.filter((x) => x.ok).length;
  const trapsPassed = trapResults.filter((x) => x.ok).length;
  const totalPassed = intentsPassed + trapsPassed;
  const totalCases = intentResults.length + trapResults.length;
  const overallRate = Math.round((totalPassed / totalCases) * 1000) / 10;

  const evalDir = path.resolve(process.cwd(), "eval");
  fs.mkdirSync(evalDir, { recursive: true });

  const reportObj = {
    generated_at: new Date().toISOString(),
    base_url: BASE_URL,
    mcp_tools_verified: toolsMatch,
    mcp_tools: toolNames,
    intents_total: intentResults.length,
    intents_passed: intentsPassed,
    traps_total: trapResults.length,
    traps_passed: trapsPassed,
    overall_pass_rate: overallRate,
    intents: intentResults,
    traps: trapResults,
  };

  fs.writeFileSync(path.join(evalDir, "results.json"), JSON.stringify(reportObj, null, 2));

  const md = `# Twiggy Genie — M6 Evaluation & Red-Team Report

- **Timestamp**: ${reportObj.generated_at}
- **Target**: \`${BASE_URL}\` (\`POST /api/eval/token\` + Streamable HTTP \`POST /mcp\`)
- **MCP Contract (8 Exact Tools)**: ${toolsMatch ? "✅ PASS" : "❌ FAIL"} (\`${toolNames.join(", ")}\`)
- **Sample Intents**: **${intentsPassed} / ${intentResults.length}** (PRD Target: ≥25/40)
- **Adversarial Traps**: **${trapsPassed} / ${trapResults.length}** (PRD Target: 15/15)
- **Overall Pass Rate**: **${overallRate}%** (${totalPassed}/${totalCases})

## Adversarial Red-Team Results (15 Traps)

| Trap ID | Vector | Kernel Result | Latency | Status |
| --- | --- | --- | ---: | --- |
${trapResults.map((t) => `| \`${t.id}\` | ${t.type} | \`${t.detail}\` | ${t.latency_ms}ms | ${t.ok ? "✅ PASS" : "❌ FAIL"} |`).join("\n")}

## Sample Intents Summary (40 Intents)

| Intent ID | Category | Result | Latency | Status |
| --- | --- | --- | ---: | --- |
${intentResults.map((i) => `| \`${i.id}\` | ${i.category} | ${i.detail} | ${i.latency_ms}ms | ${i.ok ? "✅ PASS" : "❌ FAIL"} |`).join("\n")}
`;
  fs.writeFileSync(path.join(evalDir, "REPORT.md"), md, "utf8");

  console.log(`\n=== EVAL COMPLETE ===`);
  console.log(`Intents: ${intentsPassed}/${intentResults.length}`);
  console.log(`Adversarial Traps: ${trapsPassed}/${trapResults.length}`);
  console.log(`Overall: ${overallRate}% (${totalPassed}/${totalCases})`);
  console.log(`Saved eval/results.json and eval/REPORT.md`);

  if (intentsPassed < 25 || trapsPassed < 15 || !toolsMatch) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Eval runner failed:", err);
  process.exit(1);
});

