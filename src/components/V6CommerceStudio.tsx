"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Dna,
  Download,
  FileCheck2,
  Handshake,
  Play,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Wallet,
} from "lucide-react";
import type { CartView } from "@/lib/types";
import type { CompilationResult, CompiledMealPlan } from "@/lib/v6/meal-compiler";
import type { ReverseMerchantOffer } from "@/lib/v6/reverse-marketplace";
import type { NegotiationSessionResult } from "@/lib/v6/negotiator";
import type { DecisionReceipt } from "@/lib/v6/decision-receipt";
import type { FoodDnaFingerprint } from "@/lib/v6/food-dna";

const FLAGSHIP_PROMPT =
  "I need dinner for four people under ₹800. One person wants Jain food, everyone likes spicy meals, and I don't want hidden delivery charges.";

export function V6CommerceStudio({
  token,
  onCartUpdated,
  onToast,
}: {
  token: string;
  onCartUpdated: (cart: CartView) => void;
  onToast: (msg: string, tone: "ok" | "error") => void;
}) {
  const [prompt, setPrompt] = useState(FLAGSHIP_PROMPT);
  const [busy, setBusy] = useState(false);
  const [challengeData, setChallengeData] = useState<{
    lifecycle: string[];
    duration_ms: number;
    compilation: CompilationResult;
    marketplace_offers: ReverseMerchantOffer[];
    negotiation: NegotiationSessionResult;
    receipt: DecisionReceipt;
  } | null>(null);

  const [dnaQuery, setDnaQuery] = useState("paneer tikka");
  const [dnaLessSpicy, setDnaLessSpicy] = useState(true);
  const [dnaCheaper, setDnaCheaper] = useState(true);
  const [dnaBusy, setDnaBusy] = useState(false);
  const [dnaResult, setDnaResult] = useState<{
    reference: FoodDnaFingerprint | null;
    matches: Array<FoodDnaFingerprint & { similarity: number; reason: string }>;
  } | null>(null);

  const [loadingPlanId, setLoadingPlanId] = useState<string | null>(null);

  async function runChallenge(customPrompt?: string) {
    const activePrompt = (customPrompt ?? prompt).trim();
    if (!activePrompt) return;
    setPrompt(activePrompt);
    setBusy(true);
    try {
      const res = await fetch("/api/v6/dinner-challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ prompt: activePrompt }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast(json.message || "Could not run Intelligent Dinner Challenge.", "error");
        return;
      }
      setChallengeData(json);
      onToast(
        json.compilation.feasible
          ? `Compiled & negotiated ${json.marketplace_offers.length} verified offer(s) in ${json.duration_ms}ms.`
          : "Constraint conflicts detected — review flexible suggestions.",
        json.compilation.feasible ? "ok" : "error"
      );
    } finally {
      setBusy(false);
    }
  }

  async function loadPlanIntoCart(plan: CompiledMealPlan) {
    setLoadingPlanId(plan.plan_id);
    try {
      let lastCart: CartView | null = null;
      for (let i = 0; i < plan.items.length; i++) {
        const item = plan.items[i];
        const res = await fetch("/api/cart", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            dish_id: item.dish_id,
            quantity: item.quantity,
            replace_cart: i === 0,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          onToast(json.message || `Could not add ${item.name}.`, "error");
          return;
        }
        lastCart = json.cart;
      }
      if (lastCart) onCartUpdated(lastCart);
      onToast(`Loaded ${plan.restaurant_name} meal into cart (review bill before ordering).`, "ok");
    } finally {
      setLoadingPlanId(null);
    }
  }

  async function runFoodDna() {
    if (!dnaQuery.trim()) return;
    setDnaBusy(true);
    try {
      const res = await fetch("/api/food-dna/similar", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          query: dnaQuery.trim(),
          less_spicy: dnaLessSpicy,
          cheaper: dnaCheaper,
          limit: 4,
        }),
      });
      if (res.ok) setDnaResult(await res.json());
    } finally {
      setDnaBusy(false);
    }
  }

  function downloadReceipt(rcpt: DecisionReceipt) {
    const blob = new Blob([JSON.stringify(rcpt, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${rcpt.receipt_id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Flagship Hero Card */}
      <div className="glass-premium p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5E2B]/15 text-[#FF5E2B] dark:text-[#FFB84D] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider">
              <Sparkles className="w-3 h-3" />
              Twiggy Genie 6.0 · Flagship Demo
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-stone-900 dark:text-[#FAF6F1]">
              The Intelligent Dinner Challenge
            </h2>
            <p className="text-xs text-stone-600 dark:text-[#A8A09A]">
              Understand → Compile → Discover → Compose → Negotiate → Compare True Cost → Verify → Decision Receipt
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => runChallenge()}
            className="btn-gradient inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-extrabold shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            {busy ? "Running Pipeline..." : "Run Flagship Challenge"}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe people, budget, Jain/diet, spice & delivery deadline..."
            className="flex-1 rounded-full glass-capsule px-4 py-2.5 text-xs sm:text-sm text-stone-900 dark:text-[#FAF6F1] focus:outline-none focus:ring-2 focus:ring-[#FF5E2B]/40"
          />
          <button
            type="button"
            onClick={() => runChallenge("Dinner for four under ₹150 with Jain food and no peanuts")}
            className="glass-pill rounded-full px-3.5 py-2 text-[11px] font-semibold text-stone-700 dark:text-stone-200 hover:border-[#FF5E2B]/50 shrink-0"
          >
            Test Impossible Budget
          </button>
        </div>
      </div>

      {/* Live Pipeline Results */}
      {challengeData && (
        <div className="space-y-4">
          {/* Lifecycle Breadcrumb */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {challengeData.lifecycle.map((step, idx) => (
              <React.Fragment key={step}>
                <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-3 py-1 text-[10px] font-bold">
                  <CheckCircle2 className="w-3 h-3" />
                  {step}
                </span>
                {idx < challengeData.lifecycle.length - 1 && (
                  <ArrowRight className="w-3 h-3 text-stone-400 shrink-0" />
                )}
              </React.Fragment>
            ))}
            <span className="ml-auto text-[10px] font-mono text-stone-400 shrink-0">
              {challengeData.duration_ms}ms · simulated offers
            </span>
          </div>

          {/* 1. GenieMealCompiler Specification */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 glass-panel p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-display font-bold text-stone-900 dark:text-white">
                <FileCheck2 className="w-4 h-4 text-[#FF5E2B]" />
                GenieMealCompiler Spec
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl glass-capsule p-2">
                  <div className="font-extrabold text-stone-900 dark:text-white">{challengeData.compilation.spec.people}</div>
                  <div className="text-[10px] text-stone-500">People</div>
                </div>
                <div className="rounded-xl glass-capsule p-2">
                  <div className="font-extrabold text-stone-900 dark:text-white">₹{challengeData.compilation.spec.budget_inr}</div>
                  <div className="text-[10px] text-stone-500">Max Payable</div>
                </div>
                <div className="rounded-xl glass-capsule p-2">
                  <div className="font-extrabold text-stone-900 dark:text-white">{challengeData.compilation.spec.require_jain_count}</div>
                  <div className="text-[10px] text-stone-500">Jain Meal(s)</div>
                </div>
              </div>
              <div className="space-y-1 text-[11px]">
                <div className="font-bold text-emerald-700 dark:text-emerald-400">Hard Constraints (Never Relaxed)</div>
                {challengeData.compilation.spec.hard_constraints.map((c) => (
                  <div key={c} className="flex items-center gap-1.5 text-stone-700 dark:text-stone-300">
                    <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" />
                    {c}
                  </div>
                ))}
              </div>
              {challengeData.compilation.conflicts.length > 0 && (
                <div className="rounded-xl border border-amber-400/50 bg-amber-50/90 dark:bg-amber-950/40 p-3 space-y-1.5 text-[11px]">
                  <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Constraint Debugger
                  </div>
                  {challengeData.compilation.conflicts.map((cf) => (
                    <div key={cf.code} className="space-y-0.5 text-amber-900/90 dark:text-amber-100">
                      <p>{cf.detail}</p>
                      <p className="font-semibold">Suggestion: {cf.flexible_suggestion}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 2. GenieNegotiator Timeline */}
            <div className="lg:col-span-7 glass-panel p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-display font-bold text-stone-900 dark:text-white">
                  <Handshake className="w-4 h-4 text-[#FF5E2B]" />
                  GenieNegotiator · AI-to-AI Protocol
                </div>
                <span className="rounded-full glass-pill px-2.5 py-0.5 text-[10px] font-semibold text-stone-500 dark:text-stone-300">
                  Simulated · {challengeData.negotiation.rounds_completed}/{challengeData.negotiation.max_rounds} rounds
                </span>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {challengeData.negotiation.messages.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-stone-200/70 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] px-3 py-2 text-[11px] space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-bold text-stone-900 dark:text-white">
                        <Bot className="w-3 h-3 text-[#FF5E2B]" />
                        {m.sender.replace(/_/g, " ")}
                      </span>
                      <span className="rounded bg-[#FF5E2B]/15 text-[#C2410C] dark:text-[#FFB84D] px-1.5 py-0.5 text-[9px] font-bold">
                        R{m.round} · {m.type}
                      </span>
                    </div>
                    <p className="text-stone-600 dark:text-stone-300">{m.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 3. GenieReverse Competing Offers + GenieFair True Cost */}
          {challengeData.marketplace_offers.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-stone-900 dark:text-white flex items-center gap-2">
                  <Store className="w-4 h-4 text-[#FF5E2B]" />
                  GenieReverse Offers &amp; GenieFair True Cost Comparison
                </h3>
                <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                  Simulated catalog offers · Real paise math
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {challengeData.marketplace_offers.slice(0, 3).map((offer) => {
                  const tc = offer.plan.true_cost;
                  const subPct = Math.round((tc.subtotal_inr / Math.max(1, tc.total_inr)) * 100);
                  const delPct = Math.round((tc.delivery_fee_inr / Math.max(1, tc.total_inr)) * 100);
                  const taxPct = Math.max(0, 100 - subPct - delPct);
                  return (
                    <div key={offer.offer_id} className="glass-panel p-4 flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-block rounded-full bg-[#FF5E2B]/15 text-[#C2410C] dark:text-[#FFB84D] px-2 py-0.5 text-[9px] font-extrabold uppercase mb-1">
                            {offer.tag.replace("_", " ")}
                          </span>
                          <div className="font-display text-sm font-extrabold text-stone-900 dark:text-white">
                            {offer.restaurant_name}
                          </div>
                          <div className="text-[10px] text-stone-500 dark:text-[#A8A09A] flex items-center gap-2">
                            <span className="inline-flex items-center gap-0.5"><Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" /> {offer.rating.toFixed(1)}</span>
                            <span className="inline-flex items-center gap-0.5"><Clock className="w-2.5 h-2.5" /> {offer.eta_mins}m</span>
                            <span>Info {offer.plan.avg_quality_score}/100</span>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-display text-lg font-extrabold text-stone-900 dark:text-white">
                            ₹{tc.total_inr}
                          </div>
                          <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                            ₹{tc.cost_per_serving_inr}/person
                          </div>
                        </div>
                      </div>

                      {/* GenieFair Stacked True-Cost Bar */}
                      <div className="space-y-1">
                        <div className="flex h-2 rounded-full overflow-hidden bg-stone-200 dark:bg-white/10">
                          <div style={{ width: `${subPct}%` }} className="bg-[#FF5E2B]" title="Subtotal" />
                          <div style={{ width: `${delPct}%` }} className="bg-sky-500" title="Delivery" />
                          <div style={{ width: `${taxPct}%` }} className="bg-amber-400" title="GST" />
                        </div>
                        <div className="flex justify-between text-[10px] text-stone-500 dark:text-stone-400">
                          <span>Items ₹{tc.subtotal_inr}</span>
                          <span>Del ₹{tc.delivery_fee_inr}</span>
                          <span>GST ₹{tc.taxes_inr}</span>
                        </div>
                      </div>

                      <ul className="space-y-1 text-[11px] text-stone-700 dark:text-stone-300">
                        {offer.plan.items.map((it) => (
                          <li key={it.dish_id} className="flex justify-between gap-2">
                            <span className="truncate">{it.quantity}× {it.name}</span>
                            <span className="shrink-0 font-semibold">₹{it.line_total_inr}</span>
                          </li>
                        ))}
                      </ul>

                      <button
                        type="button"
                        disabled={loadingPlanId === offer.plan.plan_id}
                        onClick={() => loadPlanIntoCart(offer.plan)}
                        className="mt-auto btn-gradient rounded-full py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        {loadingPlanId === offer.plan.plan_id ? "Loading Cart..." : "Approve & Load Cart"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. GenieDecisionReceipt */}
          <div className="glass-panel p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-display font-bold text-stone-900 dark:text-white">
                <Receipt className="w-4 h-4 text-[#FF5E2B]" />
                GenieDecisionReceipt · Auditable SHA-256 Record
              </div>
              <button
                type="button"
                onClick={() => downloadReceipt(challengeData.receipt)}
                className="glass-pill rounded-full px-3 py-1 text-[11px] font-semibold inline-flex items-center gap-1 text-stone-700 dark:text-stone-200 hover:border-[#FF5E2B]/50"
              >
                <Download className="w-3 h-3" /> Download JSON
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="rounded-xl glass-capsule p-2.5">
                <div className="text-stone-500 text-[10px]">Receipt ID</div>
                <div className="font-mono font-bold truncate">{challengeData.receipt.receipt_id}</div>
              </div>
              <div className="rounded-xl glass-capsule p-2.5">
                <div className="text-stone-500 text-[10px]">Evaluated / Rejected</div>
                <div className="font-bold">
                  {challengeData.receipt.candidates_evaluated} / {challengeData.receipt.candidates_rejected}
                </div>
              </div>
              <div className="rounded-xl glass-capsule p-2.5">
                <div className="text-stone-500 text-[10px]">Status</div>
                <div className="font-bold text-emerald-600 dark:text-emerald-400">
                  {challengeData.receipt.verification_status}
                </div>
              </div>
              <div className="rounded-xl glass-capsule p-2.5">
                <div className="text-stone-500 text-[10px]">SHA-256 Hash</div>
                <div className="font-mono truncate">{challengeData.receipt.content_hash_sha256.slice(0, 14)}…</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* GenieFoodDNA Similarity Explorer */}
      <div className="glass-panel p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-stone-900 dark:text-white flex items-center gap-2">
              <Dna className="w-4 h-4 text-[#FF5E2B]" />
              GenieFoodDNA — Taste Fingerprint Finder
            </h3>
            <p className="text-[11px] text-stone-500 dark:text-[#A8A09A]">
              Find dishes with similar flavor profiles (heuristic estimates with explicit provenance).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={dnaQuery}
            onChange={(e) => setDnaQuery(e.target.value)}
            placeholder="e.g. paneer tikka, biryani, dosa"
            className="flex-1 min-w-[180px] rounded-full glass-capsule px-4 py-2 text-xs text-stone-900 dark:text-white focus:outline-none"
          />
          <label className="inline-flex items-center gap-1.5 rounded-full glass-pill px-3 py-1.5 text-[11px] cursor-pointer">
            <input type="checkbox" checked={dnaLessSpicy} onChange={(e) => setDnaLessSpicy(e.target.checked)} className="accent-[#FF5E2B]" />
            Less spicy
          </label>
          <label className="inline-flex items-center gap-1.5 rounded-full glass-pill px-3 py-1.5 text-[11px] cursor-pointer">
            <input type="checkbox" checked={dnaCheaper} onChange={(e) => setDnaCheaper(e.target.checked)} className="accent-[#FF5E2B]" />
            Cheaper
          </label>
          <button
            type="button"
            disabled={dnaBusy}
            onClick={runFoodDna}
            className="btn-gradient rounded-full px-4 py-2 text-xs font-bold"
          >
            {dnaBusy ? "Matching..." : "Find Similar"}
          </button>
        </div>

        {dnaResult && dnaResult.matches.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            {dnaResult.matches.map((m) => (
              <div key={m.dish_id} className="rounded-2xl border border-stone-200/70 dark:border-white/10 bg-white/75 dark:bg-white/[0.04] p-3 space-y-2 text-xs">
                <div className="font-display font-bold text-stone-900 dark:text-white truncate">{m.dish_name}</div>
                <div className="text-[10px] text-stone-500 dark:text-[#A8A09A] truncate">{m.restaurant_name} · ₹{m.price_inr}</div>
                <div className="text-[10px] font-semibold text-[#FF5E2B] dark:text-[#FFB84D]">{m.reason}</div>
                <div className="space-y-1 text-[9px] text-stone-500">
                  {(["spice", "richness", "smokiness", "creaminess"] as const).map((k) => (
                    <div key={k} className="flex items-center gap-2">
                      <span className="w-14 capitalize">{k}</span>
                      <div className="flex-1 h-1.5 rounded-full bg-stone-200 dark:bg-white/10 overflow-hidden">
                        <div style={{ width: `${m.vector[k]}%` }} className="h-full rounded-full bg-gradient-to-r from-[#FF5E2B] to-[#FFB84D]" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

