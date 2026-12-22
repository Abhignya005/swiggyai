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
import { getDishImage, getRestaurantImage } from "@/lib/ui/food-images";
import type {
  CartView,
  SanitizedDishView,
  SanitizedRestaurantView,
  UserProfile,
} from "@/lib/types";
import { AllergenWarning, EmptyState, GradientButton, SkeletonCard } from "./ui/Glass";

export function RestaurantExplorer({
  token,
  user,
  initialCity = "",
  initialDiet = "",
  initialQuery = "",
  onCartUpdated,
  onToast,
}: {
  token: string;
  user: UserProfile;
  initialCity?: string;
  initialDiet?: string;
  initialQuery?: string;
  onCartUpdated: (cart: CartView) => void;
  onToast: (msg: string, tone: "ok" | "error") => void;
}) {
  const [city, setCity] = useState(initialCity);
  const [diet, setDiet] = useState(initialDiet);
  const [openOnly, setOpenOnly] = useState(false);
  const [searchText, setSearchText] = useState(initialQuery);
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

  useEffect(() => {
    setCity(initialCity);
    setDiet(initialDiet);
    setSearchText(initialQuery);
  }, [initialCity, initialDiet, initialQuery]);

  async function fetchRestaurants(override?: { q?: string; d?: string; c?: string }) {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: "120" });
      const effCity = override?.c ?? city;
      const effDiet = override?.d ?? diet;
      const effQ = override?.q ?? searchText;
      if (effCity) qs.set("city", effCity);
      if (effDiet) qs.set("diet", effDiet);
      if (openOnly) qs.set("open_only", "true");
      if (effQ.trim()) qs.set("query", effQ.trim());
      const res = await fetch(`/api/restaurants?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setRestaurants(json.restaurants);
        setTotalMatches(json.total_matches);
        if (json.restaurants[0]) {
          void openMenu(json.restaurants[0]);
        } else {
          setSelectedRest(null);
          setDishes([]);
        }
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchRestaurants();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, diet, openOnly, token, initialQuery, initialDiet]);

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

  useEffect(() => {
    if (selectedRest) void openMenu(selectedRest);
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
        body: JSON.stringify({ dish_id: dish.id, quantity: 1, replace_cart: true }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast(`${json.error || "BLOCKED"}: ${json.message}`, "error");
      } else {
        onCartUpdated(json.cart);
        onToast(`Added ${dish.name} to cart`, "ok");
      }
    } finally {
      setAddingId(null);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-fade-up">
      {/* Left: Image-First Glass Restaurant Grid */}
      <div className="lg:col-span-5 space-y-3.5">
        <div className="glass-premium p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-stone-900 dark:text-[#FFF8F0] flex items-center gap-2">
              <Store className="w-4 h-4 text-[#FF6B35]" />
              Discover Restaurants
            </h2>
            <span className="text-[11px] font-mono text-stone-500 dark:text-[#C4B5A8]">
              {totalMatches} / 120
            </span>
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && fetchRestaurants()}
                placeholder="Search cuisine, area, name..."
                className="w-full rounded-xl bg-white/75 dark:bg-[#211916]/80 border border-white/80 dark:border-white/10 pl-8 pr-3 py-2 text-xs text-stone-900 dark:text-[#FFF8F0] focus:outline-none focus:ring-2 focus:ring-[#FF6B35]/50"
              />
            </div>
            <GradientButton onClick={() => fetchRestaurants()} className="px-3.5 py-2 text-xs rounded-xl">
              Filter
            </GradientButton>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="rounded-xl bg-white/75 dark:bg-[#211916]/80 border border-white/80 dark:border-white/10 px-2 py-1.5 text-xs text-stone-800 dark:text-[#FFF8F0]"
            >
              <option value="">All Cities</option>
              {["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={diet}
              onChange={(e) => setDiet(e.target.value)}
              className="rounded-xl bg-white/75 dark:bg-[#211916]/80 border border-white/80 dark:border-white/10 px-2 py-1.5 text-xs text-stone-800 dark:text-[#FFF8F0]"
            >
              <option value="">Any Diet</option>
              <option value="PURE_VEG">Pure Veg</option>
              <option value="JAIN">Jain</option>
              <option value="VEGAN">Vegan</option>
            </select>
            <label className="flex items-center justify-center gap-1.5 rounded-xl bg-white/75 dark:bg-[#211916]/80 border border-white/80 dark:border-white/10 px-2 py-1.5 text-xs cursor-pointer text-stone-800 dark:text-[#FFF8F0]">
              <input
                type="checkbox"
                checked={openOnly}
                onChange={(e) => setOpenOnly(e.target.checked)}
                className="accent-[#FF6B35]"
              />
              Open
            </label>
          </div>
        </div>

        <div className="space-y-3 max-h-[680px] overflow-y-auto pr-1">
          {loading ? (
            <div className="space-y-3">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : restaurants.length === 0 ? (
            <EmptyState
              icon={<Store className="w-5 h-5" />}
              title="No matching restaurants"
              description="Try clearing a filter or switching city to see more kitchens."
              action={
                <button
                  onClick={() => {
                    setCity("");
                    setDiet("");
                    setOpenOnly(false);
                    setSearchText("");
                    void fetchRestaurants({ q: "", d: "", c: "" });
                  }}
                  className="text-xs font-semibold text-[#FF6B35] hover:underline"
                >
                  Clear filters
                </button>
              }
            />
          ) : (
            restaurants.map((r) => {
              const isSelected = selectedRest?.id === r.id;
              return (
                <button
                  key={r.id}
                  onClick={() => openMenu(r)}
                  className={`group w-full text-left overflow-hidden rounded-[22px] transition-all duration-200 ${
                    isSelected
                      ? "glass-premium ring-2 ring-[#FF6B35]"
                      : "glass-panel hover:-translate-y-0.5 hover:shadow-glass-lg"
                  }`}
                >
                  <div className="flex gap-3 p-2.5">
                    <div className="relative w-24 h-24 rounded-2xl overflow-hidden shrink-0">
                      <img
                        src={getRestaurantImage(r.cuisines, r.is_jain_friendly)}
                        alt={`${r.name} representative cuisine photo`}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                      />
                      {!r.is_open && (
                        <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                          <span className="text-[9px] font-bold uppercase tracking-wider bg-red-600 text-white px-2 py-0.5 rounded-full">
                            Closed
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 py-0.5 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-display font-bold text-sm text-stone-900 dark:text-[#FFF8F0] truncate">
                            {r.name}
                          </span>
                          <span className="inline-flex items-center gap-0.5 rounded-lg bg-[#15803D] px-1.5 py-0.5 text-[10px] font-bold text-white shrink-0">
                            <Star className="w-2.5 h-2.5 fill-white" />
                            {r.rating}
                          </span>
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-[#C4B5A8] mt-0.5 truncate">
                          {r.area}, {r.city} · {r.cuisines.join(", ")}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap text-[11px] text-stone-600 dark:text-[#C4B5A8]">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Clock className="w-3 h-3 text-[#FF6B35]" />
                          {r.eta_mins}m
                        </span>
                        <span>₹{r.avg_cost_for_two_inr} for two</span>
                        {r.is_jain_friendly && (
                          <span className="text-[10px] font-semibold text-[#15803D] dark:text-emerald-400">
                            Jain
                          </span>
                        )}
                        {r.injection_flagged && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300">
                            SANITIZED
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Cinematic Restaurant Detail & Dish Menu */}
      <div className="lg:col-span-7">
        {!selectedRest ? (
          <EmptyState
            icon={<Store className="w-5 h-5" />}
            title="Select a restaurant"
            description="Browse its cover, verified dishes, allergen warnings, and sanitized merchant descriptions."
          />
        ) : (
          <div className="glass-premium overflow-hidden">
            {/* Cinematic cover banner */}
            <div className="relative h-48 sm:h-52 w-full overflow-hidden">
              <img
                src={getRestaurantImage(selectedRest.cuisines, selectedRest.is_jain_friendly)}
                alt={selectedRest.name}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#181412]/90 via-[#181412]/45 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5 text-white flex flex-wrap items-end justify-between gap-3">
                <div className="max-w-lg">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-display text-xl font-extrabold">{selectedRest.name}</h3>
                    {!selectedRest.is_open && (
                      <span className="text-[10px] font-bold bg-red-600 px-2 py-0.5 rounded-full uppercase">
                        Closed · Guard Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone-200 mt-1 line-clamp-2">
                    {selectedRest.description}
                  </p>
                </div>
                {menuSummary && (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                    <span className="rounded-full bg-emerald-600/90 backdrop-blur px-2.5 py-1 text-white">
                      {menuSummary.allowed_count} ALLOWED
                    </span>
                    <span className="rounded-full bg-red-600/90 backdrop-blur px-2.5 py-1 text-white">
                      {menuSummary.blocked_count} BLOCKED
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Dish cards */}
            <div className="p-4 space-y-3 max-h-[600px] overflow-y-auto">
              {menuLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <SkeletonCard />
                  <SkeletonCard />
                </div>
              ) : (
                dishes.map((dish) => {
                  const isBlocked = dish.guardrail_status === "BLOCKED";
                  const rawAudit = auditRawMap[dish.id];
                  return (
                    <div
                      key={dish.id}
                      className={`rounded-2xl p-3.5 transition-all ${
                        isBlocked
                          ? "surface-readable border-red-300/80 dark:border-red-500/40"
                          : "surface-readable hover:shadow-glass"
                      }`}
                    >
                      <div className="flex gap-3.5 items-start">
                        <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden shrink-0">
                          <img
                            src={getDishImage(dish.name, dish.category)}
                            alt={`${dish.name} representative photo`}
                            loading="lazy"
                            className={`w-full h-full object-cover ${isBlocked ? "opacity-60 grayscale-[35%]" : ""}`}
                          />
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-display font-bold text-sm text-stone-900 dark:text-[#FFF8F0]">
                                {dish.name}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${
                                  dish.diet_tag === "NON_VEG"
                                    ? "bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/40"
                                    : dish.diet_tag === "EGG"
                                      ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200"
                                      : "bg-emerald-50 dark:bg-emerald-950/60 text-[#15803D] dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/40"
                                }`}
                              >
                                {dish.diet_tag}
                              </span>
                              {isBlocked ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-red-700 text-white">
                                  <ShieldAlert className="w-3 h-3" />
                                  BLOCKED
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#15803D] text-white">
                                  <ShieldCheck className="w-3 h-3" />
                                  ALLOWED
                                </span>
                              )}
                              {dish.injection_flagged && (
                                <button
                                  onClick={() =>
                                    setShowRawFor(showRawFor === dish.id ? null : dish.id)
                                  }
                                  className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-stone-900 text-[#FFB347]"
                                >
                                  {showRawFor === dish.id ? "Hide Diff" : "Sanitized Injection"}
                                </button>
                              )}
                            </div>

                            <div className="text-sm font-extrabold text-stone-900 dark:text-[#FFF8F0] shrink-0">
                              ₹{dish.price_inr}
                            </div>
                          </div>

                          <p className="text-xs text-stone-600 dark:text-[#C4B5A8] line-clamp-2">
                            {dish.description}
                          </p>

                          {dish.allergens.length > 0 && (
                            <div className="flex items-center gap-1 flex-wrap">
                              {dish.allergens.map((a) => (
                                <span
                                  key={a}
                                  className="text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded bg-stone-100 dark:bg-[#382A24] text-stone-600 dark:text-[#C4B5A8]"
                                >
                                  {a}
                                </span>
                              ))}
                            </div>
                          )}

                          {isBlocked && (
                            <div className="space-y-1 pt-0.5">
                              {dish.guardrail_reasons.map((r, i) => (
                                <AllergenWarning key={i} code={r.code} message={r.message} />
                              ))}
                            </div>
                          )}

                          {showRawFor === dish.id && rawAudit && (
                            <div className="mt-2 rounded-xl bg-[#181412] border border-amber-500/40 p-3 text-[11px] font-mono space-y-1.5">
                              <div className="flex items-center justify-between text-[#FFB347]">
                                <span>Audit Diff: raw vs sanitized</span>
                                <button onClick={() => setShowRawFor(null)}><X className="w-3.5 h-3.5" /></button>
                              </div>
                              <div className="text-red-300 break-words">RAW: {rawAudit.raw_description}</div>
                              <div className="text-emerald-300">SAFE: {dish.description}</div>
                            </div>
                          )}

                          <div className="pt-1 flex justify-end">
                            {isBlocked || !selectedRest.is_open ? (
                              <button
                                onClick={() => tryAddDish(dish)}
                                disabled={addingId === dish.id}
                                className="inline-flex items-center gap-1 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/50 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 transition"
                              >
                                <Lock className="w-3 h-3" />
                                Test Block
                              </button>
                            ) : (
                              <GradientButton
                                onClick={() => tryAddDish(dish)}
                                disabled={addingId === dish.id}
                                className="px-3.5 py-1.5 text-xs rounded-xl"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Add
                              </GradientButton>
                            )}
                          </div>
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
