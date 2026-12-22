"use client";

import React from "react";
import { ArrowRight, Mic, Search, ShieldCheck, Sparkles, Star } from "lucide-react";
import { FOOD_CATEGORIES, type FoodCategoryMeta } from "@/lib/ui/food-images";
import { GenieAvatar } from "./ui/BrandMark";
import { GradientButton } from "./ui/Glass";

const HERO_PROMPTS = [
  "Biryani under ₹250",
  "Jain-friendly food",
  "Vegan dinner",
  "Dinner for five friends",
  "Meals within ₹500",
];

export function HomeHero({
  searchValue,
  onSearchChange,
  onAskGenie,
  onExplore,
  onVoiceClick,
  listening,
  onSelectCategory,
  activeDietLabel,
  weatherLabel,
  restaurantCount,
  dishCount,
}: {
  searchValue: string;
  onSearchChange: (val: string) => void;
  onAskGenie: (query?: string) => void;
  onExplore: () => void;
  onVoiceClick: () => void;
  listening: boolean;
  onSelectCategory: (cat: FoodCategoryMeta) => void;
  activeDietLabel: string;
  weatherLabel: string;
  restaurantCount: number;
  dishCount: number;
}) {
  return (
    <div className="space-y-10 animate-fade-up">
      {/* Cinematic Glass Hero */}
      <section className="relative grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center pt-3 pb-4">
        {/* Left: Editorial copy + Glass AI Search */}
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 glass-panel px-3.5 py-1.5 text-xs font-semibold text-stone-700 dark:text-[#FFF8F0]">
            <span className="w-2 h-2 rounded-full bg-[#15803D] animate-pulse-dot" />
            <span>Zero-Trust AI Food Concierge</span>
            <span className="text-stone-400">·</span>
            <span className="text-[#C2410C] dark:text-[#FFB347]">{activeDietLabel}</span>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl xl:text-[62px] font-extrabold tracking-tight leading-[1.06] text-stone-900 dark:text-[#FFF8F0]">
            Food that
            <br />
            <span className="text-brand-gradient">understands you.</span>
          </h1>

          <p className="text-base sm:text-lg text-stone-600 dark:text-[#C4B5A8] max-w-xl leading-relaxed">
            Meet Genie — your cognitive food companion that remembers your tastes, understands your context, simulates meal plans, and enforces every dietary and allergen rule in code.
          </p>

          {/* Glass AI Search Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onAskGenie(searchValue.trim() || undefined);
            }}
            className="glass-premium p-2 pl-4 flex items-center gap-2 focus-within:ring-2 focus-within:ring-[#FF6B35]/50 transition"
          >
            <Sparkles className="w-5 h-5 text-[#FF6B35] shrink-0" />
            <input
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="What are you craving today?"
              aria-label="What are you craving today?"
              className="flex-1 bg-transparent text-sm sm:text-base text-stone-900 dark:text-[#FFF8F0] placeholder:text-stone-400 dark:placeholder:text-[#C4B5A8]/70 focus:outline-none min-w-0 py-2"
            />
            <button
              type="button"
              onClick={onVoiceClick}
              aria-label="Voice search"
              className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 transition ${
                listening
                  ? "bg-red-600 text-white animate-pulse"
                  : "bg-white/60 dark:bg-white/10 text-stone-600 dark:text-[#FFF8F0] hover:text-[#FF6B35]"
              }`}
            >
              <Mic className="w-4 h-4" />
            </button>
            <GradientButton type="submit" className="px-4 sm:px-5 py-2.5 text-sm shrink-0">
              <Search className="w-4 h-4" />
              <span className="hidden sm:inline">Ask Genie</span>
            </GradientButton>
          </form>

          {/* Quick Prompt Chips */}
          <div className="flex flex-wrap gap-2">
            {HERO_PROMPTS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => onAskGenie(chip)}
                className="glass-panel px-3.5 py-1.5 text-xs font-medium text-stone-700 dark:text-[#FFF8F0] hover:-translate-y-0.5 hover:border-[#FF6B35]/60 transition-all duration-150"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Primary & Secondary CTAs */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <GradientButton onClick={() => onAskGenie()} className="px-6 py-3 text-sm">
              <Sparkles className="w-4 h-4" />
              Ask Genie
              <ArrowRight className="w-4 h-4" />
            </GradientButton>
            <button
              type="button"
              onClick={onExplore}
              className="glass-panel px-6 py-3 text-sm font-semibold text-stone-800 dark:text-[#FFF8F0] hover:bg-white/80 dark:hover:bg-[#382A24] transition"
            >
              Explore {restaurantCount} Restaurants
            </button>
          </div>
        </div>

        {/* Right: Layered Floating Editorial Food Composition */}
        <div className="lg:col-span-6 relative min-h-[380px] sm:min-h-[460px] flex items-center justify-center">
          {/* Warm ambient glow */}
          <div
            aria-hidden="true"
            className="absolute inset-4 rounded-full bg-gradient-to-tr from-[#FF6B35]/25 via-[#FF9F1C]/20 to-[#FFD6BA]/30 blur-3xl pointer-events-none"
          />

          {/* Main hero dish */}
          <div className="relative z-10 w-[290px] sm:w-[370px] aspect-square rounded-[36px] overflow-hidden glass-premium p-2.5 animate-float-slow">
            <div className="relative w-full h-full rounded-[28px] overflow-hidden">
              <img
                src="/images/hero-biryani.jpg"
                alt="Hyderabadi saffron dum biryani — representative photography"
                className="w-full h-full object-cover hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between text-white">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-widest text-[#FFB347]">
                    Representative Dish
                  </div>
                  <div className="font-display text-lg font-bold leading-tight">
                    Saffron Dum Biryani
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/20 backdrop-blur-md px-2.5 py-1 text-xs font-semibold border border-white/30">
                  <Star className="w-3 h-3 fill-[#FFB347] text-[#FFB347]" />
                  Verified
                </span>
              </div>
            </div>
          </div>

          {/* Floating secondary dish - top left */}
          <div className="hidden sm:block absolute left-0 top-4 z-20 w-32 h-32 rounded-3xl overflow-hidden glass-premium p-1.5 animate-float-gentle">
            <img
              src="/images/cat-dosa.jpg"
              alt="Crispy golden masala dosa"
              className="w-full h-full object-cover rounded-[18px]"
            />
          </div>

          {/* Floating secondary dish - bottom right */}
          <div
            className="hidden sm:block absolute right-0 bottom-6 z-20 w-32 h-32 rounded-3xl overflow-hidden glass-premium p-1.5 animate-float-gentle"
            style={{ animationDelay: "1.4s" }}
          >
            <img
              src="/images/cat-jain.jpg"
              alt="Sattvic Jain thali platter"
              className="w-full h-full object-cover rounded-[18px]"
            />
          </div>

          {/* Floating Genie badge - top right */}
          <div className="hidden sm:flex absolute right-2 top-8 z-30 glass-premium px-3.5 py-2.5 items-center gap-2.5">
            <GenieAvatar size={36} active />
            <div>
              <div className="text-xs font-bold text-stone-900 dark:text-[#FFF8F0]">
                Genie Firewall
              </div>
              <div className="flex items-center gap-1 text-[10px] font-semibold text-[#15803D] dark:text-emerald-400">
                <ShieldCheck className="w-3 h-3" />
                {dishCount.toLocaleString()} dishes checked
              </div>
            </div>
          </div>

          {/* Floating real context pill - bottom left */}
          <div className="hidden sm:flex absolute left-2 bottom-10 z-30 glass-premium px-3.5 py-2.5 items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#FFF1E6] dark:bg-[#382A24] flex items-center justify-center text-[#FF6B35] font-bold text-xs">
              ₹
            </div>
            <div>
              <div className="text-xs font-bold text-stone-900 dark:text-[#FFF8F0]">
                Exact Paise Budget
              </div>
              <div className="text-[10px] text-stone-500 dark:text-[#C4B5A8]">
                Weather: {weatherLabel}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Food Category Experience Carousel */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-stone-900 dark:text-[#FFF8F0]">
              Explore by craving
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-[#C4B5A8]">
              Tap any category to filter real dishes from our database
            </p>
          </div>
          <span className="hidden sm:inline text-[11px] text-stone-400 dark:text-[#C4B5A8]/70">
            Representative culinary photography
          </span>
        </div>

        <div className="flex gap-3.5 overflow-x-auto pb-2 snap-x">
          {FOOD_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat)}
              className="group shrink-0 snap-start flex flex-col items-center gap-2 focus:outline-none"
            >
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full glass-panel p-1.5 overflow-hidden transition-all duration-200 group-hover:-translate-y-1.5 group-hover:shadow-glass-lg group-hover:border-[#FF6B35]/60">
                <img
                  src={cat.image}
                  alt={cat.alt}
                  loading="lazy"
                  className="w-full h-full object-cover rounded-full transition-transform duration-300 group-hover:scale-110"
                />
              </div>
              <span className="text-xs font-semibold text-stone-700 dark:text-[#FFF8F0] group-hover:text-[#FF6B35] transition">
                {cat.label}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

