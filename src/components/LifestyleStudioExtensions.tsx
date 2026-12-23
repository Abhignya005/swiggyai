"use client";

import React, { useState } from "react";
import { Calculator, Calendar, ChefHat, GraduationCap, Home, PartyPopper, ScanLine } from "lucide-react";

/**
 * Clean, zero-jargon lifestyle tools mounted inside Meal Studio via progressive disclosure.
 * Covers Student Budget, Event Planning, Household Hub, Guided Cooking, Label Scanner & Budget Comparison.
 */
export function LifestyleStudioExtensions({
  token,
  onToast,
}: {
  token: string;
  onToast: (msg: string, tone: "ok" | "error") => void;
}) {
  const [panel, setPanel] = useState<"student" | "events" | "household" | "cook" | "label" | "twin">("student");

  // Student
  const [stuBudget, setStuBudget] = useState(1500);
  const [stuDays, setStuDays] = useState(10);
  const [stuPlan, setStuPlan] = useState<{ daily_allowance_inr: number; entries: Array<{ day: number; suggested_dish: string; restaurant: string; estimated_cost_inr: number }> } | null>(null);

  // Event
  const [evName, setEvName] = useState("Birthday Dinner");
  const [evGuests, setEvGuests] = useState(15);
  const [evBudget, setEvBudget] = useState(5000);
  const [evOut, setEvOut] = useState<{ invite_code: string; per_guest_budget_inr: number; menu_proposals: Array<{ restaurant_name: string; dish_name: string; total_est_inr: number }> } | null>(null);

  // Household
  const [hhName, setHhName] = useState("My Family");
  const [hhList, setHhList] = useState<Array<{ id: string; name: string; invite_code: string; monthly_budget_inr: number }>>([]);

  // Cook
  const [cookSession, setCookSession] = useState<{ session_id: string; recipe_name: string; current_step: number; steps: Array<{ step_number: number; instruction: string; timer_seconds: number | null }> } | null>(null);

  // Label Scanner
  const [lblName, setLblName] = useState("Snack Pack");
  const [lblText, setLblText] = useState("Roasted peanuts, salt, vegetable oil, wheat flour");
  const [lblOut, setLblOut] = useState<{ ingredients: string[]; allergen_statements: string[]; uncertainty_note: string } | null>(null);

  // Budget Comparison (Digital Twin)
  const [ordersWk, setOrdersWk] = useState(5);
  const [avgOrd, setAvgOrd] = useState(280);
  const [cookCost, setCookCost] = useState(90);
  const [twinOut, setTwinOut] = useState<{ projected_monthly_order_inr: number; projected_monthly_cook_inr: number; delta_inr: number } | null>(null);

  const hdr = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

  return (
    <div className="rounded-3xl glass-panel p-5 space-y-4">
      <div className="flex flex-wrap gap-2">
        {[
          { k: "student", label: "Student Budget", icon: GraduationCap },
          { k: "events", label: "Party & Events", icon: PartyPopper },
          { k: "household", label: "Family Hub", icon: Home },
          { k: "cook", label: "Cooking Mode", icon: ChefHat },
          { k: "label", label: "Label Check", icon: ScanLine },
          { k: "twin", label: "Cook vs Order", icon: Calculator },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.k}
              onClick={() => setPanel(t.k as typeof panel)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
                panel === t.k ? "btn-gradient text-white border-transparent" : "surface-readable hover:border-brand-400"
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {panel === "student" && (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="block font-semibold mb-1">Remaining Budget (₹)</label>
              <input type="number" value={stuBudget} onChange={(e) => setStuBudget(Number(e.target.value))} className="w-28 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Days Left</label>
              <input type="number" value={stuDays} onChange={(e) => setStuDays(Number(e.target.value))} className="w-24 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2" />
            </div>
            <button
              onClick={async () => {
                const r = await fetch("/api/student/plans", { method: "POST", headers: hdr, body: JSON.stringify({ total_budget_inr: stuBudget, days_remaining: stuDays }) });
                if (r.ok) { setStuPlan((await r.json()).plan); onToast("Student budget plan ready!", "ok"); }
              }}
              className="btn-gradient rounded-xl px-4 py-2 font-semibold text-white"
            >
              Plan My Days
            </button>
          </div>
          {stuPlan && (
            <div className="space-y-2">
              <div className="font-semibold text-emerald-700 dark:text-emerald-400">Daily Allowance: ₹{stuPlan.daily_allowance_inr} / day</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {stuPlan.entries.slice(0, 6).map((e) => (
                  <div key={e.day} className="rounded-xl surface-readable p-2.5">
                    <div className="text-[10px] font-semibold text-brand-600">Day {e.day}</div>
                    <div className="font-semibold">{e.suggested_dish}</div>
                    <div className="text-[11px] text-stone-500">{e.restaurant} · ₹{e.estimated_cost_inr}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {panel === "events" && (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-end gap-2">
            <input value={evName} onChange={(e) => setEvName(e.target.value)} placeholder="Event name" className="rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2" />
            <input type="number" value={evGuests} onChange={(e) => setEvGuests(Number(e.target.value))} placeholder="Guests" className="w-24 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2" />
            <input type="number" value={evBudget} onChange={(e) => setEvBudget(Number(e.target.value))} placeholder="Budget ₹" className="w-28 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2" />
            <button
              onClick={async () => {
                const r = await fetch("/api/events", { method: "POST", headers: hdr, body: JSON.stringify({ name: evName, event_date: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10), guest_count: evGuests, total_budget_inr: evBudget }) });
                if (r.ok) { setEvOut((await r.json()).event); onToast("Event menu options ready!", "ok"); }
              }}
              className="btn-gradient rounded-xl px-4 py-2 font-semibold text-white"
            >
              Plan Event
            </button>
          </div>
          {evOut && (
            <div className="space-y-2">
              <div className="font-semibold">Invite Code: <span className="text-brand-600">{evOut.invite_code}</span> · ~₹{evOut.per_guest_budget_inr}/guest</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {evOut.menu_proposals.map((p, i) => (
                  <div key={i} className="rounded-xl surface-readable p-2.5">
                    <div className="font-semibold">{p.dish_name}</div>
                    <div className="text-[11px] text-stone-500">{p.restaurant_name} · ~₹{p.total_est_inr}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {panel === "household" && (
        <div className="space-y-3 text-xs">
          <div className="flex gap-2">
            <input value={hhName} onChange={(e) => setHhName(e.target.value)} placeholder="Household name" className="flex-1 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2" />
            <button
              onClick={async () => {
                const r = await fetch("/api/households", { method: "POST", headers: hdr, body: JSON.stringify({ action: "create", name: hhName }) });
                if (r.ok) {
                  const j = await r.json();
                  setHhList((prev) => [j.household, ...prev]);
                  onToast(`Family hub created! Share code ${j.household.invite_code}`, "ok");
                }
              }}
              className="btn-gradient rounded-xl px-4 py-2 font-semibold text-white"
            >
              Create Family Hub
            </button>
          </div>
          {hhList.map((h) => (
            <div key={h.id} className="rounded-xl surface-readable p-3 flex justify-between">
              <span className="font-semibold">{h.name}</span>
              <span className="text-stone-500">Code: {h.invite_code}</span>
            </div>
          ))}
        </div>
      )}

      {panel === "cook" && (
        <div className="space-y-3 text-xs">
          {!cookSession ? (
            <button
              onClick={async () => {
                const r = await fetch("/api/cooking", { method: "POST", headers: hdr, body: JSON.stringify({ action: "start", recipe_id: "rec_paneer_capsicum_bowl" }) });
                if (r.ok) setCookSession((await r.json()).session);
              }}
              className="btn-gradient rounded-xl px-4 py-2 font-semibold text-white"
            >
              Start Guided Recipe: Paneer &amp; Capsicum Bowl
            </button>
          ) : (
            <div className="rounded-2xl surface-readable p-4 space-y-3">
              <div className="flex justify-between font-bold">
                <span>{cookSession.recipe_name}</span>
                <span>Step {cookSession.current_step + 1} / {cookSession.steps.length}</span>
              </div>
              <p className="text-sm font-medium">{cookSession.steps[cookSession.current_step]?.instruction}</p>
              <div className="flex gap-2">
                <button
                  onClick={async () => {
                    const r = await fetch("/api/cooking", { method: "POST", headers: hdr, body: JSON.stringify({ action: "advance", session_id: cookSession.session_id, direction: "PREV" }) });
                    if (r.ok) { const j = await r.json(); if (j.progress) setCookSession({ ...cookSession, current_step: j.progress.current_step }); }
                  }}
                  className="rounded-xl border border-stone-300 dark:border-white/20 px-3 py-1.5 font-semibold"
                >
                  Previous
                </button>
                <button
                  onClick={async () => {
                    const r = await fetch("/api/cooking", { method: "POST", headers: hdr, body: JSON.stringify({ action: "advance", session_id: cookSession.session_id, direction: "NEXT" }) });
                    if (r.ok) { const j = await r.json(); if (j.progress) setCookSession({ ...cookSession, current_step: j.progress.current_step }); }
                  }}
                  className="btn-gradient rounded-xl px-4 py-1.5 font-semibold text-white"
                >
                  Next Step
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {panel === "label" && (
        <div className="space-y-3 text-xs">
          <input value={lblName} onChange={(e) => setLblName(e.target.value)} placeholder="Product name" className="w-full rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2" />
          <textarea value={lblText} onChange={(e) => setLblText(e.target.value)} rows={2} placeholder="Paste ingredient label text..." className="w-full rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2" />
          <button
            onClick={async () => {
              const r = await fetch("/api/food-labels", { method: "POST", headers: hdr, body: JSON.stringify({ product_name: lblName, label_text: lblText, save: true }) });
              if (r.ok) setLblOut((await r.json()).label);
            }}
            className="btn-gradient rounded-xl px-4 py-2 font-semibold text-white"
          >
            Check Label
          </button>
          {lblOut && (
            <div className="rounded-xl surface-readable p-3 space-y-1.5">
              <div><strong>Ingredients:</strong> {lblOut.ingredients.join(", ")}</div>
              {lblOut.allergen_statements.length > 0 && (
                <div className="text-red-700 dark:text-red-300 font-semibold">{lblOut.allergen_statements.join(" · ")}</div>
              )}
              <div className="text-[11px] text-stone-500">{lblOut.uncertainty_note}</div>
            </div>
          )}
        </div>
      )}

      {panel === "twin" && (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-end gap-2">
            <div><label className="block font-semibold mb-1">Meals / week</label><input type="number" value={ordersWk} onChange={(e) => setOrdersWk(Number(e.target.value))} className="w-24 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2" /></div>
            <div><label className="block font-semibold mb-1">Avg Order (₹)</label><input type="number" value={avgOrd} onChange={(e) => setAvgOrd(Number(e.target.value))} className="w-28 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2" /></div>
            <div><label className="block font-semibold mb-1">Home Meal (₹)</label><input type="number" value={cookCost} onChange={(e) => setCookCost(Number(e.target.value))} className="w-28 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2" /></div>
            <button
              onClick={async () => {
                const r = await fetch("/api/cognitive/digital-twin", { method: "POST", headers: hdr, body: JSON.stringify({ household_size: 1, orders_per_week: ordersWk, avg_order_inr: avgOrd, home_cook_meal_inr: cookCost, monthly_budget_inr: 6000 }) });
                if (r.ok) setTwinOut((await r.json()).scenario);
              }}
              className="btn-gradient rounded-xl px-4 py-2 font-semibold text-white inline-flex items-center gap-1"
            >
              <Calendar className="w-3.5 h-3.5" /> Compare Monthly
            </button>
          </div>
          {twinOut && (
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl surface-readable p-3"><div className="text-stone-500">Ordering / mo</div><div className="text-base font-bold">₹{twinOut.projected_monthly_order_inr}</div></div>
              <div className="rounded-xl surface-readable p-3"><div className="text-stone-500">Cooking / mo</div><div className="text-base font-bold">₹{twinOut.projected_monthly_cook_inr}</div></div>
              <div className="rounded-xl surface-readable p-3"><div className="text-stone-500">Difference</div><div className="text-base font-bold text-emerald-700 dark:text-emerald-400">₹{twinOut.delta_inr}</div></div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
