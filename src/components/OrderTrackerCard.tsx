"use client";

import React, { useEffect, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  ChefHat,
  Clock,
  CloudRain,
  CreditCard,
  PackageCheck,
  Radio,
  Smartphone,
  Truck,
  X,
  XCircle,
} from "lucide-react";

const CANCEL_REASONS = [
  "Changed my mind",
  "Ordered by mistake",
  "Delivery is taking too long",
  "Found a better option",
  "Need to change items or address",
];
import { ORDER_STAGE_SEQUENCE, type OrderRecord, type OrderStatus } from "@/lib/types";
import { LiveDeliveryMap } from "./LiveDeliveryMap";
import { AllergenWarning } from "./ui/Glass";

const STAGE_META: Record<
  OrderStatus,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  PLACED: { label: "Placed", icon: PackageCheck },
  ACCEPTED: { label: "Accepted", icon: CheckCircle2 },
  PREPARING: { label: "Preparing", icon: ChefHat },
  OUT_FOR_DELIVERY: { label: "On the way", icon: Truck },
  DELIVERED: { label: "Delivered", icon: CheckCircle2 },
  CANCELLED: { label: "Cancelled", icon: XCircle },
};

export function OrderTrackerCard({
  orderId,
  token,
  onCancelled,
}: {
  orderId: string;
  token: string;
  onCancelled?: (order: OrderRecord) => void;
}) {
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [streamStatus, setStreamStatus] = useState<"connecting" | "live" | "done" | "error">("connecting");
  const [cancelling, setCancelling] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [selectedReason, setSelectedReason] = useState("");
  const [customReason, setCustomReason] = useState("");
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeCategory, setDisputeCategory] = useState("DELAYED_ORDER");
  const [disputeDesc, setDisputeDesc] = useState("");
  const [disputeResult, setDisputeResult] = useState<{ dispute_id: string; status: string; proposed_resolution: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setErrorMsg(null);
    setStreamStatus("connecting");
    const abort = new AbortController();
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let isTerminal = false;

    const startPollingFallback = () => {
      if (pollTimer || isTerminal || abort.signal.aborted) return;
      const fetchOnce = async () => {
        try {
          const r = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: abort.signal,
          });
          if (!r.ok) return;
          const j = (await r.json()) as { order?: OrderRecord };
          if (j.order) {
            setOrder(j.order);
            const done = j.order.status === "DELIVERED" || j.order.status === "CANCELLED";
            setStreamStatus(done ? "done" : "live");
            if (done) {
              isTerminal = true;
              if (pollTimer) clearInterval(pollTimer);
            }
          }
        } catch {
          // ignore abort
        }
      };
      void fetchOnce();
      pollTimer = setInterval(() => void fetchOnce(), 3000);
    };

    async function connectStream() {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/stream`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream" },
          signal: abort.signal,
        });
        if (!res.ok || !res.body) {
          if (!abort.signal.aborted) {
            startPollingFallback();
          }
          return;
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";
          for (const frame of frames) {
            const evtMatch = frame.match(/^event:\s*(.+)$/m);
            const dataMatch = frame.match(/^data:\s*(.+)$/m);
            if (!evtMatch || !dataMatch) continue;
            const evtName = evtMatch[1].trim();
            if (evtName === "order") {
              const data = JSON.parse(dataMatch[1]) as OrderRecord;
              setOrder(data);
              const doneState = data.status === "DELIVERED" || data.status === "CANCELLED";
              isTerminal = doneState;
              setStreamStatus(doneState ? "done" : "live");
            } else if (evtName === "done") {
              isTerminal = true;
              setStreamStatus("done");
            }
          }
        }
        if (!isTerminal && !abort.signal.aborted) {
          startPollingFallback();
        }
      } catch {
        if (!abort.signal.aborted && !isTerminal) startPollingFallback();
      }
    }

    void connectStream();
    return () => {
      abort.abort();
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [orderId, token]);

  async function submitCancellation() {
    if (!order) return;
    const reason = (customReason.trim() || selectedReason.trim());
    if (reason.length < 3) {
      setErrorMsg("Please select or enter a reason for cancellation.");
      return;
    }
    setCancelling(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason }),
      });
      const json = await res.json();
      if (!res.ok) setErrorMsg(json.message || json.error || "Cancellation rejected.");
      else {
        setOrder(json.order);
        setCancelModalOpen(false);
        setSelectedReason("");
        setCustomReason("");
        onCancelled?.(json.order);
      }
    } finally {
      setCancelling(false);
    }
  }

  if (!order) {
    return (
      <div className="glass-panel p-6 text-center text-sm text-stone-500 dark:text-[#C4B5A8]">
        Loading live order updates...
      </div>
    );
  }

  const currentIdx = ORDER_STAGE_SEQUENCE.indexOf(order.status);
  const isCancelled = order.status === "CANCELLED";

  return (
    <div className="glass-premium overflow-hidden animate-fade-up">
      <div className="bg-gradient-to-r from-[#16131A] via-[#1D1619] to-[#271812] border-b border-white/10 px-5 py-4 text-white flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
              <Radio className={`w-3.5 h-3.5 ${streamStatus === "live" ? "animate-pulse" : ""}`} />
              {streamStatus === "live" ? "Live Updates" : streamStatus === "done" ? "Completed" : streamStatus === "error" ? "Offline" : "Updating"}
            </span>
          </div>
          <h3 className="font-display mt-1 text-base font-bold">{order.restaurant_name}</h3>
        </div>
        <div className="text-right">
          <div className="font-display text-xl font-extrabold">₹{order.total_inr}</div>
          <div className="flex items-center justify-end gap-1 text-xs text-stone-300">
            <Clock className="w-3.5 h-3.5 text-[#FFB347]" />
            {order.status === "DELIVERED"
              ? "Delivered"
              : isCancelled
                ? "Cancelled"
                : `~${order.remaining_eta_mins}m ETA`}
          </div>
        </div>
      </div>

      <div className="p-5 space-y-5">
        {order.tracking && !isCancelled && (
          <LiveDeliveryMap
            restaurantName={order.restaurant_name}
            status={order.status}
            tracking={order.tracking}
          />
        )}

        {isCancelled ? (
          <AllergenWarning message={order.cancel_reason || "Order cancelled prior to dispatch."} />
        ) : (
          <div className="grid grid-cols-5 gap-2">
            {ORDER_STAGE_SEQUENCE.map((stage, idx) => {
              const Icon = STAGE_META[stage].icon;
              const done = idx <= currentIdx;
              const active = idx === currentIdx;
              return (
                <div key={stage} className="flex flex-col items-center text-center gap-1.5">
                  <div
                    className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-all duration-300 ${
                      active
                        ? "bg-gradient-to-br from-[#FF6B35] to-[#FF9F1C] text-white shadow-glow scale-105"
                        : done
                          ? "bg-[#15803D] text-white"
                          : "bg-stone-200/70 dark:bg-white/10 text-stone-400"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span
                    className={`text-[10px] sm:text-[11px] font-semibold leading-tight ${
                      active
                        ? "text-[#C2410C] dark:text-[#FFB347]"
                        : done
                          ? "text-stone-800 dark:text-[#FFF8F0]"
                          : "text-stone-400"
                    }`}
                  >
                    {STAGE_META[stage].label}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap gap-2 text-[11px]">
          <span className="rounded-full bg-white/70 dark:bg-white/10 px-3 py-1">Prep {order.prep_mins}m</span>
          <span className="rounded-full bg-white/70 dark:bg-white/10 px-3 py-1">Delivery {order.travel_mins}m</span>
          {order.weather_buffer_mins > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-500/30 px-3 py-1 text-sky-800 dark:text-sky-200">
              <CloudRain className="w-3 h-3" /> Rain delay +{order.weather_buffer_mins}m
            </span>
          )}
          {order.coupon_code && (order.discount_inr ?? 0) > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/30 px-3 py-1 font-semibold text-emerald-700 dark:text-emerald-300">
              Coupon {order.coupon_code}: −₹{order.discount_inr}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 dark:bg-white/10 border border-stone-200/70 dark:border-white/15 px-3 py-1 font-semibold text-stone-800 dark:text-stone-100">
            {order.payment_method === "UPI" ? (
              <Smartphone className="w-3 h-3 text-[#FF5E2B]" />
            ) : order.payment_method === "CARD" ? (
              <CreditCard className="w-3 h-3 text-sky-500" />
            ) : (
              <Banknote className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
            )}
            {order.payment_method === "UPI"
              ? `UPI${order.payment_upi_id ? ` (${order.payment_upi_id})` : ""} · Paid (Sandbox)`
              : order.payment_method === "CARD"
                ? "Card · Paid (Sandbox)"
                : "Cash on Delivery · Pay at doorstep"}
          </span>
        </div>

        {errorMsg && <AllergenWarning message={errorMsg} />}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200/70 dark:border-white/10 pt-3">
          <div className="text-xs text-stone-600 dark:text-[#C4B5A8]">
            {order.items_snapshot.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
          </div>
          {order.status !== "DELIVERED" && order.status !== "CANCELLED" && (
            <button
              onClick={() => {
                setErrorMsg(null);
                setCancelModalOpen(true);
              }}
              disabled={!order.cancellable || cancelling}
              className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition ${
                order.cancellable
                  ? "bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/40 hover:bg-red-100"
                  : "bg-stone-100 dark:bg-white/5 text-stone-400 cursor-not-allowed"
              }`}
            >
              {cancelling ? "Cancelling..." : order.cancellable ? "Cancel Order" : "Locked (Dispatched)"}
            </button>
          )}
        </div>

        {/* Inline Cancellation Reason Prompt */}
        {cancelModalOpen && order.cancellable && !isCancelled && (
          <div className="rounded-2xl border border-red-300/70 dark:border-red-500/40 bg-red-50/90 dark:bg-red-950/40 p-4 space-y-3 animate-fade-up">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold text-red-900 dark:text-red-200">
                Why are you cancelling this order?
              </h4>
              <button
                type="button"
                aria-label="Close cancellation form"
                onClick={() => setCancelModalOpen(false)}
                className="text-red-700/70 dark:text-red-300/70 hover:text-red-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CANCEL_REASONS.map((r) => {
                const active = selectedReason === r && !customReason.trim();
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setSelectedReason(r);
                      setCustomReason("");
                      setErrorMsg(null);
                    }}
                    className={`rounded-full px-3 py-1.5 text-[11px] font-semibold border transition ${
                      active
                        ? "bg-red-600 text-white border-red-600"
                        : "bg-white/90 dark:bg-white/10 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-white/15 hover:border-red-400"
                    }`}
                  >
                    {r}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={customReason}
              onChange={(e) => {
                setCustomReason(e.target.value);
                setErrorMsg(null);
              }}
              placeholder="Or type another reason..."
              maxLength={200}
              className="w-full rounded-xl border border-red-200 dark:border-red-500/30 bg-white dark:bg-[#1a1214] px-3 py-2 text-xs text-stone-900 dark:text-white placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-red-400/50"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                className="rounded-xl border border-stone-300 dark:border-white/20 px-3.5 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200"
              >
                Keep Order
              </button>
              <button
                type="button"
                disabled={cancelling || (customReason.trim().length < 3 && selectedReason.trim().length < 3)}
                onClick={submitCancellation}
                className="rounded-xl bg-red-600 hover:bg-red-700 text-white px-4 py-2 text-xs font-bold disabled:opacity-40 transition"
              >
                {cancelling ? "Cancelling..." : "Confirm Cancellation"}
              </button>
            </div>
          </div>
        )}

        {order.events && order.events.length > 0 && (
          <div className="rounded-2xl bg-stone-50 dark:bg-white/[0.04] border border-stone-200/80 dark:border-white/10 p-3.5">
            <div className="flex items-center justify-between mb-2">
              <div className="text-[11px] font-semibold text-stone-600 dark:text-[#FFB347]">
                Order Updates
              </div>
              <button
                type="button"
                onClick={() => setDisputeOpen((v) => !v)}
                className="text-[11px] font-semibold text-[#FF5E2B] dark:text-[#FFB84D] hover:underline"
              >
                {disputeOpen ? "Close Help" : "Get Help / Report Issue"}
              </button>
            </div>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {order.events.map((ev) => (
                <div key={ev.id} className="flex items-start gap-2.5 text-xs">
                  <span className="text-stone-400 shrink-0">
                    {new Date(ev.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                  <span className="text-stone-800 dark:text-stone-200">{ev.message}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* GenieDispute — Post-Order Issue Resolution */}
        {disputeOpen && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (disputeDesc.trim().length < 5) return;
              const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/disputes`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({ category: disputeCategory, description: disputeDesc.trim() }),
              });
              const json = await res.json();
              if (res.ok) {
                setDisputeResult(json.dispute);
                setDisputeDesc("");
              } else {
                setErrorMsg(json.message || "Could not submit issue report.");
              }
            }}
            className="rounded-2xl border border-amber-300/60 dark:border-amber-500/30 bg-amber-50/75 dark:bg-amber-950/30 p-3.5 space-y-2.5 text-xs"
          >
            <div className="font-bold text-stone-900 dark:text-white">
              Report an Issue (GenieDispute · Simulated Support)
            </div>
            <select
              value={disputeCategory}
              onChange={(e) => setDisputeCategory(e.target.value)}
              className="w-full rounded-xl border border-stone-200 dark:border-white/15 bg-white dark:bg-[#141114] px-3 py-2 text-xs"
            >
              <option value="MISSING_ITEM">Missing item</option>
              <option value="WRONG_ITEM">Wrong item</option>
              <option value="DAMAGED_PACKAGING">Damaged packaging</option>
              <option value="DELAYED_ORDER">Delayed order</option>
              <option value="CHARGE_ISSUE">Charge discrepancy</option>
              <option value="QUALITY_ISSUE">Quality issue</option>
            </select>
            <input
              value={disputeDesc}
              onChange={(e) => setDisputeDesc(e.target.value)}
              placeholder="Briefly describe what happened..."
              required
              minLength={5}
              className="w-full rounded-xl border border-stone-200 dark:border-white/15 bg-white dark:bg-[#141114] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="btn-gradient rounded-full px-4 py-1.5 text-xs font-bold"
            >
              Submit Issue Report
            </button>
            {disputeResult && (
              <div className="rounded-xl bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 p-2.5 text-[11px]">
                <strong>{disputeResult.dispute_id} ({disputeResult.status}):</strong>{" "}
                {disputeResult.proposed_resolution}
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
