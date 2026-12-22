"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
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
import type { CartView, OrderRecord } from "@/lib/types";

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
      const left = Math.max(
        0,
        Math.floor(
          (new Date(cart.active_lease!.expires_at).getTime() - Date.now()) / 1000
        )
      );
      setLeaseSecondsLeft(left);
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
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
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
        const cartRes = await fetch("/api/cart", {
          headers: { Authorization: `Bearer ${token}` },
        });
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
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          confirmation_id: cart.active_lease.confirmation_id,
          confirm_high_value: cart.active_lease.requires_high_value_confirm
            ? hvChecked
            : false,
          step_up_ack: hvChecked ? "User checked step-up approval box" : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || json.error || "Order rejected by kernel.");
      } else {
        const cartRes = await fetch("/api/cart", {
          headers: { Authorization: `Bearer ${token}` },
        });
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
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[2px]">
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 bg-slate-900 text-white">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-saffron-400" />
            <div>
              <h2 className="text-sm font-semibold">Live Cart & Checkout Lease</h2>
              <p className="text-[11px] text-slate-400">
                {cart?.restaurant ? cart.restaurant.name : "Zero-trust cart kernel"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!cart || cart.items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center">
              <ShoppingBag className="w-8 h-8 mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-700">Your cart is empty</p>
              <p className="text-xs text-slate-500 mt-1">
                Add dishes via Genie Chat or Explore tab. Blocked allergens and non-Jain items are stopped in code.
              </p>
            </div>
          ) : (
            <>
              {/* Restaurant & ETA pill */}
              {cart.restaurant && cart.eta && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">{cart.restaurant.name}</div>
                    <div className="text-slate-500 flex items-center gap-2 mt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-saffron-500" />
                        {cart.eta.total_eta_mins}m total
                      </span>
                      <span>
                        ({cart.eta.prep_mins}m prep + {cart.eta.travel_mins}m travel
                        {cart.eta.weather_buffer_mins > 0
                          ? ` + ${cart.eta.weather_buffer_mins}m rain`
                          : ""}
                        )
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={handleClear}
                    disabled={busy}
                    className="text-red-600 hover:bg-red-50 p-1.5 rounded-lg"
                    title="Clear cart"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Items */}
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {cart.items.map((item) => (
                  <div key={item.dish_id} className="flex items-center justify-between gap-3 p-3.5">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {item.name}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {item.diet_tag}
                        </span>
                        <span className="text-xs text-slate-500">₹{item.unit_price_inr} each</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50">
                        <button
                          onClick={() => updateQty(item.dish_id, item.quantity - 1)}
                          disabled={busy}
                          className="p-1.5 text-slate-600 hover:text-slate-900"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2 text-xs font-semibold">{item.quantity}</span>
                        <button
                          onClick={() => updateQty(item.dish_id, item.quantity + 1)}
                          disabled={busy}
                          className="p-1.5 text-slate-600 hover:text-slate-900"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="w-14 text-right text-sm font-semibold text-slate-900">
                        ₹{item.line_total_inr}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Warnings */}
              {cart.policy_warnings.length > 0 && (
                <div className="space-y-2">
                  {cart.policy_warnings.map((w, i) => (
                    <div
                      key={i}
                      className={`rounded-xl p-3 text-xs flex items-start gap-2 border ${
                        w.severity === "BLOCK"
                          ? "bg-red-50 border-red-200 text-red-800"
                          : "bg-amber-50 border-amber-200 text-amber-800"
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-mono text-[10px] font-bold">{w.code}</span>
                        <div>{w.message}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Bill breakdown */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Item Subtotal</span>
                  <span>₹{cart.pricing.subtotal_inr}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span className="flex items-center gap-1">
                    Delivery Fee
                    {cart.eta && cart.eta.weather_buffer_mins > 0 && (
                      <CloudRain className="w-3 h-3 text-sky-600" />
                    )}
                  </span>
                  <span>
                    {cart.pricing.delivery_fee_inr === 0
                      ? "FREE"
                      : `₹${cart.pricing.delivery_fee_inr}`}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>GST (5%)</span>
                  <span>₹{cart.pricing.taxes_inr}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                  <span>Total Payable</span>
                  <span>₹{cart.pricing.total_inr}</span>
                </div>
              </div>

              {/* SHA-256 Cart Hash */}
              {cart.cart_hash && (
                <div className="rounded-xl bg-slate-900 p-3 text-slate-200 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-emerald-400 font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Deterministic SHA-256 cart_hash
                  </div>
                  <div className="font-mono text-[11px] break-all text-slate-300">
                    {cart.cart_hash}
                  </div>
                </div>
              )}

              {/* Active Lease */}
              {lease && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
                    <span className="flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4 text-emerald-600" />
                      Active Checkout Lease
                    </span>
                    <span className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-emerald-200">
                      TTL {leaseSecondsLeft}s
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-emerald-800 break-all">
                    {lease.confirmation_id}
                  </div>
                  <p className="text-[11px] text-emerald-700">
                    Single-use lease bound to this exact cart hash. Modifying any item immediately invalidates it.
                  </p>
                </div>
              )}

              {/* >₹2,000 Step-Up Checkbox */}
              {lease && requiresHv && (
                <label className="flex items-start gap-2.5 rounded-xl border-2 border-amber-400 bg-amber-50 p-3.5 text-xs text-amber-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hvChecked}
                    onChange={(e) => setHvChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-amber-500 accent-amber-600"
                  />
                  <span>
                    <strong>High-Value Step-Up Approval Required:</strong> Total{" "}
                    <strong>₹{cart.pricing.total_inr}</strong> exceeds ₹2,000. I explicitly authorize this order (`confirm_high_value=true`).
                  </span>
                </label>
              )}

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        {cart && cart.items.length > 0 && (
          <div className="border-t border-slate-200 p-4 space-y-2 bg-slate-50">
            {!lease ? (
              <button
                onClick={handlePreview}
                disabled={busy}
                className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 transition disabled:opacity-50"
              >
                {busy ? "Minting Lease..." : "Preview Order & Mint confirmation_id"}
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  onClick={handlePreview}
                  disabled={busy}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Re-Mint
                </button>
                <button
                  onClick={handlePlaceOrder}
                  disabled={busy || (requiresHv && !hvChecked)}
                  className="flex-1 rounded-xl bg-saffron-500 px-4 py-3 text-sm font-semibold text-white hover:bg-saffron-600 transition disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                >
                  {busy
                    ? "Placing Order..."
                    : requiresHv && !hvChecked
                      ? "Check Step-Up Box Above"
                      : `Place Order • ₹${cart.pricing.total_inr}`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

