"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Clock,
  Flame,
  Gift,
  Leaf,
  MapPin,
  Mic,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  Zap,
} from "lucide-react";
import {
  FOOD_CATEGORIES,
  getRestaurantImage,
  type FoodCategoryMeta,
} from "@/lib/ui/food-images";
import type { SanitizedRestaurantView } from "@/lib/types";

type QuickFilter = "ALL" | "FAST" | "PURE_VEG" | "JAIN" | "TOP_RATED" | "BUDGET";

const QUICK_FILTERS: Array<{
  id: QuickFilter;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "ALL", label: "For You", icon: Sparkles },
  { id: "FAST", label: "Fast Delivery", icon: Zap },
  { id: "PURE_VEG", label: "Pure Veg", icon: Leaf },
  { id: "JAIN", label: "Jain", icon: ShieldCheck },
  { id: "TOP_RATED", label: "Rated 4.2+", icon: Star },
  { id: "BUDGET", label: "Under ₹400", icon: Flame },
];

export function HomeHero({
  token,
  city,
  searchValue,
  onSearchChange,
  onAskGenie,
  onExplore,
  onOpenStudio,
  onOpenLocation,
  onOpenDemo,
  onOpenGames,
  onVoiceClick,
  listening,
  onSelectCategory,
  activeDietLabel,
  weatherLabel,
  restaurantCount,
}: {
  token: string;
  city: string;
  searchValue: string;
  onSearchChange: (val: string) => void;
  onAskGenie: (query?: string) => void;
  onExplore: (preset?: { query?: string; diet?: string }) => void;
  onOpenStudio: () => void;
  onOpenLocation: () => void;
  onOpenDemo: (tab?: "demos" | "security" | "evidence") => void;
  onOpenGames?: () => void;
  onVoiceClick: () => void;
  listening: boolean;
  onSelectCategory: (cat: FoodCategoryMeta) => void;
  activeDietLabel: string;
  weatherLabel: string;
  restaurantCount: number;
  dishCount: number;
}) {
  const [filter, setFilter] = useState<QuickFilter>("ALL");
  const [restaurants, setRestaurants] = useState<SanitizedRestaurantView[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAllCities, setShowAllCities] = useState(false);

  useEffect(() => {
    setShowAllCities(false);
  }, [city]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setLoading(true);

    const qs = new URLSearchParams();
    qs.set("open_only", "true");
    qs.set("limit", "24");
    if (!showAllCities && city) qs.set("city", city);
    if (filter === "PURE_VEG") qs.set("diet", "PURE_VEG");
    if (filter === "JAIN") qs.set("diet", "JAIN");
    if (filter === "TOP_RATED") qs.set("min_rating", "4.2");
    if (filter === "BUDGET") qs.set("max_avg_cost_inr", "400");
    if (filter === "FAST") qs.set("max_eta_mins", "35");

    fetch(`/api/restaurants?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : { restaurants: [] }))
      .then((data) => {
        if (!active) return;
        const list = (data.restaurants || []) as SanitizedRestaurantView[];
        if (filter === "FAST") {
          list.sort((a, b) => a.eta_mins - b.eta_mins);
        }
        setRestaurants(list);
      })
      .catch(() => {
        if (active) setRestaurants([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, city, filter, showAllCities]);

  const topPicks = restaurants.slice(0, 6);

  return (
    <div className="space-y-6 pb-20 animate-fade-up max-w-5xl mx-auto">
      {/* App-Style Sticky Search & Ask Genie Bar */}
      <section className="space-y-3 pt-1">
        {/* Mobile Location Greeting (shown compactly below top bar on small screens) */}
        <div className="flex items-center justify-between gap-2 sm:hidden px-0.5">
          <button
            type="button"
            onClick={onOpenLocation}
            className="inline-flex items-center gap-1.5 text-left"
          >
            <MapPin className="w-4 h-4 text-[#FF5E2B]" />
            <div>
              <div className="text-xs font-extrabold text-stone-900 dark:text-[#FAF6F1] leading-none">
                {city || "Bengaluru"} ▾
              </div>
              <div className="text-[10px] text-stone-500 dark:text-[#A8A09A] mt-0.5">
                {activeDietLabel} · {weatherLabel}
              </div>
            </div>
          </button>
          <span className="text-[10px] font-semibold rounded-full glass-pill px-2.5 py-1 text-emerald-600 dark:text-emerald-400">
            ● {restaurantCount} live
          </span>
        </div>

        {/* Concise Hero Positioning & Experience Genie CTA */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-2 pb-1">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-900 dark:text-[#FAF6F1]">
              Your cravings. Your budget.{" "}
              <span className="text-brand-gradient">Your Genie.</span>
            </h1>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-[#A8A09A] max-w-2xl">
              Discover, compare and order meals through intelligent conversation — with your preferences and safety rules built in.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenDemo("demos")}
              className="btn-gradient inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Experience Genie
            </button>
            {onOpenGames && (
              <button
                type="button"
                onClick={onOpenGames}
                className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold text-[#C2410C] dark:text-[#FFB347] hover:border-[#FF5E2B]/50 transition"
              >
                <Gift className="w-3.5 h-3.5" />
                Play &amp; Save
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenDemo("security")}
              className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-[#FF5E2B]/50 transition"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              Security Lab
            </button>
          </div>
        </div>

        {/* Swiggy / Zomato Inspired Unified Search & Ask Genie Pill */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onAskGenie(searchValue.trim() || undefined);
          }}
          className="spotlight-bar rounded-2xl sm:rounded-full px-3.5 py-2 flex items-center gap-2"
        >
          <Search className="w-4 h-4 text-[#FF5E2B] shrink-0" />
          <input
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search biryani, dosa, or ask Genie..."
            aria-label="Search dishes, restaurants or ask Genie"
            className="flex-1 bg-transparent text-sm text-stone-900 dark:text-[#FAF6F1] placeholder:text-stone-400 dark:placeholder:text-[#A8A09A] focus:outline-none min-w-0 py-1"
          />
          <button
            type="button"
            onClick={onVoiceClick}
            aria-label="Voice search"
            className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 transition active:scale-95 ${
              listening
                ? "bg-red-600 text-white animate-pulse"
                : "text-[#FF5E2B] hover:bg-[#FF5E2B]/10"
            }`}
          >
            <Mic className="w-4 h-4" />
          </button>
          <button
            type="submit"
            className="btn-gradient inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Ask Genie
          </button>
        </form>

        {/* Horizontal Quick-Mode Filter Chips (Swiggy/Zomato Style) */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar snap-x py-0.5">
          {QUICK_FILTERS.map((f) => {
            const Icon = f.icon;
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`snap-start shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition active:scale-95 ${
                  active
                    ? "btn-gradient text-white"
                    : "glass-pill text-stone-700 dark:text-[#FAF6F1] hover:border-[#FF5E2B]/50"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {f.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenStudio}
            className="snap-start shrink-0 inline-flex items-center gap-1.5 rounded-full glass-pill px-3.5 py-1.5 text-xs font-semibold text-stone-700 dark:text-[#FAF6F1] hover:border-[#FF5E2B]/50 transition active:scale-95"
          >
            <Users className="w-3.5 h-3.5 text-[#FF5E2B]" />
            Group Meal
          </button>
        </div>
      </section>

      {/* Vibrant Mobile Promo Banner Carousel */}
      <section className="flex gap-3 overflow-x-auto no-scrollbar snap-x pb-1">
        <button
          type="button"
          onClick={() => onAskGenie("Spicy veg biryani under ₹300")}
          className="snap-start shrink-0 w-[85%] sm:w-[340px] relative overflow-hidden rounded-3xl p-5 text-left text-white active:scale-[0.98] transition shadow-xl bg-gradient-to-br from-[#FF5E2B] via-[#E54D20] to-[#B91C1C]"
        >
          <img
            src="/images/hero-biryani.jpg"
            alt=""
            className="absolute right-0 bottom-0 w-36 h-36 object-cover rounded-tl-3xl opacity-90 shadow-2xl"
          />
          <div className="relative z-10 max-w-[62%] space-y-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 backdrop-blur px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
              <Sparkles className="w-3 h-3" /> Genie Pick
            </span>
            <h2 className="font-display text-lg font-extrabold leading-tight">
              Craving something right now?
            </h2>
            <p className="text-[11px] text-white/85">
              Safe dishes matched to your budget in seconds.
            </p>
            <span className="inline-flex items-center gap-1 pt-1 text-[11px] font-bold underline underline-offset-4">
              Order now <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onExplore({ diet: "JAIN" })}
          className="snap-start shrink-0 w-[85%] sm:w-[340px] relative overflow-hidden rounded-3xl p-5 text-left text-white active:scale-[0.98] transition shadow-xl bg-gradient-to-br from-[#0F766E] via-[#115E59] to-[#064E3B]"
        >
          <img
            src="/images/cat-jain.jpg"
            alt=""
            className="absolute right-0 bottom-0 w-36 h-36 object-cover rounded-tl-3xl opacity-90 shadow-2xl"
          />
          <div className="relative z-10 max-w-[62%] space-y-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 backdrop-blur px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
              <ShieldCheck className="w-3 h-3" /> Diet Safe
            </span>
            <h2 className="font-display text-lg font-extrabold leading-tight">
              Allergy &amp; Jain protected
            </h2>
            <p className="text-[11px] text-white/85">
              Every dish screened before reaching your cart.
            </p>
            <span className="inline-flex items-center gap-1 pt-1 text-[11px] font-bold underline underline-offset-4">
              Explore safe menu <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenStudio}
          className="snap-start shrink-0 w-[85%] sm:w-[340px] relative overflow-hidden rounded-3xl p-5 text-left text-white active:scale-[0.98] transition shadow-xl bg-gradient-to-br from-[#4C1D95] via-[#3B0764] to-[#1E1B4B]"
        >
          <img
            src="/images/cat-platter.jpg"
            alt=""
            className="absolute right-0 bottom-0 w-36 h-36 object-cover rounded-tl-3xl opacity-90 shadow-2xl"
          />
          <div className="relative z-10 max-w-[62%] space-y-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 backdrop-blur px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
              <Users className="w-3 h-3" /> Group Order
            </span>
            <h2 className="font-display text-lg font-extrabold leading-tight">
              Ordering with friends?
            </h2>
            <p className="text-[11px] text-white/85">
              Split budgets &amp; match everyone&apos;s diet.
            </p>
            <span className="inline-flex items-center gap-1 pt-1 text-[11px] font-bold underline underline-offset-4">
              Open Studio <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </button>
      </section>

      {/* "What's on your mind?" — Swiggy Signature Category Strip */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base sm:text-lg font-extrabold tracking-tight text-stone-900 dark:text-[#FAF6F1]">
            What&apos;s on your mind?
          </h2>
          <button
            type="button"
            onClick={() => onExplore()}
            className="text-xs font-bold text-[#FF5E2B] dark:text-[#FFB84D]"
          >
            See all
          </button>
        </div>
        <div className="flex gap-3 overflow-x-auto no-scrollbar snap-x pb-1">
          {FOOD_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat)}
              className="snap-start shrink-0 flex flex-col items-center gap-1.5 w-[78px] sm:w-[88px] group active:scale-95 transition"
            >
              <div className="w-[74px] h-[74px] sm:w-[84px] sm:h-[84px] rounded-2xl overflow-hidden glass-panel p-1 group-hover:border-[#FF5E2B]/60 transition">
                <img
                  src={cat.image}
                  alt={cat.alt}
                  loading="lazy"
                  className="w-full h-full object-cover rounded-xl group-hover:scale-110 transition-transform duration-300"
                />
              </div>
              <span className="text-[11px] font-semibold text-stone-700 dark:text-[#FAF6F1] text-center leading-tight line-clamp-1">
                {cat.label}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Horizontal "Top Picks Near You" Spotlight Carousel */}
      {!loading && topPicks.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base sm:text-lg font-extrabold tracking-tight text-stone-900 dark:text-[#FAF6F1]">
              Top picks {showAllCities ? "across India" : `in ${city || "Bengaluru"}`}
            </h2>
            <span className="text-[11px] font-medium text-stone-500 dark:text-[#A8A09A]">
              Swipe →
            </span>
          </div>
          <div className="flex gap-3 overflow-x-auto no-scrollbar snap-x pb-1">
            {topPicks.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onExplore({ query: r.name })}
                className="snap-start shrink-0 w-[210px] sm:w-[235px] glass-panel overflow-hidden text-left group active:scale-[0.98] transition"
              >
                <div className="relative h-32 w-full overflow-hidden">
                  <img
                    src={getRestaurantImage(r.cuisines, r.is_jain_friendly)}
                    alt={r.name}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/15" />
                  <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-0.5 rounded-lg bg-[#15803D] text-white px-2 py-0.5 text-[10px] font-extrabold shadow">
                    {r.rating.toFixed(1)} <Star className="w-2.5 h-2.5 fill-white" />
                  </span>
                  <span className="absolute bottom-2 left-2.5 inline-flex items-center gap-1 rounded-full bg-black/55 backdrop-blur px-2 py-0.5 text-[10px] font-bold text-white">
                    <Clock className="w-2.5 h-2.5 text-[#FFB84D]" />
                    {r.eta_mins} mins
                  </span>
                </div>
                <div className="p-3">
                  <div className="font-display text-sm font-bold text-stone-900 dark:text-[#FAF6F1] truncate">
                    {r.name}
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-[#A8A09A] truncate">
                    {r.cuisines.join(", ")}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-stone-600 dark:text-stone-300">
                      ₹{r.avg_cost_for_two_inr} for two
                    </span>
                    <span className="text-stone-400">{r.distance_km.toFixed(1)} km</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* "More than food delivery." — V6 Cognitive Commerce Shortcuts */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base sm:text-lg font-extrabold tracking-tight text-stone-900 dark:text-[#FAF6F1]">
            More than food delivery.
          </h2>
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#FF5E2B] dark:text-[#FFB84D]">
            Genie 6.0
          </span>
        </div>
        <div className="flex gap-2.5 overflow-x-auto no-scrollbar snap-x pb-1">
          {[
            { label: "Intelligent Dinner Challenge", sub: "Compile · Negotiate · Verify", action: () => onOpenStudio() },
            { label: "Let Restaurants Compete", sub: "Reverse offers (simulated)", action: () => onOpenStudio() },
            { label: "Compare True Prices", sub: "Subtotal + delivery + GST", action: () => onOpenStudio() },
            { label: "Discover Food DNA", sub: "Similar, milder, cheaper", action: () => onOpenStudio() },
            { label: "GenieGuard Security Lab", sub: "Run 8 live safety checks", action: () => onOpenDemo("security") },
          ].map((card) => (
            <button
              key={card.label}
              type="button"
              onClick={card.action}
              className="snap-start shrink-0 glass-panel glass-card-hover px-4 py-3 text-left min-w-[195px] group"
            >
              <div className="text-xs font-bold text-stone-900 dark:text-[#FAF6F1] group-hover:text-[#FF5E2B] transition">
                {card.label}
              </div>
              <div className="text-[10px] text-stone-500 dark:text-[#A8A09A] mt-0.5">
                {card.sub}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Main Swiggy / Zomato Vertical Restaurant Feed */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base sm:text-lg font-extrabold tracking-tight text-stone-900 dark:text-[#FAF6F1]">
              {loading
                ? "Finding open kitchens..."
                : `${restaurants.length} restaurants ${showAllCities ? "open now" : `in ${city || "Bengaluru"}`}`}
            </h2>
            <p className="text-[11px] text-stone-500 dark:text-[#A8A09A]">
              Tap any restaurant to browse safe dishes and add to cart
            </p>
          </div>
          {!showAllCities && (
            <button
              type="button"
              onClick={() => setShowAllCities(true)}
              className="text-xs font-bold text-[#FF5E2B] dark:text-[#FFB84D] shrink-0"
            >
              All cities
            </button>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="glass-panel overflow-hidden p-2 space-y-2.5">
                <div className="h-44 w-full rounded-2xl skeleton-shimmer" />
                <div className="h-4 w-2/3 rounded skeleton-shimmer mx-1" />
                <div className="h-3 w-1/2 rounded skeleton-shimmer mx-1 mb-2" />
              </div>
            ))}
          </div>
        ) : restaurants.length === 0 ? (
          <div className="glass-panel p-8 text-center space-y-3">
            <p className="font-display text-sm font-bold text-stone-900 dark:text-[#FAF6F1]">
              No partner restaurants found in {city} for this filter yet
            </p>
            <p className="text-xs text-stone-500 dark:text-[#A8A09A]">
              Current partner kitchens are in Bengaluru, Mumbai, Delhi, Hyderabad, Pune &amp; Chennai.
            </p>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setFilter("ALL");
                  setShowAllCities(true);
                }}
                className="btn-gradient rounded-full px-4 py-2 text-xs font-bold"
              >
                Show All Cities
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {restaurants.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onExplore({ query: r.name })}
                className="glass-panel glass-card-hover overflow-hidden text-left group active:scale-[0.99]"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden">
                  <img
                    src={getRestaurantImage(r.cuisines, r.is_jain_friendly)}
                    alt={r.name}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/15" />

                  {/* Bottom-left ETA & distance */}
                  <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/20 px-2.5 py-1 text-[11px] font-bold text-white">
                    <Clock className="w-3 h-3 text-[#FFB84D]" />
                    <span>{r.eta_mins} mins</span>
                    <span className="text-white/50">·</span>
                    <span>{r.distance_km.toFixed(1)} km</span>
                  </div>

                  {/* Bottom-right diet tag */}
                  {(r.is_jain_friendly || r.is_pure_veg) && (
                    <span
                      className={`absolute bottom-3 right-3 rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide shadow ${
                        r.is_jain_friendly
                          ? "bg-emerald-600 text-white"
                          : "bg-green-700 text-white"
                      }`}
                    >
                      {r.is_jain_friendly ? "Jain" : "Pure Veg"}
                    </span>
                  )}
                </div>

                {/* Zomato/Swiggy crisp info block */}
                <div className="p-3.5 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-base font-extrabold text-stone-900 dark:text-[#FAF6F1] truncate group-hover:text-[#FF5E2B] dark:group-hover:text-[#FFB84D] transition">
                      {r.name}
                    </h3>
                    <span className="shrink-0 inline-flex items-center gap-0.5 rounded-lg bg-[#15803D] text-white px-2 py-0.5 text-[11px] font-extrabold">
                      {r.rating.toFixed(1)}
                      <Star className="w-2.5 h-2.5 fill-white" />
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-[#A8A09A]">
                    <span className="truncate">{r.cuisines.join(" · ")}</span>
                    <span className="shrink-0 font-semibold text-stone-700 dark:text-stone-200">
                      ₹{r.avg_cost_for_two_inr} for two
                    </span>
                  </div>

                  <div className="flex items-center gap-1 text-[11px] text-stone-400 dark:text-stone-400">
                    <MapPin className="w-3 h-3 text-[#FF5E2B]" />
                    <span className="truncate">
                      {r.area}, {r.city}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
