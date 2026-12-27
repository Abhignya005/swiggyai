"use client";

import React, { useEffect, useState } from "react";
import {
  Banknote,
  Briefcase,
  Check,
  Clock,
  CloudRain,
  CreditCard,
  Gift,
  Home,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Smartphone,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { getDishImage } from "@/lib/ui/food-images";
import type { CartView, OrderRecord, PaymentMethod, UserProfile } from "@/lib/types";
import { AllergenWarning, GradientButton } from "./ui/Glass";
import { UpiQrScanner } from "./UpiQrScanner";

export function CartDrawer({
  open,
  onClose,
  cart,
  user,
  token,
  onCartUpdated,
  onUserUpdated,
  onOrderPlaced,
  onOpenGames,
}: {
  open: boolean;
  onClose: () => void;
  cart: CartView | null;
  user?: UserProfile | null;
  token: string;
  onCartUpdated: (cart: CartView) => void;
  onUserUpdated?: (user: UserProfile) => void;
  onOrderPlaced: (order: OrderRecord) => void;
  onOpenGames?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hvChecked, setHvChecked] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("UPI");
  const [upiMode, setUpiMode] = useState<"qr" | "id">("qr");
  const [upiId, setUpiId] = useState("");
  const [qrConfirmed, setQrConfirmed] = useState(false);
  const [leaseSecondsLeft, setLeaseSecondsLeft] = useState<number>(0);

  // Delivery address (MANDATORY before placing an order)
  const [addressDraft, setAddressDraft] = useState("");
  const [addressTag, setAddressTag] = useState<"Home" | "Work" | "Other">("Home");
  const [addressSavedMsg, setAddressSavedMsg] = useState<string | null>(null);

  // Coupon code entry
  const [couponInput, setCouponInput] = useState("");

  useEffect(() => {
    setAddressDraft(user?.delivery_address || "");
  }, [user?.delivery_address, open]);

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

  const trimmedAddress = addressDraft.trim();
  const hasValidAddress = trimmedAddress.length >= 5;

  async function saveAddress(): Promise<boolean> {
    if (trimmedAddress.length < 5) {
      setError("Please enter a complete delivery address (at least 5 characters).");
      return false;
    }
    setBusy(true);
    setError(null);
    setAddressSavedMsg(null);
    try {
      const tagged =
        trimmedAddress.startsWith("Home:") ||
        trimmedAddress.startsWith("Work:") ||
        trimmedAddress.startsWith("Other:")
          ? trimmedAddress
          : `${addressTag}: ${trimmedAddress}`;
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ delivery_address: tagged }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || "Could not save delivery address.");
        return false;
      }
      setAddressDraft(tagged);
      setAddressSavedMsg("Saved");
      onUserUpdated?.(json.user);
      return true;
    } finally {
      setBusy(false);
    }
  }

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

  async function handleApplyCoupon(e: React.FormEvent) {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/cart/coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ code }),
      });
      const json = await res.json();
      if (!res.ok) setError(json.message || "Coupon could not be applied.");
      else {
        setCouponInput("");
        onCartUpdated(json.cart);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveCoupon() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/cart/coupon", {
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
    if (!hasValidAddress) {
      setError("Please enter your delivery address before reviewing your bill.");
      return;
    }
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
    if (!hasValidAddress) {
      setError("Delivery address is required before placing an order.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const finalAddress =
        trimmedAddress.startsWith("Home:") ||
        trimmedAddress.startsWith("Work:") ||
        trimmedAddress.startsWith("Other:")
          ? trimmedAddress
          : `${addressTag}: ${trimmedAddress}`;

      const finalUpiId =
        paymentMethod === "UPI"
          ? upiMode === "qr"
            ? "qr-scan@sandbox"
            : upiId.trim() || undefined
          : undefined;

      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          confirmation_id: cart.active_lease.confirmation_id,
          confirm_high_value: cart.active_lease.requires_high_value_confirm ? hvChecked : false,
          step_up_ack: hvChecked ? "User confirmed high-value order" : undefined,
          payment_method: paymentMethod,
          payment_upi_id: finalUpiId,
          delivery_address: finalAddress,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || "Could not place your order. Please review and try again.");
      } else {
        const cartRes = await fetch("/api/cart", { headers: { Authorization: `Bearer ${token}` } });
        if (cartRes.ok) onCartUpdated(await cartRes.json());
        if (user && !user.delivery_address) {
          onUserUpdated?.({ ...user, delivery_address: finalAddress });
        }
        setQrConfirmed(false);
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

              {/* Mandatory Delivery Address Picker */}
              <div
                className={`rounded-2xl border p-3.5 space-y-2.5 text-xs ${
                  hasValidAddress
                    ? "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-300/70 dark:border-emerald-500/30"
                    : "bg-amber-50/80 dark:bg-amber-950/25 border-amber-400/80 dark:border-amber-500/40"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-stone-900 dark:text-[#FFF8F0] inline-flex items-center gap-1.5">
                    <MapPin className={`w-3.5 h-3.5 ${hasValidAddress ? "text-emerald-600" : "text-amber-600"}`} />
                    Delivery Address <span className="text-red-600">*</span>
                  </span>
                  {addressSavedMsg ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      <Check className="w-3 h-3" /> {addressSavedMsg}
                    </span>
                  ) : !hasValidAddress ? (
                    <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300">
                      Required to order
                    </span>
                  ) : null}
                </div>

                <div className="flex gap-1.5">
                  {(
                    [
                      { id: "Home", icon: Home },
                      { id: "Work", icon: Briefcase },
                      { id: "Other", icon: MapPin },
                    ] as const
                  ).map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setAddressTag(t.id)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold border transition ${
                          addressTag === t.id
                            ? "bg-stone-900 dark:bg-white text-white dark:text-stone-900 border-transparent"
                            : "bg-white dark:bg-white/5 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-white/15"
                        }`}
                      >
                        <Icon className="w-2.5 h-2.5" /> {t.id}
                      </button>
                    );
                  })}
                </div>

                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={addressDraft}
                    onChange={(e) => {
                      setAddressDraft(e.target.value);
                      setAddressSavedMsg(null);
                    }}
                    placeholder={`Flat / Street / Landmark in ${user?.default_city || "your city"}`}
                    className="flex-1 min-w-0 rounded-xl border border-stone-200 dark:border-white/15 bg-white dark:bg-black/40 px-3 py-2 text-xs text-stone-900 dark:text-white placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#FF5E2B]/40"
                  />
                  <button
                    type="button"
                    disabled={busy || !hasValidAddress}
                    onClick={() => void saveAddress()}
                    className="rounded-xl bg-stone-900 dark:bg-white dark:text-stone-900 text-white px-3 py-2 text-[11px] font-bold shrink-0 disabled:opacity-40"
                  >
                    Save
                  </button>
                </div>
              </div>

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

              {/* Coupons & Brain Games Offer Box */}
              <div className="rounded-2xl bg-stone-50 dark:bg-white/[0.05] border border-stone-200 dark:border-white/10 p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-stone-900 dark:text-[#FFF8F0] inline-flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-[#FF5E2B]" />
                    Coupons &amp; Offers
                  </span>
                  {onOpenGames && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenGames();
                      }}
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-[#FF5E2B] dark:text-[#FFB347] hover:underline"
                    >
                      <Gift className="w-3 h-3" /> Play Brain Game
                    </button>
                  )}
                </div>

                {cart.pricing.coupon_code && (cart.pricing.discount_inr ?? 0) > 0 ? (
                  <div className="flex items-center justify-between rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300/70 dark:border-emerald-500/30 px-3 py-2 text-emerald-900 dark:text-emerald-200">
                    <div>
                      <span className="font-mono font-extrabold">{cart.pricing.coupon_code}</span>
                      <span className="ml-1.5 text-[11px]">saved ₹{cart.pricing.discount_inr}!</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRemoveCoupon()}
                      disabled={busy}
                      className="text-[10px] font-bold text-red-600 dark:text-red-400 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleApplyCoupon} className="flex gap-1.5">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="Enter code (e.g. TG25-A1B2C3)"
                      className="flex-1 min-w-0 rounded-xl border border-stone-200 dark:border-white/15 bg-white dark:bg-black/40 px-3 py-1.5 text-xs font-mono uppercase text-stone-900 dark:text-white placeholder:normal-case placeholder:font-sans"
                    />
                    <button
                      type="submit"
                      disabled={busy || !couponInput.trim()}
                      className="rounded-xl border border-[#FF5E2B]/50 px-3 py-1.5 text-[11px] font-bold text-[#C2410C] dark:text-[#FFB347] disabled:opacity-40"
                    >
                      Apply
                    </button>
                  </form>
                )}
                {cart.pricing.coupon_error && (
                  <p className="text-[10px] text-amber-700 dark:text-amber-300">
                    {cart.pricing.coupon_error}
                  </p>
                )}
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
                {(cart.pricing.discount_inr ?? 0) > 0 && (
                  <div className="flex justify-between font-semibold text-emerald-700 dark:text-emerald-400">
                    <span>Coupon ({cart.pricing.coupon_code})</span>
                    <span>−₹{cart.pricing.discount_inr}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-stone-200 dark:border-white/10 pt-2.5 text-sm font-extrabold text-stone-900 dark:text-[#FFF8F0]">
                  <span>Total Payable</span>
                  <span>₹{cart.pricing.total_inr}</span>
                </div>
              </div>

              {/* Payment Method Selector (UPI w/ QR Scanner / Cash on Delivery / Card) */}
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
                  <div className="space-y-2.5">
                    <div className="flex gap-1.5 rounded-xl bg-stone-200/70 dark:bg-white/10 p-1">
                      <button
                        type="button"
                        onClick={() => setUpiMode("qr")}
                        className={`flex-1 rounded-lg py-1 text-[10px] font-bold transition ${
                          upiMode === "qr"
                            ? "bg-white dark:bg-[#2D201B] text-stone-900 dark:text-white shadow-sm"
                            : "text-stone-600 dark:text-stone-300"
                        }`}
                      >
                        Scan QR Code
                      </button>
                      <button
                        type="button"
                        onClick={() => setUpiMode("id")}
                        className={`flex-1 rounded-lg py-1 text-[10px] font-bold transition ${
                          upiMode === "id"
                            ? "bg-white dark:bg-[#2D201B] text-stone-900 dark:text-white shadow-sm"
                            : "text-stone-600 dark:text-stone-300"
                        }`}
                      >
                        Enter UPI ID
                      </button>
                    </div>

                    {upiMode === "qr" ? (
                      <UpiQrScanner
                        amountInr={cart.pricing.total_inr}
                        restaurantName={cart.restaurant?.name}
                        confirmed={qrConfirmed}
                        onQrConfirmed={() => setQrConfirmed(true)}
                      />
                    ) : (
                      <input
                        type="text"
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        placeholder="Optional UPI ID (e.g. name@okaxis)"
                        className="w-full rounded-xl border border-stone-200 dark:border-white/15 bg-white dark:bg-white/5 px-3 py-2 text-xs text-stone-900 dark:text-white placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#FF5E2B]/40"
                      />
                    )}
                  </div>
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
            {!hasValidAddress ? (
              <div className="w-full rounded-full bg-amber-100 dark:bg-amber-950/60 border border-amber-400/70 px-4 py-3 text-center text-xs font-bold text-amber-900 dark:text-amber-200">
                Enter delivery address above to continue
              </div>
            ) : !lease ? (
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
