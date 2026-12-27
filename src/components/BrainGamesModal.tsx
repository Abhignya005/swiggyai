"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Brain,
  Calculator,
  Check,
  Gift,
  HelpCircle,
  LayoutGrid,
  RefreshCw,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import type {
  BrainGameChallengeView,
  BrainGameType,
  CouponRecord,
} from "@/lib/commerce/coupons";

const GAMES: Array<{
  id: BrainGameType;
  label: string;
  reward: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "scramble", label: "Word Scramble", reward: "₹25 Off", icon: Brain },
  { id: "math", label: "Quick Bill Math", reward: "₹40 Off", icon: Calculator },
  { id: "trivia", label: "Foodie Trivia", reward: "Free Delivery", icon: HelpCircle },
  { id: "memory", label: "Memory Match", reward: "10% (max ₹75)", icon: LayoutGrid },
];

interface MemoryCard {
  uid: string;
  pairId: string;
  emoji: string;
  label: string;
}

export function BrainGamesModal({
  open,
  onClose,
  token,
  onApplyCoupon,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  token: string;
  onApplyCoupon?: (code: string) => Promise<void>;
  onToast?: (msg: string, tone: "ok" | "error") => void;
}) {
  const [gameType, setGameType] = useState<BrainGameType>("scramble");
  const [view, setView] = useState<"play" | "wallet">("play");
  const [challenge, setChallenge] = useState<BrainGameChallengeView | null>(null);
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string; coupon?: CouponRecord } | null>(null);
  const [activeCoupons, setActiveCoupons] = useState<CouponRecord[]>([]);
  const [usedCoupons, setUsedCoupons] = useState<CouponRecord[]>([]);
  const [maxActive, setMaxActive] = useState(3);

  // Memory game state
  const [cards, setCards] = useState<MemoryCard[]>([]);
  const [flipped, setFlipped] = useState<string[]>([]);
  const [matched, setMatched] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);

  const loadWallet = useCallback(async () => {
    if (!token) return;
    const res = await fetch("/api/coupons", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setActiveCoupons(data.active || []);
      setUsedCoupons(data.used_or_expired || []);
      if (data.max_active) setMaxActive(data.max_active);
    }
  }, [token]);

  const loadChallenge = useCallback(
    async (type: BrainGameType) => {
      if (!token) return;
      setLoading(true);
      setFeedback(null);
      setAnswer("");
      setFlipped([]);
      setMatched([]);
      setMoves(0);
      try {
        const res = await fetch(`/api/games/challenge?type=${type}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = await res.json();
        const ch = data.challenge as BrainGameChallengeView;
        setChallenge(ch);
        if (type === "memory" && ch.memory_pairs) {
          const deck: MemoryCard[] = ch.memory_pairs.flatMap((p) => [
            { uid: `${p.id}_1`, pairId: p.id, emoji: p.emoji, label: p.label },
            { uid: `${p.id}_2`, pairId: p.id, emoji: p.emoji, label: p.label },
          ]);
          for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
          }
          setCards(deck);
        }
      } finally {
        setLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    if (open && token) {
      void loadWallet();
      void loadChallenge(gameType);
    }
  }, [open, token, gameType, loadWallet, loadChallenge]);

  const submitAnswer = useCallback(
    async (overrideAnswer?: string, overrideMoves?: number) => {
      if (!challenge) return;
      const val = overrideAnswer ?? answer.trim();
      if (!val) return;
      setSubmitting(true);
      try {
        const res = await fetch("/api/games/solve", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            challenge_id: challenge.challenge_id,
            answer: val,
            moves: overrideMoves,
          }),
        });
        const data = await res.json();
        setChallenge((prev) =>
          prev ? { ...prev, attempts_left: data.attempts_left ?? prev.attempts_left } : prev
        );
        setFeedback({
          ok: Boolean(data.correct),
          msg: data.message || (data.correct ? "Unlocked!" : "Try again!"),
          coupon: data.coupon,
        });
        if (data.coupon) {
          await loadWallet();
          onToast?.(`Coupon ${data.coupon.code} unlocked!`, "ok");
        }
      } finally {
        setSubmitting(false);
      }
    },
    [challenge, answer, token, loadWallet, onToast]
  );

  function handleFlipCard(card: MemoryCard) {
    if (flipped.length >= 2 || flipped.includes(card.uid) || matched.includes(card.pairId) || feedback?.ok) {
      return;
    }
    const nextFlipped = [...flipped, card.uid];
    setFlipped(nextFlipped);
    if (nextFlipped.length === 2) {
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      const [a, b] = nextFlipped.map((uid) => cards.find((c) => c.uid === uid)!);
      if (a.pairId === b.pairId) {
        const nextMatched = [...matched, a.pairId];
        setMatched(nextMatched);
        setFlipped([]);
        if (nextMatched.length === (challenge?.memory_pairs?.length ?? 4)) {
          void submitAnswer("CLEARED", nextMoves);
        }
      } else {
        setTimeout(() => setFlipped([]), 650);
      }
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-3 sm:p-4">
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-3xl surface-readable shadow-2xl overflow-hidden animate-fade-up">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#FF5E2B] via-[#E8521F] to-[#B45309] px-5 py-4 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold leading-tight">
                Play &amp; Save Coupons
              </h2>
              <p className="text-[11px] text-white/90">
                Crack quick brain teasers to unlock real checkout offers
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close brain games"
            className="h-9 w-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-5 pt-3 flex items-center justify-between gap-2 border-b border-stone-200/70 dark:border-white/10">
          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => setView("play")}
              className={`pb-2.5 text-xs font-bold border-b-2 transition ${
                view === "play"
                  ? "border-[#FF5E2B] text-stone-900 dark:text-white"
                  : "border-transparent text-stone-500 dark:text-stone-400"
              }`}
            >
              Brain Games
            </button>
            <button
              type="button"
              onClick={() => {
                setView("wallet");
                void loadWallet();
              }}
              className={`pb-2.5 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
                view === "wallet"
                  ? "border-[#FF5E2B] text-stone-900 dark:text-white"
                  : "border-transparent text-stone-500 dark:text-stone-400"
              }`}
            >
              My Coupons
              <span className="rounded-full bg-[#FF5E2B]/15 text-[#C2410C] dark:text-[#FFB347] px-1.5 py-0.2 text-[10px]">
                {activeCoupons.length}/{maxActive}
              </span>
            </button>
          </div>
          <span className="text-[10px] text-stone-500 dark:text-stone-400 pb-2">
            Max 20% / ₹75 cap
          </span>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {view === "play" ? (
            <>
              {/* Game Selector Pills */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {GAMES.map((g) => {
                  const Icon = g.icon;
                  const active = gameType === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGameType(g.id)}
                      className={`rounded-2xl p-2.5 border text-left transition ${
                        active
                          ? "btn-gradient text-white border-transparent shadow"
                          : "bg-stone-50 dark:bg-white/[0.05] border-stone-200 dark:border-white/10 text-stone-700 dark:text-stone-200 hover:border-[#FF5E2B]/50"
                      }`}
                    >
                      <Icon className="w-4 h-4 mb-1" />
                      <div className="text-[11px] font-bold leading-tight">{g.label}</div>
                      <div className={`text-[10px] mt-0.5 ${active ? "text-white/90" : "text-emerald-600 dark:text-emerald-400 font-semibold"}`}>
                        {g.reward}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Active Game Stage */}
              <div className="rounded-2xl bg-stone-50 dark:bg-white/[0.04] border border-stone-200 dark:border-white/10 p-4 space-y-3">
                {loading || !challenge ? (
                  <div className="py-8 text-center text-xs text-stone-500">Loading fresh puzzle...</div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-extrabold text-stone-900 dark:text-[#FFF8F0]">
                          {challenge.title}
                        </div>
                        <p className="text-[11px] text-stone-600 dark:text-[#C4B5A8] mt-0.5">
                          {challenge.prompt}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void loadChallenge(gameType)}
                        className="shrink-0 inline-flex items-center gap-1 rounded-full border border-stone-200 dark:border-white/15 px-2.5 py-1 text-[10px] font-semibold hover:border-[#FF5E2B]/50"
                      >
                        <RefreshCw className="w-3 h-3" /> New
                      </button>
                    </div>

                    {gameType === "scramble" && challenge.scrambled_word && (
                      <div className="flex flex-wrap justify-center gap-1.5 py-2">
                        {challenge.scrambled_word.split("").map((ch, idx) => (
                          <span
                            key={`${ch}-${idx}`}
                            className="w-9 h-10 rounded-xl bg-white dark:bg-[#2D201B] border border-[#FF9F1C]/40 shadow-sm flex items-center justify-center font-display text-base font-extrabold text-[#C2410C] dark:text-[#FFB347]"
                          >
                            {ch}
                          </span>
                        ))}
                      </div>
                    )}

                    {gameType === "trivia" && challenge.options && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {challenge.options.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            disabled={submitting || Boolean(feedback?.ok) || challenge.attempts_left <= 0}
                            onClick={() => void submitAnswer(opt)}
                            className="rounded-xl border border-stone-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3 py-2.5 text-left text-xs font-semibold text-stone-800 dark:text-stone-100 hover:border-[#FF5E2B] hover:bg-[#FFF1E6]/50 dark:hover:bg-white/10 transition disabled:opacity-50"
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    )}

                    {gameType === "memory" && cards.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-stone-600 dark:text-[#C4B5A8]">
                          <span>Pairs matched: {matched.length}/4</span>
                          <span className={moves > 10 ? "text-red-600" : ""}>Moves: {moves}/10</span>
                        </div>
                        <div className="grid grid-cols-4 gap-2">
                          {cards.map((card) => {
                            const isUp = flipped.includes(card.uid) || matched.includes(card.pairId);
                            const isDone = matched.includes(card.pairId);
                            return (
                              <button
                                key={card.uid}
                                type="button"
                                onClick={() => handleFlipCard(card)}
                                className={`h-16 rounded-2xl border flex flex-col items-center justify-center transition-all ${
                                  isDone
                                    ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 scale-[0.98]"
                                    : isUp
                                      ? "bg-white dark:bg-[#2D201B] border-[#FF9F1C] shadow"
                                      : "bg-gradient-to-br from-[#FF6B35]/15 to-[#FF9F1C]/15 border-[#FF9F1C]/30 hover:border-[#FF5E2B]"
                                }`}
                              >
                                <span className="text-2xl">{isUp ? card.emoji : "❓"}</span>
                                {isUp && (
                                  <span className="text-[9px] font-bold text-stone-600 dark:text-stone-300">
                                    {card.label}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {(gameType === "scramble" || gameType === "math") && !feedback?.ok && challenge.attempts_left > 0 && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void submitAnswer();
                        }}
                        className="flex gap-2"
                      >
                        <input
                          type={gameType === "math" ? "number" : "text"}
                          value={answer}
                          onChange={(e) => setAnswer(e.target.value)}
                          placeholder={gameType === "math" ? "Enter total (e.g. 300)" : "Type your answer"}
                          className="flex-1 min-w-0 rounded-xl border border-stone-200 dark:border-white/15 bg-white dark:bg-black/40 px-3 py-2 text-xs text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5E2B]/40"
                        />
                        <button
                          type="submit"
                          disabled={submitting || !answer.trim()}
                          className="btn-gradient rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                        >
                          {submitting ? "Checking..." : "Check"}
                        </button>
                      </form>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                      <span>Hint: {challenge.hint}</span>
                      {gameType !== "memory" && (
                        <span className="shrink-0 font-semibold ml-2">
                          {challenge.attempts_left} tries left
                        </span>
                      )}
                    </div>

                    {feedback && (
                      <div
                        className={`rounded-2xl p-3 text-xs border ${
                          feedback.ok
                            ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400/60 text-emerald-900 dark:text-emerald-200"
                            : "bg-amber-50 dark:bg-amber-950/40 border-amber-400/60 text-amber-900 dark:text-amber-200"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-bold">
                          {feedback.ok ? <Sparkles className="w-4 h-4 text-emerald-600" /> : <Brain className="w-4 h-4 text-amber-600" />}
                          <span>{feedback.msg}</span>
                        </div>
                        {feedback.coupon && onApplyCoupon && (
                          <button
                            type="button"
                            onClick={async () => {
                              await onApplyCoupon(feedback.coupon!.code);
                              onClose();
                            }}
                            className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 text-[11px] font-bold"
                          >
                            <Check className="w-3.5 h-3.5" /> Apply {feedback.coupon.code} to Cart
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
              <p className="text-[10px] text-stone-500 dark:text-stone-400 text-center">
                Fair-play rules: 1 coupon per order · single-use · 7-day validity · max {maxActive} active coupons per wallet · discounts capped at ₹75 / 20% of food subtotal.
              </p>
            </>
          ) : (
            <div className="space-y-3">
              {activeCoupons.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-300 dark:border-white/15 p-6 text-center space-y-2">
                  <Tag className="w-7 h-7 mx-auto text-stone-400" />
                  <div className="text-xs font-bold text-stone-700 dark:text-stone-200">
                    No active coupons yet
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Solve any brain teaser to unlock instant checkout savings!
                  </p>
                  <button
                    type="button"
                    onClick={() => setView("play")}
                    className="btn-gradient rounded-full px-4 py-1.5 text-xs font-bold"
                  >
                    Play Now
                  </button>
                </div>
              ) : (
                activeCoupons.map((c) => (
                  <div
                    key={c.code}
                    className="rounded-2xl border border-emerald-300/70 dark:border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-950/25 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-emerald-800 dark:text-emerald-300 bg-white dark:bg-black/40 px-2 py-0.5 rounded-lg border border-emerald-300/60">
                          {c.code}
                        </span>
                        <span className="text-xs font-bold text-stone-900 dark:text-white truncate">
                          {c.title}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-600 dark:text-[#C4B5A8] mt-1">
                        {c.description}
                      </p>
                    </div>
                    {onApplyCoupon && (
                      <button
                        type="button"
                        onClick={async () => {
                          await onApplyCoupon(c.code);
                          onClose();
                        }}
                        className="shrink-0 btn-gradient rounded-full px-3 py-1.5 text-[11px] font-bold"
                      >
                        Apply
                      </button>
                    )}
                  </div>
                ))
              )}

              {usedCoupons.length > 0 && (
                <div className="pt-2 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                    Used / Expired
                  </div>
                  {usedCoupons.slice(0, 5).map((c) => (
                    <div
                      key={c.code}
                      className="rounded-xl border border-stone-200 dark:border-white/10 p-2.5 flex items-center justify-between text-[11px] text-stone-500 opacity-75"
                    >
                      <span className="font-mono">{c.code} · {c.title}</span>
                      <span>{c.used_at ? "Used" : "Expired"}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
