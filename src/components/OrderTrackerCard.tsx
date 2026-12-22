"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChefHat,
  Clock,
  CloudRain,
  PackageCheck,
  Radio,
  Truck,
  XCircle,
} from "lucide-react";
import { ORDER_STAGE_SEQUENCE, type OrderRecord, type OrderStatus } from "@/lib/types";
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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setErrorMsg(null);
    setStreamStatus("connecting");
    const abort = new AbortController();

    async function connectStream() {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/stream`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream" },
          signal: abort.signal,
        });
        if (!res.ok || !res.body) {
          if (!abort.signal.aborted) {
            setStreamStatus("error");
            setErrorMsg("Unable to open live SSE stream.");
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
              setStreamStatus(data.status === "DELIVERED" || data.status === "CANCELLED" ? "done" : "live");
            } else if (evtName === "done") {
              setStreamStatus("done");
            }
          }
        }
      } catch {
        if (!abort.signal.aborted) setStreamStatus((p) => (p === "done" ? "done" : "error"));
      }
    }

    void connectStream();
    return () => abort.abort();
  }, [orderId, token]);

  async function handleCancel() {
    if (!order) return;
    setCancelling(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason: "Cancelled by customer from live tracker" }),
      });
      const json = await res.json();
      if (!res.ok) setErrorMsg(json.message || json.error || "Cancellation rejected.");
      else {
        setOrder(json.order);
        onCancelled?.(json.order);
      }
    } finally {
      setCancelling(false);
    }
  }

  if (!order) {
    return (
      <div className="glass-panel p-6 text-center text-sm text-stone-500 dark:text-[#C4B5A8]">
        Connecting to SSE order stream for <code className="font-mono">{orderId}</code>...
      </div>
    );
  }

  const currentIdx = ORDER_STAGE_SEQUENCE.indexOf(order.status);
  const isCancelled = order.status === "CANCELLED";

  return (
    <div className="glass-premium overflow-hidden animate-fade-up">
      <div className="bg-gradient-to-r from-[#211916] to-[#382A24] px-5 py-4 text-white flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-xs bg-white/10 px-2.5 py-0.5 rounded-full text-[#FFB347]">
              {order.id}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
              <Radio className={`w-3.5 h-3.5 ${streamStatus === "live" ? "animate-pulse" : ""}`} />
              {streamStatus === "live" ? "SSE Live · Simulated Progression" : streamStatus}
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
        {isCancelled ? (
          <AllergenWarning code="CANCELLED" message={order.cancel_reason || "Cancelled prior to dispatch."} />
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
          <span className="rounded-full bg-white/70 dark:bg-white/10 px-3 py-1">Travel {order.travel_mins}m</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-500/30 px-3 py-1 text-sky-800 dark:text-sky-200">
            <CloudRain className="w-3 h-3" /> {order.weather_condition} (+{order.weather_buffer_mins}m)
          </span>
          <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/30 px-3 py-1 font-mono text-[#15803D] dark:text-emerald-300">
            sha256:{order.cart_hash.slice(0, 10)}
          </span>
        </div>

        {errorMsg && <AllergenWarning message={errorMsg} />}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200/70 dark:border-white/10 pt-3">
          <div className="text-xs text-stone-600 dark:text-[#C4B5A8]">
            {order.items_snapshot.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
          </div>
          {order.status !== "DELIVERED" && order.status !== "CANCELLED" && (
            <button
              onClick={handleCancel}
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

        {order.events && order.events.length > 0 && (
          <div className="glass-dark p-3.5 text-stone-200">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#FFB347] mb-2">
              Immutable Audit Trail
            </div>
            <div className="space-y-1.5 max-h-36 overflow-y-auto dark-scroll">
              {order.events.map((ev) => (
                <div key={ev.id} className="flex items-start gap-2 text-[11px] font-mono">
                  <span className="text-stone-400 shrink-0">
                    {new Date(ev.created_at).toLocaleTimeString()}
                  </span>
                  <span className="text-[#FF9F1C] shrink-0">[{ev.to_status}]</span>
                  <span className="text-stone-200">{ev.message}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
