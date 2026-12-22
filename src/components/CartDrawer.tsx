"use client";

import React, { useEffect, useState } from "react";
import {
  Clock,
  CloudRain,
  KeyRound,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { getDishImage } from "@/lib/ui/food-images";
import type { CartView, OrderRecord } from "@/lib/types";
import { AllergenWarning, GradientButton } from "./ui/Glass";

export function CartDrawer({
  open,
  onClose,
  cart,
  token,
  onCartUpdated,
  onOrderPlaced,
}: {
  open: boolean;
  onClose: () => void;
  cart: CartView | null;
  token: string;
  onCartUpdated: (cart: CartView) => void;
  onOrderPlaced: (order: OrderRecord) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hvChecked, setHvChecked] = useState(false);
  const [leaseSecondsLeft, setLeaseSecondsLeft] = useState<number>(0);

  useEffect(() => {
    setHvChecked(false);
    setError(null);
  }, [cart?.active_lease?.confirmation_id, cart?.cart_hash]);

  useEffect(() => {
    if (!cart?.active_lease?.expires_at) {
      setLeaseSecondsLeft(0);
      return;
    }
    const tick = () => {
      setLeaseSecondsLeft(
        Math.max(
          0,
          Math.floor((new Date(cart.active_lease!.expires_at).getTime() - Date.now()) / 1000)
        )
      );
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [cart?.active_lease?.expires_at]);

  if (!open) return null;

  async function updateQty(dishId: string, nextQty: number) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/cart", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ dish_id: dishId, quantity: nextQty }),
      });
      const json = await res.json();
      if (res.ok) onCartUpdated(json.cart);
      else setError(json.message || "Failed to update cart.");
    } finally {
      setBusy(false);
    }
  }

  async function handleClear() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/cart", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok) onCartUpdated(json.cart);
    } finally {
      setBusy(false);
    }
  }

  async function handlePreview() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout/preview", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || json.error || "Could not mint checkout lease.");
      } else {
        const cartRes = await fetch("/api/cart", { headers: { Authorization: `Bearer ${token}` } });
        if (cartRes.ok) onCartUpdated(await cartRes.json());
      }
    } finally {
      setBusy(false);
    }
  }

  async function handlePlaceOrder() {
    if (!cart?.active_lease) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          confirmation_id: cart.active_lease.confirmation_id,
          confirm_high_value: cart.active_lease.requires_high_value_confirm ? hvChecked : false,
          step_up_ack: hvChecked ? "User checked step-up approval box" : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || json.error || "Order rejected by kernel.");
      } else {
        const cartRes = await fetch("/api/cart", { headers: { Authorization: `Bearer ${token}` } });
        if (cartRes.ok) onCartUpdated(await cartRes.json());
        onOrderPlaced(json.order);
        onClose();
      }
    } finally {
      setBusy(false);
    }
  }

  const lease = cart?.active_lease ?? null;
  const requiresHv = Boolean(cart?.pricing.requires_high_value_confirm);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-sm">
      <div className="flex h-full w-full sm:max-w-md flex-col surface-readable sm:rounded-l-[28px] shadow-2xl animate-fade-up">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-200/70 dark:border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FF6B35] to-[#FF9F1C] flex items-center justify-center text-white shadow-glow">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-stone-900 dark:text-[#FFF8F0]">
                Your Cart & Checkout
              </h2>
              <p className="text-[11px] text-stone-500 dark:text-[#C4B5A8]">
                {cart?.restaurant ? cart.restaurant.name : "Protected by zero-trust lease"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close cart"
            className="h-9 w-9 rounded-xl hover:bg-stone-100 dark:hover:bg-white/10 flex items-center justify-center text-stone-600 dark:text-[#C4B5A8]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!cart || cart.items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 dark:border-white/15 p-8 text-center">
              <ShoppingBag className="w-9 h-9 mx-auto text-stone-300 dark:text-stone-600 mb-2" />
              <p className="font-display text-sm font-bold text-stone-700 dark:text-[#FFF8F0]">
                Your cart is empty
              </p>
              <p className="text-xs text-stone-500 dark:text-[#C4B5A8] mt-1">
                Ask Genie or browse restaurants to add verified safe dishes.
              </p>
            </div>
          ) : (
            <>
              {cart.restaurant && cart.eta && (
                <div className="rounded-2xl bg-[#FFF1E6]/80 dark:bg-[#2D201B] border border-[#FFD6BA] dark:border-white/10 p-3 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-stone-900 dark:text-[#FFF8F0]">
                      {cart.restaurant.name}
                    </div>
                    <div className="text-stone-600 dark:text-[#C4B5A8] flex items-center gap-2 mt-0.5">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Clock className="w-3 h-3 text-[#FF6B35]" />
                        {cart.eta.total_eta_mins}m
                      </span>
                      <span>
                        ({cart.eta.prep_mins}m prep + {cart.eta.travel_mins}m travel
                        {cart.eta.weather_buffer_mins > 0 ? ` + ${cart.eta.weather_buffer_mins}m rain` : ""})
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={handleClear}
                    disabled={busy}
                    className="text-red-700 dark:text-red-400 hover:bg-red-100/70 p-2 rounded-xl"
                    title="Clear cart"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Dish Thumbnails & Steppers */}
              <div className="space-y-2.5">
                {cart.items.map((item) => (
                  <div
                    key={item.dish_id}
                    className="flex items-center gap-3 rounded-2xl bg-white dark:bg-[#2D201B]/80 border border-stone-200/80 dark:border-white/10 p-2.5"
                  >
                    <img
                      src={getDishImage(item.name)}
                      alt={item.name}
                      className="w-14 h-14 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-stone-900 dark:text-[#FFF8F0] truncate">
                        {item.name}
                      </div>
                      <div className="text-[10px] text-[#15803D] dark:text-emerald-400 font-semibold mt-0.5">
                        {item.diet_tag} · ₹{item.unit_price_inr}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="flex items-center rounded-xl border border-stone-200 dark:border-white/15 bg-stone-50 dark:bg-[#181412]">
                        <button
                          onClick={() => updateQty(item.dish_id, item.quantity - 1)}
                          disabled={busy}
                          className="p-1.5 text-stone-600 dark:text-[#FFF8F0]"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2 text-xs font-bold">{item.quantity}</span>
                        <button
                          onClick={() => updateQty(item.dish_id, item.quantity + 1)}
                          disabled={busy}
                          className="p-1.5 text-stone-600 dark:text-[#FFF8F0]"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="w-12 text-right text-xs font-extrabold">
                        ₹{item.line_total_inr}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Warnings */}
              {cart.policy_warnings.map((w, i) => (
                <AllergenWarning key={i} code={w.code} message={w.message} />
              ))}

              {/* Calm high-opacity bill summary */}
              <div className="rounded-2xl bg-stone-50 dark:bg-[#211916] border border-stone-200 dark:border-white/10 p-4 space-y-2 text-xs">
                <div className="flex justify-between text-stone-600 dark:text-[#C4B5A8]">
                  <span>Item Subtotal</span>
                  <span>₹{cart.pricing.subtotal_inr}</span>
                </div>
                <div className="flex justify-between text-stone-600 dark:text-[#C4B5A8]">
                  <span className="flex items-center gap-1">
                    Delivery Fee
                    {cart.eta && cart.eta.weather_buffer_mins > 0 && (
                      <CloudRain className="w-3 h-3 text-sky-600" />
                    )}
                  </span>
                  <span>
                    {cart.pricing.delivery_fee_inr === 0 ? "FREE" : `₹${cart.pricing.delivery_fee_inr}`}
                  </span>
                </div>
                <div className="flex justify-between text-stone-600 dark:text-[#C4B5A8]">
                  <span>GST (5%)</span>
                  <span>₹{cart.pricing.taxes_inr}</span>
                </div>
                <div className="flex justify-between border-t border-stone-200 dark:border-white/10 pt-2.5 text-sm font-extrabold text-stone-900 dark:text-[#FFF8F0]">
                  <span>Total Payable</span>
                  <span>₹{cart.pricing.total_inr}</span>
                </div>
              </div>

              {/* SHA-256 Cart Hash */}
              {cart.cart_hash && (
                <div className="rounded-2xl bg-[#181412] p-3 text-stone-200 space-y-1 border border-white/10">
                  <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-emerald-400 font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    SHA-256 cart_hash
                  </div>
                  <div className="font-mono text-[10px] break-all text-stone-300">
                    {cart.cart_hash}
                  </div>
                </div>
              )}

              {/* Active Lease */}
              {lease && (
                <div className="rounded-2xl border border-emerald-400/60 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-900 dark:text-emerald-300">
                    <span className="flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4" />
                      Single-Use Lease Active
                    </span>
                    <span className="font-mono text-[10px] bg-white dark:bg-[#181412] px-2 py-0.5 rounded-full">
                      {leaseSecondsLeft}s
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-emerald-800 dark:text-emerald-200 break-all">
                    {lease.confirmation_id}
                  </div>
                </div>
              )}

              {lease && requiresHv && (
                <label className="flex items-start gap-2.5 rounded-2xl border-2 border-amber-400 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-950 dark:text-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hvChecked}
                    onChange={(e) => setHvChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-amber-600"
                  />
                  <span>
                    <strong>High-Value Step-Up:</strong> Total <strong>₹{cart.pricing.total_inr}</strong> exceeds ₹2,000. I explicitly authorize this sandbox order.
                  </span>
                </label>
              )}

              {error && <AllergenWarning message={error} />}
            </>
          )}
        </div>

        {/* Sticky Checkout Actions */}
        {cart && cart.items.length > 0 && (
          <div className="border-t border-stone-200/70 dark:border-white/10 p-4 pb-safe space-y-2">
            {!lease ? (
              <button
                onClick={handlePreview}
                disabled={busy}
                className="w-full rounded-2xl bg-stone-900 dark:bg-[#FFF8F0] dark:text-[#181412] px-4 py-3.5 text-sm font-bold text-white hover:opacity-95 transition disabled:opacity-50"
              >
                {busy ? "Minting Lease..." : "Review & Mint confirmation_id"}
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  onClick={handlePreview}
                  disabled={busy}
                  className="rounded-2xl border border-stone-300 dark:border-white/20 px-3.5 py-3 text-xs font-semibold"
                >
                  Re-Mint
                </button>
                <GradientButton
                  onClick={handlePlaceOrder}
                  disabled={busy || (requiresHv && !hvChecked)}
                  className="flex-1 py-3 text-sm"
                >
                  {busy
                    ? "Placing..."
                    : requiresHv && !hvChecked
                      ? "Check Step-Up Box"
                      : `Confirm Order · ₹${cart.pricing.total_inr}`}
                </GradientButton>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
