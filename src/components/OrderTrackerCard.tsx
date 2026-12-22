"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChefHat,
  Clock,
  CloudRain,
  PackageCheck,
  Radio,
  ShieldAlert,
  Truck,
  XCircle,
} from "lucide-react";
import { ORDER_STAGE_SEQUENCE, type OrderRecord, type OrderStatus } from "@/lib/types";

const STAGE_META: Record<
  OrderStatus,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  PLACED: { label: "Placed", icon: PackageCheck },
  ACCEPTED: { label: "Accepted", icon: CheckCircle2 },
  PREPARING: { label: "Preparing", icon: ChefHat },
  OUT_FOR_DELIVERY: { label: "Out for Delivery", icon: Truck },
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

    // Use fetch() SSE with Authorization: Bearer header so tokens never leak in URLs/logs
    async function connectStream() {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/stream`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "text/event-stream",
          },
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
              setStreamStatus(
                data.status === "DELIVERED" || data.status === "CANCELLED" ? "done" : "live"
              );
            } else if (evtName === "done") {
              setStreamStatus("done");
            }
          }
        }
      } catch {
        if (!abort.signal.aborted) {
          setStreamStatus((prev) => (prev === "done" ? "done" : "error"));
        }
      }
    }

    void connectStream();

    return () => {
      abort.abort();
    };
  }, [orderId, token]);

  async function handleCancel() {
    if (!order) return;
    setCancelling(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/cancel`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reason: "Cancelled by user from live SSE tracker" }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.message || json.error || "Cancellation rejected by kernel.");
      } else {
        setOrder(json.order);
        onCancelled?.(json.order);
      }
    } finally {
      setCancelling(false);
    }
  }

  if (!order) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        Connecting to SSE order stream for <code className="font-mono">{orderId}</code>...
      </div>
    );
  }

  const currentIdx = ORDER_STAGE_SEQUENCE.indexOf(order.status);
  const isCancelled = order.status === "CANCELLED";

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="bg-slate-900 px-5 py-4 text-white flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs bg-slate-800 px-2 py-0.5 rounded text-saffron-400">
              {order.id}
            </span>
            <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-emerald-400">
              <Radio
                className={`w-3.5 h-3.5 ${streamStatus === "live" ? "animate-pulse" : ""}`}
              />
              {streamStatus === "live"
                ? "SSE Live"
                : streamStatus === "done"
                  ? "Stream Complete"
                  : streamStatus === "error"
                    ? "Reconnecting"
                    : "Connecting"}
            </span>
          </div>
          <h3 className="mt-1 text-base font-semibold">{order.restaurant_name}</h3>
        </div>
        <div className="text-right">
          <div className="text-lg font-bold text-white">₹{order.total_inr}</div>
          <div className="flex items-center justify-end gap-1.5 text-xs text-slate-300">
            <Clock className="w-3.5 h-3.5 text-saffron-400" />
            {order.status === "DELIVERED"
              ? "Delivered"
              : isCancelled
                ? "Cancelled"
                : `~${order.remaining_eta_mins}m ETA`}
          </div>
        </div>
      </div>

      <div className="p-5 space-y-5">
        {/* Progress stepper */}
        {isCancelled ? (
          <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <XCircle className="w-5 h-5 shrink-0 text-red-600" />
            <div>
              <div className="font-semibold">Order Cancelled Prior to Dispatch</div>
              <div className="text-xs text-red-700 mt-0.5">
                {order.cancel_reason || "Cancelled by customer"}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-5 gap-2">
            {ORDER_STAGE_SEQUENCE.map((stage, idx) => {
              const Icon = STAGE_META[stage].icon;
              const done = idx <= currentIdx;
              const active = idx === currentIdx;
              return (
                <div key={stage} className="flex flex-col items-center text-center gap-1.5">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all ${
                      active
                        ? "border-saffron-500 bg-saffron-500 text-white shadow-md shadow-saffron-200"
                        : done
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-400"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span
                    className={`text-[11px] font-medium leading-tight ${
                      active
                        ? "text-saffron-600"
                        : done
                          ? "text-slate-800"
                          : "text-slate-400"
                    }`}
                  >
                    {STAGE_META[stage].label}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* ETA Breakdown + Security Badges */}
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
            Prep: <strong>{order.prep_mins}m</strong>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
            Travel: <strong>{order.travel_mins}m</strong>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-1 text-sky-800">
            <CloudRain className="w-3 h-3" />
            {order.weather_condition} (+{order.weather_buffer_mins}m)
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-emerald-800 font-mono">
            sha256:{order.cart_hash.slice(0, 10)}
          </span>
          {order.requires_high_value_confirm && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-amber-800">
              High-Value Step-Up Verified
            </span>
          )}
        </div>

        {/* Cancel control */}
        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-100 pt-3">
          <div className="text-xs text-slate-500">
            Items: {order.items_snapshot.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
          </div>
          {order.status !== "DELIVERED" && order.status !== "CANCELLED" && (
            <button
              onClick={handleCancel}
              disabled={!order.cancellable || cancelling}
              className={`shrink-0 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                order.cancellable
                  ? "bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
                  : "bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed"
              }`}
            >
              {cancelling
                ? "Cancelling..."
                : order.cancellable
                  ? "Cancel Order"
                  : "Locked (Dispatched)"}
            </button>
          )}
        </div>

        {/* Immutable Audit Log */}
        {order.events && order.events.length > 0 && (
          <div className="rounded-xl bg-slate-950 p-3.5 text-slate-200">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Immutable Audit Trail (`order_events`)
            </div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto dark-scroll pr-1">
              {order.events.map((ev) => (
                <div key={ev.id} className="flex items-start gap-2 text-[11px] font-mono">
                  <span className="text-slate-500 shrink-0">
                    {new Date(ev.created_at).toLocaleTimeString()}
                  </span>
                  <span className="text-saffron-400 shrink-0">[{ev.to_status}]</span>
                  <span className="text-slate-300">{ev.message}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

