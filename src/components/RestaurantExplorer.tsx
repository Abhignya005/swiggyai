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
  } | null>(null);
  const [menuLoading, setMenuLoading] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [menuSearch, setMenuSearch] = useState("");
  const [menuFilter, setMenuFilter] = useState<"ALL" | "SAFE" | "VEG" | "JAIN" | "BLOCKED">("ALL");

  function fmt(s: string): string {
    return s
      .toLowerCase()
      .split("_")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }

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
    setMenuSearch("");
    setMenuFilter("ALL");
    setMenuLoading(true);
    try {
      const res = await fetch(
        `/api/restaurants/${encodeURIComponent(rest.id)}/menu?include_blocked=true`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok) {
        const json = await res.json();
        setDishes(json.dishes);
        setMenuSummary(json.summary);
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
        onToast(json.message || "This item isn't available for your diet settings.", "error");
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
            <span className="text-[11px] text-stone-500 dark:text-[#C4B5A8]">
              {totalMatches} places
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
                className="w-full rounded-full glass-capsule pl-8 pr-3 py-2 text-xs text-stone-900 dark:text-[#FAF6F1] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#FF5E2B]/50"
              />
            </div>
            <GradientButton onClick={() => fetchRestaurants()} className="px-4 py-2 text-xs rounded-full">
              Filter
            </GradientButton>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="rounded-full glass-pill px-3 py-1.5 text-xs text-stone-800 dark:text-[#FAF6F1] focus:outline-none"
            >
              <option value="" className="bg-white dark:bg-[#141114]">All Cities</option>
              {["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"].map((c) => (
                <option key={c} value={c} className="bg-white dark:bg-[#141114]">{c}</option>
              ))}
            </select>
            <select
              value={diet}
              onChange={(e) => setDiet(e.target.value)}
              className="rounded-full glass-pill px-3 py-1.5 text-xs text-stone-800 dark:text-[#FAF6F1] focus:outline-none"
            >
              <option value="" className="bg-white dark:bg-[#141114]">Any Diet</option>
              <option value="PURE_VEG" className="bg-white dark:bg-[#141114]">Pure Veg</option>
              <option value="JAIN" className="bg-white dark:bg-[#141114]">Jain</option>
              <option value="VEGAN" className="bg-white dark:bg-[#141114]">Vegan</option>
            </select>
            <label className="flex items-center justify-center gap-1.5 rounded-full glass-pill px-2.5 py-1.5 text-xs cursor-pointer text-stone-800 dark:text-[#FAF6F1]">
              <input
                type="checkbox"
                checked={openOnly}
                onChange={(e) => setOpenOnly(e.target.checked)}
                className="accent-[#FF5E2B]"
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
                      </div>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Restaurant Detail & Dish Menu */}
      <div className="lg:col-span-7">
        {!selectedRest ? (
          <EmptyState
            icon={<Store className="w-5 h-5" />}
            title="Select a restaurant"
            description="Browse its menu, dishes, prices, and allergy info."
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
                        Closed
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
                      {menuSummary.allowed_count} suitable
                    </span>
                    {menuSummary.blocked_count > 0 && (
                      <span className="rounded-full bg-black/50 backdrop-blur px-2.5 py-1 text-stone-100">
                        {menuSummary.blocked_count} not for your diet
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Sticky Swiggy/Zomato Style In-Menu Search & Filter Strip */}
            <div className="px-4 py-3 border-b border-stone-200/60 dark:border-white/10 flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder={`Search dishes in ${selectedRest.name}...`}
                  className="w-full rounded-full glass-capsule pl-8 pr-3 py-1.5 text-xs text-stone-900 dark:text-[#FAF6F1] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#FF5E2B]/40"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: "ALL", label: "All" },
                    { id: "SAFE", label: "Safe for you" },
                    { id: "VEG", label: "Veg" },
                    { id: "JAIN", label: "Jain" },
                    { id: "BLOCKED", label: "Avoided" },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setMenuFilter(chip.id)}
                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                      menuFilter === chip.id
                        ? "btn-gradient text-white"
                        : "glass-pill text-stone-600 dark:text-stone-300 hover:border-[#FF5E2B]/50"
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Dish cards */}
            <div className="p-4 space-y-3 max-h-[580px] overflow-y-auto">
              {menuLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <SkeletonCard />
                  <SkeletonCard />
                </div>
              ) : (() => {
                const q = menuSearch.trim().toLowerCase();
                const visibleDishes = dishes.filter((d) => {
                  if (q && !`${d.name} ${d.description} ${d.category}`.toLowerCase().includes(q)) {
                    return false;
                  }
                  if (menuFilter === "SAFE") return d.guardrail_status === "ALLOWED";
                  if (menuFilter === "BLOCKED") return d.guardrail_status === "BLOCKED";
                  if (menuFilter === "JAIN") return d.is_jain_compatible;
                  if (menuFilter === "VEG") return d.diet_tag === "VEG" || d.diet_tag === "JAIN" || d.diet_tag === "VEGAN";
                  return true;
                });
                if (visibleDishes.length === 0) {
                  return (
                    <div className="text-center py-8 text-xs text-stone-500 dark:text-[#A8A09A]">
                      No dishes match your filter.{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setMenuSearch("");
                          setMenuFilter("ALL");
                        }}
                        className="text-[#FF5E2B] font-semibold hover:underline"
                      >
                        Reset
                      </button>
                    </div>
                  );
                }
                return visibleDishes.map((dish) => {
                  const isBlocked = dish.guardrail_status === "BLOCKED";
                  const isVegLike = dish.diet_tag === "VEG" || dish.diet_tag === "JAIN" || dish.diet_tag === "VEGAN";
                  const dotColor = dish.diet_tag === "NON_VEG" ? "border-red-600 text-red-600" : dish.diet_tag === "EGG" ? "border-amber-600 text-amber-600" : "border-emerald-600 text-emerald-600";
                  const dotFill = dish.diet_tag === "NON_VEG" ? "bg-red-600" : dish.diet_tag === "EGG" ? "bg-amber-500" : "bg-emerald-600";
                  return (
                    <div
                      key={dish.id}
                      className={`rounded-2xl p-3.5 transition-all ${
                        isBlocked
                          ? "surface-readable border-red-400/50 dark:border-red-500/40"
                          : "surface-readable glass-card-hover"
                      }`}
                    >
                      <div className="flex gap-3.5 items-start">
                        <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden shrink-0">
                          <img
                            src={getDishImage(dish.name, dish.category)}
                            alt={dish.name}
                            loading="lazy"
                            className={`w-full h-full object-cover ${isBlocked ? "opacity-55 grayscale-[40%]" : ""}`}
                          />
                          {dish.is_bestseller && !isBlocked && (
                            <span className="absolute top-1.5 left-1.5 rounded-md bg-amber-500 text-stone-950 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide shadow">
                              ★ Best
                            </span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {/* Authentic Indian Veg / Non-Veg / Egg Square Marker */}
                              <span
                                title={fmt(dish.diet_tag)}
                                className={`inline-flex items-center justify-center w-3.5 h-3.5 rounded-[3px] border-[1.5px] shrink-0 ${dotColor}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${dotFill}`} />
                              </span>
                              <span className="font-display font-bold text-sm text-stone-900 dark:text-[#FAF6F1]">
                                {dish.name}
                              </span>
                              {isVegLike && dish.is_jain_compatible && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                  Jain
                                </span>
                              )}
                              {dish.spice_level && (
                                <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-orange-500/10 text-orange-700 dark:text-amber-300">
                                  {fmt(dish.spice_level)}
                                </span>
                              )}
                              {isBlocked ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white">
                                  <ShieldAlert className="w-3 h-3" />
                                  Avoid
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600/90 text-white">
                                  <ShieldCheck className="w-3 h-3" />
                                  Safe
                                </span>
                              )}
                            </div>

                            <div className="text-sm font-extrabold text-stone-900 dark:text-[#FAF6F1] shrink-0">
                              ₹{dish.price_inr}
                            </div>
                          </div>

                          <p className="text-xs text-stone-600 dark:text-[#A8A09A] line-clamp-2">
                            {dish.description}
                          </p>

                          {dish.allergens.length > 0 && (
                            <div className="flex items-center gap-1 flex-wrap">
                              {dish.allergens.map((a) => (
                                <span
                                  key={a}
                                  className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-stone-100 dark:bg-white/[0.08] text-stone-600 dark:text-stone-300"
                                >
                                  {fmt(a)}
                                </span>
                              ))}
                            </div>
                          )}

                          {isBlocked && (
                            <div className="space-y-1 pt-0.5">
                              {dish.guardrail_reasons.map((r, i) => (
                                <AllergenWarning key={i} message={r.message} />
                              ))}
                            </div>
                          )}

                          <div className="pt-1 flex justify-end">
                            {isBlocked || !selectedRest.is_open ? (
                              <button
                                disabled
                                className="inline-flex items-center gap-1 rounded-full border border-stone-200 dark:border-white/15 bg-stone-100 dark:bg-white/5 px-3 py-1.5 text-xs font-semibold text-stone-400 cursor-not-allowed"
                              >
                                <Lock className="w-3 h-3" />
                                {!selectedRest.is_open ? "Closed" : "Unavailable"}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => tryAddDish(dish)}
                                disabled={addingId === dish.id}
                                className="btn-gradient inline-flex items-center gap-1 px-4 py-1.5 text-xs font-bold rounded-full"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                {addingId === dish.id ? "Adding..." : "Add"}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
