"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Clock,
  GitCompareArrows,
  Plus,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";
import type { SmartRecommendationCard } from "@/lib/chat/recommendations";

export function GenieRecommendationCards({
  cards,
  onAddToCart,
  onViewRestaurant,
}: {
  cards: SmartRecommendationCard[];
  onAddToCart: (card: SmartRecommendationCard) => Promise<void>;
  onViewRestaurant: (restaurantName: string) => void;
}) {
  const [expandedEvidence, setExpandedEvidence] = useState<Record<string, boolean>>({});
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [addingId, setAddingId] = useState<string | null>(null);

  if (!cards || cards.length === 0) return null;

  const compared = cards.filter((c) => compareIds.includes(c.dish_id));

  function toggleCompare(dishId: string) {
    setCompareIds((prev) =>
      prev.includes(dishId)
        ? prev.filter((id) => id !== dishId)
        : prev.length >= 3
          ? [...prev.slice(1), dishId]
          : [...prev, dishId]
    );
  }

  return (
    <div className="space-y-3 pt-2">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {cards.map((card) => {
          const isCompared = compareIds.includes(card.dish_id);
          const evOpen = Boolean(expandedEvidence[card.dish_id]);
          const dotColor =
            card.diet_tag === "NON_VEG"
              ? "border-red-600"
              : card.diet_tag === "EGG"
                ? "border-amber-600"
                : "border-emerald-600";
          const dotFill =
            card.diet_tag === "NON_VEG"
              ? "bg-red-600"
              : card.diet_tag === "EGG"
                ? "bg-amber-500"
                : "bg-emerald-600";

          return (
            <div
              key={card.dish_id}
              className="rounded-2xl overflow-hidden border border-stone-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md transition hover:border-[#FF5E2B]/50 flex flex-col"
            >
              {/* Dish visual header */}
              <div className="relative h-28 w-full overflow-hidden">
                <img
                  src={card.image}
                  alt={card.dish_name}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/15" />
                <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 rounded-lg bg-[#15803D] text-white px-1.5 py-0.5 text-[10px] font-extrabold shadow">
                  {card.rating.toFixed(1)} <Star className="w-2.5 h-2.5 fill-white" />
                </span>
                <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/60 backdrop-blur px-2 py-0.5 text-[10px] font-bold text-white">
                  <Clock className="w-2.5 h-2.5 text-[#FFB84D]" />
                  {card.eta_mins}m
                </span>
                {card.allergen_evidence_state === "POSSIBLE_OR_UNKNOWN" ? (
                  <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-amber-600/90 text-white px-2 py-0.5 text-[9px] font-bold">
                    <AlertTriangle className="w-2.5 h-2.5" /> Check kitchen
                  </span>
                ) : (
                  <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-emerald-600/90 text-white px-2 py-0.5 text-[9px] font-bold">
                    <ShieldCheck className="w-2.5 h-2.5" /> Safe check
                  </span>
                )}
              </div>

              {/* Details */}
              <div className="p-3 space-y-2 flex-1 flex flex-col">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`inline-flex items-center justify-center w-3 h-3 rounded-[2px] border-[1.5px] shrink-0 ${dotColor}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${dotFill}`} />
                      </span>
                      <span className="font-display text-xs font-extrabold text-stone-900 dark:text-[#FAF6F1] truncate">
                        {card.dish_name}
                      </span>
                    </div>
                    <span className="text-xs font-extrabold text-stone-900 dark:text-[#FAF6F1] shrink-0">
                      ₹{card.price_inr}
                    </span>
                  </div>
                  <div className="text-[10px] text-stone-500 dark:text-[#A8A09A] truncate mt-0.5">
                    {card.restaurant_name} · Est. ₹{card.estimated_total_inr} incl. fees
                  </div>
                  <div className="text-[10px] font-medium text-[#C2410C] dark:text-[#FFB84D] mt-1">
                    {card.reason}
                  </div>
                </div>

                {/* Why Genie chose this */}
                <button
                  type="button"
                  onClick={() =>
                    setExpandedEvidence((prev) => ({
                      ...prev,
                      [card.dish_id]: !prev[card.dish_id],
                    }))
                  }
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white transition w-fit"
                >
                  Why Genie chose this
                  <ChevronDown
                    className={`w-3 h-3 transition-transform ${evOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {evOpen && (
                  <div className="rounded-xl bg-stone-100/90 dark:bg-black/30 p-2 space-y-1 text-[10px]">
                    {card.evidence.map((ev, i) => (
                      <div key={i} className="flex items-start justify-between gap-2">
                        <span className="text-stone-600 dark:text-stone-300">
                          <strong>{ev.label}:</strong> {ev.value}
                        </span>
                        <span
                          className={`shrink-0 rounded px-1 py-0.5 text-[8px] font-bold uppercase ${
                            ev.trust === "VERIFIED"
                              ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                              : ev.trust === "ESTIMATED"
                                ? "bg-sky-500/20 text-sky-700 dark:text-sky-300"
                                : "bg-amber-500/20 text-amber-800 dark:text-amber-300"
                          }`}
                        >
                          {ev.trust}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Actions */}
                <div className="mt-auto pt-1 flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={addingId === card.dish_id || !card.is_open}
                    onClick={async () => {
                      setAddingId(card.dish_id);
                      try {
                        await onAddToCart(card);
                      } finally {
                        setAddingId(null);
                      }
                    }}
                    className="btn-gradient flex-1 inline-flex items-center justify-center gap-1 rounded-full py-1.5 text-[11px] font-bold"
                  >
                    <Plus className="w-3 h-3" />
                    {addingId === card.dish_id ? "Adding..." : "Add"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onViewRestaurant(card.restaurant_name)}
                    className="rounded-full glass-pill px-2.5 py-1.5 text-[10px] font-semibold text-stone-700 dark:text-stone-200 hover:border-[#FF5E2B]/50"
                  >
                    Menu
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCompare(card.dish_id)}
                    aria-label="Compare dish"
                    className={`rounded-full px-2 py-1.5 text-[10px] font-semibold border transition inline-flex items-center gap-0.5 ${
                      isCompared
                        ? "bg-[#FF5E2B] text-white border-[#FF5E2B]"
                        : "glass-pill text-stone-600 dark:text-stone-300 border-transparent hover:border-[#FF5E2B]/50"
                    }`}
                  >
                    {isCompared ? <Check className="w-3 h-3" /> : <GitCompareArrows className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Side-by-side Comparison Tray (2–3 items) */}
      {compared.length >= 2 && (
        <div className="rounded-2xl border border-[#FF5E2B]/40 bg-orange-50/80 dark:bg-white/[0.06] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold text-stone-900 dark:text-[#FAF6F1] flex items-center gap-1.5">
              <GitCompareArrows className="w-3.5 h-3.5 text-[#FF5E2B]" />
              Comparing {compared.length} Options
            </span>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-stone-500 hover:text-stone-800 dark:hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[10px] text-left">
              <thead>
                <tr className="text-stone-500 dark:text-stone-400 border-b border-stone-200/70 dark:border-white/10">
                  <th className="py-1 pr-2">Option</th>
                  <th className="py-1 px-2">Item</th>
                  <th className="py-1 px-2">Est. Total</th>
                  <th className="py-1 px-2">ETA</th>
                  <th className="py-1 px-2">Rating</th>
                  <th className="py-1 pl-2">Allergen Check</th>
                </tr>
              </thead>
              <tbody>
                {compared.map((c) => (
                  <tr key={c.dish_id} className="border-b border-stone-200/40 dark:border-white/5">
                    <td className="py-1.5 pr-2 font-bold text-stone-900 dark:text-white">{c.dish_name}</td>
                    <td className="py-1.5 px-2">₹{c.price_inr}</td>
                    <td className="py-1.5 px-2 font-bold">₹{c.estimated_total_inr}</td>
                    <td className="py-1.5 px-2">{c.eta_mins}m</td>
                    <td className="py-1.5 px-2">{c.rating.toFixed(1)} ★</td>
                    <td className="py-1.5 pl-2">{c.allergen_evidence_state === "POSSIBLE_OR_UNKNOWN" ? "Verify kitchen" : "Clear"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

