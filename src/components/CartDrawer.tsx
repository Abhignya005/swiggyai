"use client";

import React, { useEffect, useState } from "react";
import {
  Banknote,
  Clock,
  CloudRain,
  CreditCard,
  Minus,
  Plus,
  ShoppingBag,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { getDishImage } from "@/lib/ui/food-images";
import type { CartView, OrderRecord, PaymentMethod } from "@/lib/types";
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
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("UPI");
  const [upiId, setUpiId] = useState("");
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
        setError(json.message || "Could not prepare your bill. Please try again.");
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
          step_up_ack: hvChecked ? "User confirmed high-value order" : undefined,
          payment_method: paymentMethod,
          payment_upi_id: paymentMethod === "UPI" && upiId.trim() ? upiId.trim() : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || "Could not place your order. Please review and try again.");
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
                Your Cart
              </h2>
              <p className="text-[11px] text-stone-500 dark:text-[#C4B5A8]">
                {cart?.restaurant ? cart.restaurant.name : "Review items & checkout"}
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
                Ask Genie or browse restaurants to add dishes.
              </p>
            </div>
          ) : (
            <>
              {cart.restaurant && cart.eta && (
                <div className="rounded-2xl bg-[#FFF1E6]/80 dark:bg-white/[0.06] border border-[#FFD6BA] dark:border-white/12 p-3 flex items-center justify-between text-xs">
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
                    className="flex items-center gap-3 rounded-2xl bg-white dark:bg-white/[0.05] border border-stone-200/80 dark:border-white/10 p-2.5"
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
                      <div className="flex items-center rounded-xl border border-stone-200 dark:border-white/15 bg-stone-50 dark:bg-black/40">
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
                <AllergenWarning key={i} message={w.message} />
              ))}

              {/* Calm high-opacity bill summary */}
              <div className="rounded-2xl bg-stone-50 dark:bg-white/[0.05] border border-stone-200 dark:border-white/10 p-4 space-y-2 text-xs">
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

              {/* Payment Method Selector (UPI / Cash on Delivery / Card) */}
              <div className="rounded-2xl bg-stone-50 dark:bg-white/[0.05] border border-stone-200 dark:border-white/10 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-stone-900 dark:text-[#FFF8F0]">
                    Payment Method
                  </span>
                  <span className="text-[10px] font-semibold text-stone-500 dark:text-[#C4B5A8]">
                    {paymentMethod === "COD" ? "Pay at doorstep" : "Sandbox mode"}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "UPI", label: "UPI", icon: Smartphone },
                      { id: "COD", label: "Cash", icon: Banknote },
                      { id: "CARD", label: "Card", icon: CreditCard },
                    ] as Array<{
                      id: PaymentMethod;
                      label: string;
                      icon: React.ComponentType<{ className?: string }>;
                    }>
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = paymentMethod === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPaymentMethod(opt.id)}
                        className={`rounded-xl px-2.5 py-2.5 border flex flex-col items-center gap-1 font-semibold transition ${
                          active
                            ? "btn-gradient text-white border-transparent"
                            : "bg-white dark:bg-white/5 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-white/15 hover:border-[#FF5E2B]/50"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="text-[11px]">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
                {paymentMethod === "UPI" && (
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="Optional UPI ID (e.g. name@okaxis)"
                    className="w-full rounded-xl border border-stone-200 dark:border-white/15 bg-white dark:bg-white/5 px-3 py-2 text-xs text-stone-900 dark:text-white placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#FF5E2B]/40"
                  />
                )}
                {paymentMethod === "COD" && (
                  <p className="text-[11px] text-stone-600 dark:text-[#C4B5A8]">
                    Pay <strong>₹{cart.pricing.total_inr}</strong> in cash or UPI to your delivery partner upon arrival.
                  </p>
                )}
                {paymentMethod === "CARD" && (
                  <p className="text-[11px] text-stone-600 dark:text-[#C4B5A8]">
                    Simulated sandbox card payment — no real card will be charged.
                  </p>
                )}
              </div>

              {/* Price lock status */}
              {lease && leaseSecondsLeft > 0 && (
                <div className="rounded-2xl border border-emerald-400/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                  <span>Bill ready &amp; price locked</span>
                  <span className="font-mono text-[11px] bg-white dark:bg-black/50 px-2 py-0.5 rounded-full">
                    {Math.floor(leaseSecondsLeft / 60)}:{String(leaseSecondsLeft % 60).padStart(2, "0")}
                  </span>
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
                    This order total is <strong>₹{cart.pricing.total_inr}</strong> (above ₹2,000). Please confirm you&apos;d like to place it.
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
                className="w-full rounded-full bg-stone-900 dark:bg-white dark:text-stone-950 px-4 py-3.5 text-sm font-bold text-white hover:opacity-95 transition disabled:opacity-50"
              >
                {busy ? "Preparing Bill..." : "Review Bill & Proceed"}
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  onClick={handlePreview}
                  disabled={busy}
                  className="rounded-2xl border border-stone-300 dark:border-white/20 px-3.5 py-3 text-xs font-semibold"
                >
                  Refresh
                </button>
                <GradientButton
                  onClick={handlePlaceOrder}
                  disabled={busy || (requiresHv && !hvChecked)}
                  className="flex-1 py-3 text-sm"
                >
                  {busy
                    ? "Placing Order..."
                    : requiresHv && !hvChecked
                      ? "Confirm Above to Order"
                      : paymentMethod === "COD"
                        ? `Place COD Order · ₹${cart.pricing.total_inr}`
                        : `Pay via ${paymentMethod} · ₹${cart.pricing.total_inr}`}
                </GradientButton>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
