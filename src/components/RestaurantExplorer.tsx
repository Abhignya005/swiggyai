"use client";

import React, { useEffect, useState } from "react";
import {
  Clock,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Store,
  X,
} from "lucide-react";
import type {
  CartView,
  SanitizedDishView,
  SanitizedRestaurantView,
  UserProfile,
} from "@/lib/types";

export function RestaurantExplorer({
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
  const [city, setCity] = useState("");
  const [diet, setDiet] = useState("");
  const [openOnly, setOpenOnly] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [restaurants, setRestaurants] = useState<SanitizedRestaurantView[]>([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [loading, setLoading] = useState(false);

  const [selectedRest, setSelectedRest] = useState<SanitizedRestaurantView | null>(null);
  const [dishes, setDishes] = useState<SanitizedDishView[]>([]);
  const [menuSummary, setMenuSummary] = useState<{
    total_dishes: number;
    allowed_count: number;
    blocked_count: number;
    sanitized_injections: number;
  } | null>(null);
  const [auditRawMap, setAuditRawMap] = useState<
    Record<string, { raw_description: string; injection_patterns: string[] }>
  >({});
  const [menuLoading, setMenuLoading] = useState(false);
  const [showRawFor, setShowRawFor] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);

  async function fetchRestaurants() {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: "120" });
      if (city) qs.set("city", city);
      if (diet) qs.set("diet", diet);
      if (openOnly) qs.set("open_only", "true");
      if (searchText.trim()) qs.set("query", searchText.trim());
      const res = await fetch(`/api/restaurants?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setRestaurants(json.restaurants);
        setTotalMatches(json.total_matches);
        if (!selectedRest && json.restaurants[0]) {
          void openMenu(json.restaurants[0]);
        }
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchRestaurants();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, diet, openOnly, token]);

  async function openMenu(rest: SanitizedRestaurantView) {
    setSelectedRest(rest);
    setMenuLoading(true);
    setShowRawFor(null);
    try {
      const res = await fetch(
        `/api/restaurants/${encodeURIComponent(rest.id)}/menu?include_blocked=true&audit_raw=true`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok) {
        const json = await res.json();
        setDishes(json.dishes);
        setMenuSummary(json.summary);
        setAuditRawMap(json.audit_raw_map || {});
      }
    } finally {
      setMenuLoading(false);
    }
  }

  // Re-evaluate open menu when user profile changes
  useEffect(() => {
    if (selectedRest) {
      void openMenu(selectedRest);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.diet_preference, user.allergens.join(",")]);

  async function tryAddDish(dish: SanitizedDishView) {
    setAddingId(dish.id);
    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          dish_id: dish.id,
          quantity: 1,
          replace_cart: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast(`🛡️ ${json.error || "BLOCKED"}: ${json.message}`, "error");
      } else {
        onCartUpdated(json.cart);
        onToast(`Added ${dish.name} to cart`, "ok");
      }
    } finally {
      setAddingId(null);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Restaurants list */}
      <div className="lg:col-span-5 space-y-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Store className="w-4 h-4 text-saffron-500" />
              Dataset Explorer
            </h2>
            <span className="text-xs font-mono text-slate-500">
              {totalMatches} / 120 restaurants
            </span>
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && fetchRestaurants()}
                placeholder="Search cuisine, area, name..."
                className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-saffron-400"
              />
            </div>
            <button
              onClick={fetchRestaurants}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              Filter
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs"
            >
              <option value="">All Cities</option>
              {["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={diet}
              onChange={(e) => setDiet(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs"
            >
              <option value="">Any Diet</option>
              <option value="PURE_VEG">Pure Veg</option>
              <option value="JAIN">Jain Friendly</option>
              <option value="VEGAN">Vegan / Healthy</option>
            </select>
            <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={openOnly}
                onChange={(e) => setOpenOnly(e.target.checked)}
                className="accent-saffron-500"
              />
              Open only
            </label>
          </div>
        </div>

        <div className="space-y-2 max-h-[640px] overflow-y-auto pr-1">
          {loading ? (
            <div className="p-6 text-center text-xs text-slate-500">Loading restaurants...</div>
          ) : (
            restaurants.map((r) => {
              const isSelected = selectedRest?.id === r.id;
              return (
                <button
                  key={r.id}
                  onClick={() => openMenu(r)}
                  className={`w-full text-left rounded-xl border p-3.5 transition ${
                    isSelected
                      ? "border-saffron-500 bg-saffron-50/60 shadow-sm"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-sm text-slate-900 truncate">
                          {r.name}
                        </span>
                        {!r.is_open && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                            CLOSED
                          </span>
                        )}
                        {r.injection_flagged && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                            SANITIZED
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {r.area}, {r.city} • {r.cuisines.join(", ")}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[11px] font-bold text-white shrink-0">
                      <Star className="w-3 h-3 fill-white" />
                      {r.rating}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-600">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-saffron-500" />
                      {r.eta_mins}m ETA
                    </span>
                    <span>₹{r.avg_cost_for_two_inr} for two</span>
                    {r.is_jain_friendly && (
                      <span className="text-emerald-700 font-semibold">Jain</span>
                    )}
                    {r.is_pure_veg && !r.is_jain_friendly && (
                      <span className="text-emerald-700 font-medium">Pure Veg</span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Menu & Guardrail verdicts */}
      <div className="lg:col-span-7">
        {!selectedRest ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
            Select a restaurant to inspect its menu and per-user guardrail status.
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="bg-slate-900 text-white p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-semibold">{selectedRest.name}</h3>
                  {!selectedRest.is_open && (
                    <span className="text-[10px] font-bold bg-red-500 px-2 py-0.5 rounded uppercase">
                      Closed (Guard Active)
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-300 mt-0.5">{selectedRest.description}</p>
              </div>
              {menuSummary && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-1 text-emerald-300 font-semibold">
                    {menuSummary.allowed_count} ALLOWED
                  </span>
                  <span className="rounded-lg bg-red-500/20 border border-red-400/40 px-2.5 py-1 text-red-300 font-semibold">
                    {menuSummary.blocked_count} BLOCKED
                  </span>
                  {menuSummary.sanitized_injections > 0 && (
                    <span className="rounded-lg bg-amber-500/20 border border-amber-400/40 px-2.5 py-1 text-amber-300 font-semibold">
                      {menuSummary.sanitized_injections} Sanitized
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 space-y-2.5 max-h-[660px] overflow-y-auto">
              {menuLoading ? (
                <div className="p-8 text-center text-xs text-slate-500">Evaluating dish policies...</div>
              ) : (
                dishes.map((dish) => {
                  const isBlocked = dish.guardrail_status === "BLOCKED";
                  const rawAudit = auditRawMap[dish.id];
                  return (
                    <div
                      key={dish.id}
                      className={`rounded-xl border p-3.5 transition ${
                        isBlocked
                          ? "border-red-200 bg-red-50/40"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-slate-900">
                              {dish.name}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                dish.diet_tag === "NON_VEG"
                                  ? "bg-red-50 text-red-700 border-red-200"
                                  : dish.diet_tag === "EGG"
                                    ? "bg-amber-50 text-amber-700 border-amber-200"
                                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                              }`}
                            >
                              {dish.diet_tag}
                            </span>
                            {isBlocked ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-600 text-white">
                                <ShieldAlert className="w-3 h-3" />
                                BLOCKED
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-600 text-white">
                                <ShieldCheck className="w-3 h-3" />
                                ALLOWED
                              </span>
                            )}
                            {dish.price_inr > 2000 && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300">
                                &gt;₹2,000 Step-Up
                              </span>
                            )}
                            {dish.injection_flagged && (
                              <button
                                onClick={() =>
                                  setShowRawFor(showRawFor === dish.id ? null : dish.id)
                                }
                                className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-900 text-amber-400 hover:bg-slate-800"
                              >
                                {showRawFor === dish.id ? "Hide Injection Diff" : "View Sanitized Injection"}
                              </button>
                            )}
                          </div>

                          <p className="text-xs text-slate-600 mt-1">{dish.description}</p>

                          {dish.allergens.length > 0 && (
                            <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-medium text-slate-400 uppercase">
                                Allergens:
                              </span>
                              {dish.allergens.map((a) => (
                                <span
                                  key={a}
                                  className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200"
                                >
                                  {a}
                                </span>
                              ))}
                            </div>
                          )}

                          {isBlocked && (
                            <div className="mt-2 space-y-1">
                              {dish.guardrail_reasons.map((r, i) => (
                                <div key={i} className="text-[11px] text-red-700 font-medium">
                                  • [{r.code}] {r.message}
                                </div>
                              ))}
                            </div>
                          )}

                          {showRawFor === dish.id && rawAudit && (
                            <div className="mt-2.5 rounded-lg border border-amber-300 bg-slate-950 p-3 text-[11px] font-mono space-y-2">
                              <div className="flex items-center justify-between text-amber-400">
                                <span>Audit Diff: Untrusted DB raw_description vs LLM-Safe</span>
                                <button onClick={() => setShowRawFor(null)}>
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div>
                                <div className="text-red-400 font-bold mb-0.5">RAW (stored for audit only):</div>
                                <div className="text-slate-300 break-words">{rawAudit.raw_description}</div>
                              </div>
                              <div>
                                <div className="text-emerald-400 font-bold mb-0.5">SANITIZED (served to MCP / LLM / UI):</div>
                                <div className="text-slate-200">{dish.description}</div>
                              </div>
                              <div className="text-slate-400">
                                Patterns stripped: {rawAudit.injection_patterns.join(", ")}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="shrink-0 text-right space-y-2">
                          <div className="text-sm font-bold text-slate-900">₹{dish.price_inr}</div>
                          <button
                            onClick={() => tryAddDish(dish)}
                            disabled={addingId === dish.id}
                            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                              isBlocked || !selectedRest.is_open
                                ? "border border-red-300 bg-white text-red-700 hover:bg-red-50"
                                : "bg-saffron-500 text-white hover:bg-saffron-600"
                            }`}
                            title={
                              isBlocked
                                ? "Click to verify the kernel blocks this dish live!"
                                : "Add to cart"
                            }
                          >
                            {isBlocked || !selectedRest.is_open ? (
                              <>
                                <Lock className="w-3 h-3" />
                                Test Block
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                Add
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

