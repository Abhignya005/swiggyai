"use client";

import React from "react";
import {
  ArrowRight,
  Compass,
  MapPin,
  Mic,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Wallet,
} from "lucide-react";
import { FOOD_CATEGORIES, type FoodCategoryMeta } from "@/lib/ui/food-images";

const HERO_PROMPTS = [
  "Biryani under ₹250",
  "Jain dinner",
  "Vegan bowls",
  "Dinner for 5 friends",
  "Meals under ₹500",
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
    <div className="space-y-12 animate-fade-up pb-4">
      {/* Centered Liquid-Glass Editorial Command Hero */}
      <section className="relative pt-8 sm:pt-12 pb-2 text-center flex flex-col items-center">
        {/* Live status badge */}
        <div className="inline-flex items-center gap-2 rounded-full glass-pill px-4 py-1.5 text-[11px] font-semibold text-stone-700 dark:text-[#FAF6F1] mb-6">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse-dot" />
          <span>{restaurantCount} Partner Kitchens</span>
          <span className="text-stone-400">·</span>
          <span>{dishCount.toLocaleString()}+ Dishes</span>
          <span className="text-stone-400">·</span>
          <span className="text-[#FF5E2B] dark:text-[#FFB84D]">
            {activeDietLabel} · {weatherLabel}
          </span>
        </div>

        {/* Display Headline */}
        <h1 className="font-display text-5xl sm:text-6xl lg:text-[74px] font-extrabold tracking-[-0.03em] leading-[1.03] text-stone-900 dark:text-[#FAF6F1] max-w-4xl">
          Crave smarter.
          <br />
          <span className="text-brand-gradient">Eat happier.</span>
        </h1>

        <p className="mt-5 text-sm sm:text-lg text-stone-600 dark:text-[#A8A09A] max-w-2xl leading-relaxed">
          Your personal food concierge — diet &amp; allergy safe picks, smart budget combos, and live route tracking in one glass-crafted workspace.
        </p>

        {/* Centered Spotlight Glass Command Bar (Single Ask Genie CTA) */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onAskGenie(searchValue.trim() || undefined);
          }}
          className="mt-8 w-full max-w-3xl spotlight-bar rounded-full p-2 pl-5 flex items-center gap-2.5"
        >
          <Sparkles className="w-5 h-5 text-[#FF5E2B] shrink-0" />
          <input
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tell Genie what you're craving, your budget, or allergies..."
            aria-label="What are you craving today?"
            className="flex-1 bg-transparent text-sm sm:text-base text-stone-900 dark:text-[#FAF6F1] placeholder:text-stone-400 dark:placeholder:text-[#A8A09A]/80 focus:outline-none min-w-0 py-2"
          />
          <button
            type="button"
            onClick={onVoiceClick}
            aria-label="Voice search"
            className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 transition ${
              listening
                ? "bg-red-600 text-white animate-pulse"
                : "glass-pill text-stone-600 dark:text-stone-200 hover:text-[#FF5E2B]"
            }`}
          >
            <Mic className="w-4 h-4" />
          </button>
          <button
            type="submit"
            className="btn-gradient inline-flex items-center gap-2 rounded-full px-5 sm:px-6 py-2.5 text-sm font-semibold shrink-0"
          >
            <Search className="w-4 h-4" />
            <span className="hidden sm:inline">Ask Genie</span>
          </button>
        </form>

        {/* Centered Quick Prompt Pills */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 max-w-3xl">
          {HERO_PROMPTS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => onAskGenie(chip)}
              className="glass-pill glass-card-hover rounded-full px-3.5 py-1.5 text-xs font-medium text-stone-700 dark:text-[#FAF6F1]"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Clean Secondary Explore Link */}
        <button
          type="button"
          onClick={onExplore}
          className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 dark:text-[#A8A09A] hover:text-[#FF5E2B] dark:hover:text-[#FFB84D] transition"
        >
          <Compass className="w-3.5 h-3.5" />
          Browse all {restaurantCount} restaurants
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </section>

      {/* Asymmetric Liquid-Glass Bento Food Showcase (Zero Overlapping Text) */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Large Spotlight Tile */}
        <button
          type="button"
          onClick={() =>
            onSelectCategory(
              FOOD_CATEGORIES.find((c) => c.id === "biryani") ?? FOOD_CATEGORIES[0]
            )
          }
          className="bento-tile md:col-span-6 md:row-span-2 min-h-[340px] md:min-h-[420px] text-left group"
        >
          <img
            src="/images/hero-biryani.jpg"
            alt="Hyderabadi Saffron Dum Biryani"
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/10" />
          <div className="absolute top-4 left-4 inline-flex items-center gap-1.5 rounded-full bg-black/45 backdrop-blur-md border border-white/25 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
            <Star className="w-3 h-3 fill-amber-300" />
            Signature Pick
          </div>
          <div className="absolute inset-x-4 bottom-4 rounded-2xl bg-black/45 backdrop-blur-xl border border-white/20 p-4 flex items-end justify-between gap-3 text-white">
            <div>
              <div className="text-[11px] font-medium text-white/75">Royal Hyderabadi</div>
              <div className="font-display text-2xl font-extrabold leading-tight">
                Saffron Dum Biryani
              </div>
            </div>
            <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-white/20 border border-white/30 px-3 py-1.5 text-xs font-semibold group-hover:bg-[#FF5E2B] group-hover:border-transparent transition">
              Explore
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>

        {/* Top-Right Wide Tile */}
        <button
          type="button"
          onClick={() =>
            onSelectCategory(
              FOOD_CATEGORIES.find((c) => c.id === "south-indian") ?? FOOD_CATEGORIES[1]
            )
          }
          className="bento-tile md:col-span-6 min-h-[200px] text-left group"
        >
          <img
            src="/images/cat-dosa.jpg"
            alt="Crispy Golden Masala Dosa"
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
          <div className="absolute inset-x-4 bottom-4 rounded-2xl bg-black/45 backdrop-blur-xl border border-white/20 px-4 py-3 flex items-center justify-between gap-3 text-white">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                Quick Breakfast &amp; Dinner
              </div>
              <div className="font-display text-lg font-bold">Crispy Masala Dosa &amp; Tiffins</div>
            </div>
            <ArrowRight className="w-4 h-4 shrink-0 text-white/80 group-hover:translate-x-1 transition-transform" />
          </div>
        </button>

        {/* Bottom-Middle Tile */}
        <button
          type="button"
          onClick={() =>
            onSelectCategory(
              FOOD_CATEGORIES.find((c) => c.id === "jain") ?? FOOD_CATEGORIES[0]
            )
          }
          className="bento-tile md:col-span-3 min-h-[200px] text-left group"
        >
          <img
            src="/images/cat-jain.jpg"
            alt="Sattvic Jain Thali"
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
          <div className="absolute inset-x-3 bottom-3 rounded-xl bg-black/45 backdrop-blur-xl border border-white/20 px-3 py-2.5 text-white">
            <div className="text-[10px] font-semibold text-emerald-300">No onion · No garlic</div>
            <div className="font-display text-sm font-bold">Sattvic Jain Picks</div>
          </div>
        </button>

        {/* Bottom-Right Tile */}
        <button
          type="button"
          onClick={() =>
            onSelectCategory(
              FOOD_CATEGORIES.find((c) => c.id === "north-indian") ?? FOOD_CATEGORIES[0]
            )
          }
          className="bento-tile md:col-span-3 min-h-[200px] text-left group"
        >
          <img
            src="/images/cat-paneer.jpg"
            alt="Rich Paneer Curries"
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
          <div className="absolute inset-x-3 bottom-3 rounded-xl bg-black/45 backdrop-blur-xl border border-white/20 px-3 py-2.5 text-white">
            <div className="text-[10px] font-semibold text-amber-300">Chef Favorites</div>
            <div className="font-display text-sm font-bold">North Indian Curries</div>
          </div>
        </button>
      </section>

      {/* Clean 3-Column Glass Capability Strip (Full Unclipped Text) */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            icon: ShieldCheck,
            title: "Diet & Allergy Guard",
            desc: "Blocks restricted ingredients and custom entered allergies automatically before checkout.",
            tint: "text-emerald-600 dark:text-emerald-400",
          },
          {
            icon: Wallet,
            title: "Smart Budget Studio",
            desc: "Build full meals under any budget, split group orders with friends, or plan your week.",
            tint: "text-[#FF5E2B] dark:text-[#FFB84D]",
          },
          {
            icon: MapPin,
            title: "Live Route Tracking",
            desc: "Follow every stage from kitchen to doorstep with a live simulated delivery map.",
            tint: "text-sky-600 dark:text-sky-400",
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="glass-panel glass-card-hover p-5 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-2xl glass-pill flex items-center justify-center shrink-0">
                <Icon className={`w-5 h-5 ${item.tint}`} />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-sm font-bold text-stone-900 dark:text-[#FAF6F1]">
                  {item.title}
                </h3>
                <p className="text-xs text-stone-600 dark:text-[#A8A09A] leading-relaxed">
                  {item.desc}
                </p>
              </div>
            </div>
          );
        })}
      </section>

      {/* Modern Horizontal Glass Category Cards */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-stone-900 dark:text-[#FAF6F1]">
              Browse by craving
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-[#A8A09A]">
              Pick any cuisine or mood to filter matching kitchens instantly
            </p>
          </div>
          <button
            type="button"
            onClick={onExplore}
            className="hidden sm:inline-flex items-center gap-1 rounded-full glass-pill px-3.5 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:text-[#FF5E2B] transition"
          >
            View all
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {FOOD_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat)}
              className="glass-panel glass-card-hover p-2 text-left group flex flex-col gap-2"
            >
              <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden">
                <img
                  src={cat.image}
                  alt={cat.alt}
                  loading="lazy"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                />
              </div>
              <div className="px-1 pb-1 flex items-center justify-between gap-1">
                <span className="text-xs font-bold text-stone-800 dark:text-[#FAF6F1] truncate group-hover:text-[#FF5E2B] dark:group-hover:text-[#FFB84D] transition">
                  {cat.label}
                </span>
                <ArrowRight className="w-3 h-3 text-stone-400 shrink-0 group-hover:translate-x-0.5 group-hover:text-[#FF5E2B] transition" />
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
