"use client";

import React, { useEffect, useState } from "react";
import {
  Calculator,
  Info,
  Plus,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import type { CartView, UserProfile } from "@/lib/types";
import { getDishImage } from "@/lib/ui/food-images";

interface RagItem {
  dish_id: string;
  restaurant_id: string;
  restaurant_name: string;
  name: string;
  category: string;
  price_inr: number;
  diet_tag: string;
  eta_mins: number;
  description: string;
  keyword_score: number;
  vector_score: number;
  rrf_score: number;
  reason_codes: string[];
}

interface OptimizedCombo {
  restaurant_id: string;
  restaurant_name: string;
  items: Array<{ dish_id: string; name: string; quantity: number; line_total_paise: number }>;
  subtotal_paise: number;
  delivery_fee_paise: number;
  taxes_paise: number;
  total_paise: number;
  remaining_budget_paise: number;
  algorithm: string;
  explanation: string[];
}

interface GroupSummary {
  id: string;
  invite_code: string;
  name: string;
  city: string;
  total_budget_paise: number;
  status: string;
  member_count: number;
  approved_count: number;
}

export function IntelligenceHub({
  token,
  user,
  onCartUpdated,
  onToast,
}: {
  token: string;
  user: UserProfile;
  onCartUpdated: (cart: CartView) => void;
  onToast: (msg: string, tone: "ok" | "error") => void;
}) {
  const [sub, setSub] = useState<"rag" | "budget" | "group">("rag");

  // RAG state
  const [ragQuery, setRagQuery] = useState("spicy paneer or jain rice");
  const [ragMode, setRagMode] = useState<"hybrid" | "keyword" | "vector">("hybrid");
  const [ragResults, setRagResults] = useState<RagItem[]>([]);
  const [ragMeta, setRagMeta] = useState<{ lang: string; latency: number; safeCount: number } | null>(null);
  const [ragBusy, setRagBusy] = useState(false);

  // Dish detail drawer (nutrition + graph + explanation + substitutes)
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);

  // Budget optimizer state
  const [budgetInr, setBudgetInr] = useState(600);
  const [people, setPeople] = useState(2);
  const [budgetRes, setBudgetRes] = useState<{ feasible: boolean; reason?: string; best: OptimizedCombo | null; alternatives: OptimizedCombo[] } | null>(null);

  // Group ordering state
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [groupName, setGroupName] = useState("Team Lunch");
  const [groupBudget, setGroupBudget] = useState(1200);
  const [inviteJoin, setInviteJoin] = useState("");
  const [groupOpt, setGroupOpt] = useState<{ feasible: boolean; reason?: string; restaurant_name?: string; total_paise?: number; allocations: Array<{ member_label: string; dish_name: string; item_price_paise: number; delivery_share_paise: number; tax_share_paise: number; total_share_paise: number }> } | null>(null);

  async function runRagSearch() {
    if (!ragQuery.trim()) return;
    setRagBusy(true);
    try {
      const qs = new URLSearchParams({ q: ragQuery, mode: ragMode, limit: "12" });
      const res = await fetch(`/api/rag/search?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setRagResults(json.results || []);
        setRagMeta({
          lang: json.detected_language,
          latency: json.retrieval_latency_ms,
          safeCount: json.total_safe_candidates,
        });
      }
    } finally {
      setRagBusy(false);
    }
  }

  async function openDishDetails(dishId: string) {
    const res = await fetch(`/api/dishes/${encodeURIComponent(dishId)}/details`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) setDetail(await res.json());
  }

  async function addDish(dishId: string) {
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ dish_id: dishId, quantity: 1, replace_cart: true }),
    });
    const json = await res.json();
    if (!res.ok) onToast(json.message || json.error || "Blocked", "error");
    else {
      onCartUpdated(json.cart);
      onToast("Added dish to cart", "ok");
    }
  }

  async function runBudgetOptimizer() {
    const res = await fetch("/api/budget/optimize", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ budget_inr: Number(budgetInr), people_count: Number(people), city: user.default_city }),
    });
    if (res.ok) setBudgetRes(await res.json());
  }

  async function loadGroups() {
    const res = await fetch("/api/groups", { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      const json = await res.json();
      setGroups(json.groups || []);
    }
  }

  async function handleCreateGroup() {
    const res = await fetch("/api/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: groupName, total_budget_inr: Number(groupBudget), city: user.default_city }),
    });
    if (res.ok) {
      const json = await res.json();
      onToast(`Created group! Invite code: ${json.group.invite_code}`, "ok");
      void loadGroups();
    }
  }

  async function handleJoinGroup() {
    if (!inviteJoin.trim()) return;
    const res = await fetch("/api/groups/join", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ invite_code: inviteJoin.trim() }),
    });
    const json = await res.json();
    if (!res.ok) onToast(json.error || "Could not join", "error");
    else {
      onToast("Joined group order!", "ok");
      setInviteJoin("");
      void loadGroups();
    }
  }

  async function handleOptimizeGroup(groupId: string) {
    const res = await fetch(`/api/groups/${encodeURIComponent(groupId)}/optimize`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) setGroupOpt(await res.json());
  }

  useEffect(() => {
    void runRagSearch();
    void loadGroups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {[
          { k: "rag", label: "Hybrid RAG Discovery", icon: Sparkles },
          { k: "budget", label: "Paise DP Budget Planner", icon: Calculator },
          { k: "group", label: "Collaborative Group Order", icon: Users },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.k}
              onClick={() => setSub(t.k as "rag" | "budget" | "group")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold border transition ${
                sub === t.k
                  ? "btn-gradient text-white border-transparent shadow-md"
                  : "glass-panel text-stone-700 dark:text-stone-200 hover:border-brand-400"
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${sub === t.k ? "text-white" : "text-brand-500"}`} />
              {t.label}
            </button>
          );
        })}
      </div>

      {sub === "rag" && (
        <div className="rounded-3xl glass-panel p-5 space-y-4">
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={ragQuery}
                onChange={(e) => setRagQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && runRagSearch()}
                placeholder="Search in English, Hindi, Hinglish, or Telugu (e.g. జైన్ పనీర్)..."
                className="w-full rounded-xl border border-stone-200/80 dark:border-white/15 bg-white/80 dark:bg-white/5 pl-9 pr-3 py-2 text-xs text-stone-900 dark:text-white focus:ring-2 focus:ring-brand-400 focus:outline-none"
              />
            </div>
            <select
              value={ragMode}
              onChange={(e) => setRagMode(e.target.value as "hybrid" | "keyword" | "vector")}
              className="rounded-xl border border-stone-200/80 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs font-medium text-stone-800 dark:text-stone-100"
            >
              <option value="hybrid" className="bg-white dark:bg-[#211916]">Hybrid (RRF)</option>
              <option value="keyword" className="bg-white dark:bg-[#211916]">Keyword only</option>
              <option value="vector" className="bg-white dark:bg-[#211916]">Vector only</option>
            </select>
            <button
              onClick={runRagSearch}
              disabled={ragBusy}
              className="rounded-xl btn-gradient px-4 py-2 text-xs font-semibold text-white"
            >
              {ragBusy ? "Searching..." : "Search"}
            </button>
          </div>

          {ragMeta && (
            <div className="text-[11px] font-mono text-stone-500 dark:text-stone-400 flex flex-wrap gap-3">
              <span>lang: <strong className="text-stone-900 dark:text-white">{ragMeta.lang}</strong></span>
              <span>safe_candidates: <strong className="text-stone-900 dark:text-white">{ragMeta.safeCount}</strong></span>
              <span>latency: <strong className="text-stone-900 dark:text-white">{ragMeta.latency}ms</strong></span>
              <span className="text-emerald-700 dark:text-emerald-400">Hard diet/allergen filters enforced before ranking</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {ragResults.map((item) => (
              <div key={item.dish_id} className="group rounded-2xl surface-readable overflow-hidden hover:border-brand-400 transition shadow-sm flex flex-col">
                <div className="relative h-36 w-full overflow-hidden">
                  <img
                    src={getDishImage(item.name, item.category)}
                    alt={item.name}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                  <span className="absolute bottom-2 right-2 rounded-lg bg-black/65 backdrop-blur-md px-2 py-0.5 text-xs font-bold text-white">
                    ₹{item.price_inr}
                  </span>
                </div>
                <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-stone-900 dark:text-[#FFF8F0] truncate">{item.name}</div>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400">{item.restaurant_name} • {item.eta_mins}m</div>
                    </div>
                    <p className="text-[11px] text-stone-600 dark:text-stone-300 line-clamp-2">{item.description}</p>
                    <div className="flex flex-wrap gap-1">
                      {item.reason_codes.slice(0, 4).map((rc) => (
                        <span key={rc} className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                          {rc}
                        </span>
                      ))}
                    </div>
                    <div className="text-[10px] font-mono text-stone-400">
                      kw:{item.keyword_score} · vec:{item.vector_score} · rrf:{item.rrf_score}
                    </div>
                  </div>
                  <div className="flex gap-1.5 pt-1">
                    <button
                      onClick={() => openDishDetails(item.dish_id)}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl border border-stone-200 dark:border-white/15 px-2 py-1.5 text-[11px] font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-white/10"
                    >
                      <Info className="w-3 h-3" /> Graph & Nutrition
                    </button>
                    <button
                      onClick={() => addDish(item.dish_id)}
                      className="inline-flex items-center gap-1 rounded-xl btn-gradient px-3 py-1.5 text-[11px] font-semibold text-white"
                    >
                      <Plus className="w-3 h-3" /> Add
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === "budget" && (
        <div className="rounded-3xl glass-panel p-5 space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-300 mb-1">Total Budget (₹)</label>
              <input
                type="number"
                value={budgetInr}
                onChange={(e) => setBudgetInr(Number(e.target.value))}
                className="w-32 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs text-stone-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-300 mb-1">People</label>
              <input
                type="number"
                min={1}
                max={10}
                value={people}
                onChange={(e) => setPeople(Number(e.target.value))}
                className="w-24 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs text-stone-900 dark:text-white"
              />
            </div>
            <button
              onClick={runBudgetOptimizer}
              className="rounded-xl btn-gradient px-4 py-2 text-xs font-semibold text-white"
            >
              Optimize in Exact Paise
            </button>
          </div>

          {budgetRes && (
            budgetRes.feasible && budgetRes.best ? (
              <div className="rounded-2xl border border-emerald-300/70 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-2">
                <div className="flex justify-between items-center">
                  <div>
                    <div className="text-sm font-bold text-stone-900 dark:text-white">{budgetRes.best.restaurant_name}</div>
                    <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">{budgetRes.best.algorithm}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-base font-bold text-emerald-800">
                      ₹{(budgetRes.best.total_paise / 100).toFixed(2)}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      ₹{(budgetRes.best.remaining_budget_paise / 100).toFixed(2)} left
                    </div>
                  </div>
                </div>
                <div className="divide-y divide-emerald-100 text-xs">
                  {budgetRes.best.items.map((i) => (
                    <div key={i.dish_id} className="py-1.5 flex justify-between">
                      <span>{i.quantity}× {i.name}</span>
                      <span className="font-mono">₹{(i.line_total_paise / 100).toFixed(0)}</span>
                    </div>
                  ))}
                </div>
                <div className="text-[11px] text-slate-600 space-y-0.5 pt-1">
                  {budgetRes.best.explanation.map((line, idx) => <div key={idx}>• {line}</div>)}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
                {budgetRes.reason}
              </div>
            )
          )}
        </div>
      )}

      {sub === "group" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-3xl glass-panel p-5 space-y-4">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-[#FFF8F0]">Create or Join Group Order</h3>
            <div className="flex flex-wrap gap-2">
              <input
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Group name"
                className="flex-1 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs text-stone-900 dark:text-white"
              />
              <input
                type="number"
                value={groupBudget}
                onChange={(e) => setGroupBudget(Number(e.target.value))}
                placeholder="Budget ₹"
                className="w-28 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs text-stone-900 dark:text-white"
              />
              <button
                onClick={handleCreateGroup}
                className="rounded-xl btn-gradient px-3.5 py-2 text-xs font-semibold text-white"
              >
                Create
              </button>
            </div>
            <div className="flex gap-2">
              <input
                value={inviteJoin}
                onChange={(e) => setInviteJoin(e.target.value)}
                placeholder="Invite code (e.g. TG-A1B2C3)"
                className="flex-1 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs font-mono text-stone-900 dark:text-white"
              />
              <button
                onClick={handleJoinGroup}
                className="rounded-xl bg-stone-900 dark:bg-white/15 px-3.5 py-2 text-xs font-semibold text-white"
              >
                Join
              </button>
            </div>

            <div className="space-y-2">
              {groups.map((g) => (
                <div key={g.id} className="rounded-xl surface-readable p-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-stone-900 dark:text-[#FFF8F0]">{g.name}</div>
                    <div className="font-mono text-[10px] text-stone-500 dark:text-stone-400">
                      {g.invite_code} · {g.member_count} member(s) · ₹{(g.total_budget_paise / 100).toFixed(0)} · {g.status}
                    </div>
                  </div>
                  <button
                    onClick={() => handleOptimizeGroup(g.id)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                  >
                    Solve Group
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl glass-panel p-5 space-y-3">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-[#FFF8F0]">Constraint Solver Split (Privacy-Safe)</h3>
            {!groupOpt ? (
              <p className="text-xs text-stone-500 dark:text-stone-400">Create a group and click <strong>Solve Group</strong> to find one open restaurant satisfying every participant&apos;s private diet/allergen rules within budget.</p>
            ) : !groupOpt.feasible ? (
              <div className="rounded-xl border border-red-200 dark:border-red-500/40 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-800 dark:text-red-200">{groupOpt.reason}</div>
            ) : (
              <div className="space-y-2 text-xs">
                <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {groupOpt.restaurant_name} · Total ₹{((groupOpt.total_paise ?? 0) / 100).toFixed(2)}
                </div>
                {groupOpt.allocations.map((a, idx) => (
                  <div key={idx} className="rounded-xl surface-readable p-2.5 flex justify-between">
                    <div>
                      <div className="font-semibold text-stone-900 dark:text-white">{a.member_label}</div>
                      <div className="text-stone-600 dark:text-stone-300">{a.dish_name}</div>
                    </div>
                    <div className="text-right font-mono">
                      <div>₹{(a.total_share_paise / 100).toFixed(2)}</div>
                      <div className="text-[10px] text-stone-400">
                        incl. ₹{((a.delivery_share_paise + a.tax_share_paise) / 100).toFixed(2)} fees
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Dish Knowledge Graph + Nutrition + Explanation Modal */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden max-h-[85vh] flex flex-col">
            <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
              <span className="text-sm font-semibold">Grounded Nutrition, Graph & Substitutes</span>
              <button onClick={() => setDetail(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 overflow-y-auto space-y-3 text-xs">
              <pre className="rounded-xl bg-slate-950 text-emerald-300 p-3 text-[11px] font-mono overflow-x-auto max-h-96 dark-scroll">
                {JSON.stringify(detail, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

