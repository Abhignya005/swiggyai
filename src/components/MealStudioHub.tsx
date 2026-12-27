"use client";

import React, { useEffect, useState } from "react";
import {
  Calendar,
  ChefHat,
  FlaskConical,
  Leaf,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Unlock,
  Users,
} from "lucide-react";
import type { CartView, UserProfile } from "@/lib/types";
import type { SimulationScenario } from "@/lib/cognitive/core/types";
import type { MealPlanRecord } from "@/lib/cognitive/lifestyle/planner";
import type { PantryItem, RecipeRecommendation } from "@/lib/cognitive/pantry";
import { IntelligenceHub } from "./IntelligenceHub";
import { LifestyleStudioExtensions } from "./LifestyleStudioExtensions";
import { V6CommerceStudio } from "./V6CommerceStudio";

export function MealStudioHub({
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
  const [studioTab, setStudioTab] = useState<
    "v6_challenge" | "rag_budget_group" | "imagine" | "planner" | "pantry"
  >("v6_challenge");

  // GenieImagine state
  const [simBudget, setSimBudget] = useState(450);
  const [simPeople, setSimPeople] = useState(2);
  const [simQuery, setSimQuery] = useState("paneer");
  const [simHighProtein, setSimHighProtein] = useState(false);
  const [scenarios, setScenarios] = useState<SimulationScenario[]>([]);
  const [simBusy, setSimBusy] = useState(false);

  // GenieLife Meal Planner state
  const [planType, setPlanType] = useState<"DAILY" | "WEEKLY">("DAILY");
  const [dailyBudget, setDailyBudget] = useState(500);
  const [plans, setPlans] = useState<MealPlanRecord[]>([]);

  // GeniePantry state
  const [pantryItems, setPantryItems] = useState<PantryItem[]>([]);
  const [recipes, setRecipes] = useState<RecipeRecommendation[]>([]);
  const [shoppingList, setShoppingList] = useState<string[]>([]);
  const [newIngName, setNewIngName] = useState("paneer");

  async function loadStudioData() {
    const hdr = { Authorization: `Bearer ${token}` };
    const [sRes, mRes, pRes] = await Promise.all([
      fetch("/api/cognitive/simulate", { headers: hdr }),
      fetch("/api/meal-plans", { headers: hdr }),
      fetch("/api/pantry", { headers: hdr }),
    ]);
    if (sRes.ok) setScenarios((await sRes.json()).scenarios || []);
    if (mRes.ok) setPlans((await mRes.json()).plans || []);
    if (pRes.ok) {
      const pJson = await pRes.json();
      setPantryItems(pJson.items || []);
      setRecipes(pJson.recipes || []);
      setShoppingList(pJson.shopping_list || []);
    }
  }

  useEffect(() => {
    void loadStudioData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function runSimulation() {
    setSimBusy(true);
    try {
      const res = await fetch("/api/cognitive/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: "simulate",
          budget_inr: simBudget,
          people_count: simPeople,
          cuisine_or_query: simQuery,
          high_protein: simHighProtein,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        setScenarios((prev) => [json.scenario, ...prev]);
        onToast("Plan preview ready. Your cart has not changed.", "ok");
      }
    } finally {
      setSimBusy(false);
    }
  }

  async function applyScenario(id: string) {
    const res = await fetch("/api/cognitive/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: "apply", scenario_id: id }),
    });
    const json = await res.json();
    if (res.ok && json.applied) {
      onCartUpdated(json.cart);
      onToast("Added this plan to your cart!", "ok");
    } else {
      onToast(json.error || "Could not apply this plan.", "error");
    }
  }

  async function createMealPlan() {
    const res = await fetch("/api/meal-plans", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ plan_type: planType, daily_budget_inr: dailyBudget, people_count: 1 }),
    });
    if (res.ok) {
      const json = await res.json();
      setPlans((prev) => [json.plan, ...prev]);
      onToast(`${planType} meal plan created!`, "ok");
    }
  }

  async function toggleLock(planId: string, dayIndex: number, slot: string) {
    const res = await fetch("/api/meal-plans", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ plan_id: planId, day_index: dayIndex, slot }),
    });
    if (res.ok) {
      const updated = (await res.json()).plan as MealPlanRecord;
      setPlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    }
  }

  async function addPantryIngredient() {
    if (!newIngName.trim()) return;
    const res = await fetch("/api/pantry", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: newIngName.trim(), quantity: 1, unit: "pack" }),
    });
    if (res.ok) {
      setNewIngName("");
      onToast("Pantry updated.", "ok");
      void loadStudioData();
    }
  }

  return (
    <div className="space-y-4">
      <div className="inline-flex max-w-full items-center gap-1 overflow-x-auto no-scrollbar rounded-full glass-capsule p-1">
        {[
          { k: "v6_challenge", label: "Dinner Challenge 6.0", icon: Sparkles },
          { k: "rag_budget_group", label: "Search, Budget & Group", icon: Users },
          { k: "imagine", label: "What-If Planner", icon: FlaskConical },
          { k: "planner", label: "Meal Calendar", icon: Calendar },
          { k: "pantry", label: "My Pantry", icon: ChefHat },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.k}
              onClick={() => setStudioTab(t.k as typeof studioTab)}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                studioTab === t.k
                  ? "btn-gradient text-white"
                  : "text-stone-600 dark:text-stone-300 hover:bg-white/60 dark:hover:bg-white/10"
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${studioTab === t.k ? "text-white" : "text-[#FF5E2B]"}`} />
              {t.label}
            </button>
          );
        })}
      </div>

      {studioTab === "v6_challenge" && (
        <V6CommerceStudio
          token={token}
          onCartUpdated={onCartUpdated}
          onToast={onToast}
        />
      )}

      {studioTab === "rag_budget_group" && (
        <IntelligenceHub
          token={token}
          user={user}
          onCartUpdated={onCartUpdated}
          onToast={onToast}
        />
      )}

      {studioTab === "imagine" && (
        <div className="rounded-3xl glass-panel p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="text-sm font-semibold">What-If Meal Planner</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Try different budgets and group sizes before adding anything to your cart.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end text-xs">
            <div>
              <label className="block font-semibold mb-1">Budget ₹{simBudget}</label>
              <input
                type="range"
                min={150}
                max={3000}
                step={50}
                value={simBudget}
                onChange={(e) => setSimBudget(Number(e.target.value))}
                className="w-full accent-[#FF6B35]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">People</label>
              <input
                type="number"
                min={1}
                max={12}
                value={simPeople}
                onChange={(e) => setSimPeople(Number(e.target.value))}
                className="w-full rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Cuisine / Dish</label>
              <input
                value={simQuery}
                onChange={(e) => setSimQuery(e.target.value)}
                className="w-full rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2"
              />
            </div>
            <label className="flex items-center gap-2 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={simHighProtein}
                onChange={(e) => setSimHighProtein(e.target.checked)}
              />
              <span>High Protein</span>
            </label>
            <button
              onClick={() => void runSimulation()}
              disabled={simBusy}
              className="btn-gradient rounded-xl px-4 py-2 font-semibold text-white"
            >
              {simBusy ? "Simulating..." : "Simulate"}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {scenarios.map((s) => (
              <div key={s.id} className="rounded-2xl surface-readable p-4 space-y-2 text-xs">
                <div className="flex justify-between items-center gap-2">
                  <span className="font-semibold">{s.title}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      s.feasible
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {s.feasible ? "Fits budget" : "Over budget"}
                  </span>
                </div>
                <ul className="space-y-1 text-stone-600 dark:text-stone-300">
                  {s.trade_offs.map((t, i) => (
                    <li key={i}>• {t}</li>
                  ))}
                </ul>
                {s.feasible && (
                  <button
                    onClick={() => void applyScenario(s.id)}
                    className="inline-flex items-center gap-1 rounded-xl bg-stone-900 dark:bg-white/15 px-3 py-1.5 text-[11px] font-semibold text-white hover:opacity-90"
                  >
                    <Sparkles className="w-3 h-3 text-amber-400" /> Add Plan to Cart
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {studioTab === "planner" && (
        <div className="rounded-3xl glass-panel p-5 space-y-4">
          <div className="flex flex-wrap items-end gap-3 text-xs">
            <div>
              <label className="block font-semibold mb-1">Plan Horizon</label>
              <select
                value={planType}
                onChange={(e) => setPlanType(e.target.value as "DAILY" | "WEEKLY")}
                className="rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2"
              >
                <option value="DAILY">Daily Plan</option>
                <option value="WEEKLY">Weekly (7-Day) Plan</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Daily Budget (₹)</label>
              <input
                type="number"
                value={dailyBudget}
                onChange={(e) => setDailyBudget(Number(e.target.value))}
                className="w-28 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2"
              />
            </div>
            <button
              onClick={() => void createMealPlan()}
              className="btn-gradient rounded-xl px-4 py-2 font-semibold text-white"
            >
              Generate Meal Plan
            </button>
          </div>

          {plans.slice(0, 1).map((p) => (
            <div key={p.id} className="space-y-2">
              <div className="text-xs font-semibold">
                {p.title} • Est. Total ₹{p.total_estimated_inr}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {p.entries.slice(0, 9).map((e, idx) => (
                  <div key={idx} className="rounded-xl surface-readable p-3 text-xs flex justify-between items-start gap-2">
                    <div>
                      <div className="font-mono text-[10px] text-brand-600 dark:text-amber-400">
                        {e.day_label} • {e.slot}
                      </div>
                      <div className="font-semibold">{e.title}</div>
                      <div className="text-[11px] text-stone-500">
                        {e.restaurant_name || e.mode} · ₹{e.estimated_inr}
                      </div>
                    </div>
                    <button
                      onClick={() => void toggleLock(p.id, e.day_index, e.slot)}
                      title={e.locked ? "Unlock meal" : "Lock meal"}
                      className="text-stone-400 hover:text-brand-500"
                    >
                      {e.locked ? <Lock className="w-3.5 h-3.5 text-emerald-600" /> : <Unlock className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {studioTab === "pantry" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-3xl glass-panel p-5 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Leaf className="w-4 h-4 text-emerald-600" /> Virtual Pantry Shelves
            </h3>
            <div className="flex gap-2">
              <input
                value={newIngName}
                onChange={(e) => setNewIngName(e.target.value)}
                placeholder="Add ingredient (e.g. rice, paneer, capsicum)"
                className="flex-1 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs"
              />
              <button
                onClick={() => void addPantryIngredient()}
                className="btn-gradient rounded-xl px-3 py-2 text-xs font-semibold text-white inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
            <div className="space-y-1.5">
              {pantryItems.map((item) => (
                <div key={item.id} className="rounded-xl surface-readable px-3 py-2 text-xs flex justify-between items-center">
                  <span>
                    <strong>{item.name}</strong> ({item.quantity} {item.unit})
                  </span>
                  <button
                    onClick={async () => {
                      await fetch(`/api/pantry?id=${encodeURIComponent(item.id)}`, {
                        method: "DELETE",
                        headers: { Authorization: `Bearer ${token}` },
                      });
                      void loadStudioData();
                    }}
                    className="text-stone-400 hover:text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            {shoppingList.length > 0 && (
              <div className="text-[11px] text-stone-600 dark:text-stone-300">
                <strong>Missing Shopping List:</strong> {shoppingList.join(", ")}
              </div>
            )}
          </div>

          <div className="rounded-3xl glass-panel p-5 space-y-3">
            <h3 className="text-sm font-semibold">Recipe Ideas</h3>
            <div className="space-y-2.5">
              {recipes.map((r) => (
                <div key={r.id} className="rounded-xl surface-readable p-3 text-xs space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>{r.name}</span>
                    <span className="text-emerald-700 dark:text-emerald-400">
                      {Math.round(r.match_ratio * 100)}% match
                    </span>
                  </div>
                  <div className="text-[11px] text-stone-500">
                    {r.cuisine} • {r.prep_mins} mins
                  </div>
                  {r.missing_ingredients.length > 0 && (
                    <div className="text-[11px] text-amber-700 dark:text-amber-300">
                      Missing: {r.missing_ingredients.join(", ")}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <LifestyleStudioExtensions token={token} onToast={onToast} />
    </div>
  );
}

