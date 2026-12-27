"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Bike, Home, MapPin, Phone, Star, Store } from "lucide-react";
import type { OrderStatus, OrderTrackingTelemetry } from "@/lib/types";

function interpolatePoint(
  points: Array<{ x: number; y: number }>,
  t: number
): { x: number; y: number } {
  if (points.length === 0) return { x: 50, y: 50 };
  if (points.length === 1) return points[0];
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (points.length - 1);
  const idx = Math.floor(scaled);
  const nextIdx = Math.min(points.length - 1, idx + 1);
  const frac = scaled - idx;
  return {
    x: points[idx].x + (points[nextIdx].x - points[idx].x) * frac,
    y: points[idx].y + (points[nextIdx].y - points[idx].y) * frac,
  };
}

function buildPolylinePath(points: Array<{ x: number; y: number }>, maxIndex?: number): string {
  const slice = maxIndex === undefined ? points : points.slice(0, maxIndex + 1);
  if (slice.length === 0) return "";
  return slice.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
}

export function LiveDeliveryMap({
  restaurantName,
  status,
  tracking,
}: {
  restaurantName: string;
  status: OrderStatus;
  tracking: OrderTrackingTelemetry;
}) {
  // Smooth client-side glide between 2.5s SSE ticks during OUT_FOR_DELIVERY
  const [liveProgress, setLiveProgress] = useState(tracking.progress_pct);

  useEffect(() => {
    setLiveProgress(tracking.progress_pct);
  }, [tracking.progress_pct]);

  useEffect(() => {
    if (status !== "OUT_FOR_DELIVERY" || !tracking.stage_started_at || !tracking.stage_ends_at) {
      return;
    }
    const startMs = Date.parse(tracking.stage_started_at);
    const endMs = Date.parse(tracking.stage_ends_at);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return;

    const tick = () => {
      const frac = Math.max(0, Math.min(1, (Date.now() - startMs) / (endMs - startMs)));
      setLiveProgress(Math.round(20 + frac * 76));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [status, tracking.stage_started_at, tracking.stage_ends_at]);

  // Remap backend 0..100 coordinates into a clean 100x56 landscape SVG box
  const mappedPoints = useMemo(
    () =>
      tracking.route_points.map((p) => ({
        x: p.x,
        y: Number((10 + (p.y / 100) * 38).toFixed(2)),
      })),
    [tracking.route_points]
  );

  const routeT =
    status === "DELIVERED"
      ? 1
      : status === "OUT_FOR_DELIVERY"
        ? Math.max(0, Math.min(1, (liveProgress - 16) / 84))
        : 0;

  const startPt = mappedPoints[0] ?? { x: 14, y: 40 };
  const endPt = mappedPoints[mappedPoints.length - 1] ?? { x: 86, y: 18 };
  const riderPt = interpolatePoint(mappedPoints, routeT);
  const completedIdx = Math.floor(routeT * (mappedPoints.length - 1));
  const fullPath = buildPolylinePath(mappedPoints);
  const completedPath = useMemo(() => {
    const base = mappedPoints.slice(0, completedIdx + 1);
    base.push(riderPt);
    return buildPolylinePath(base);
  }, [mappedPoints, completedIdx, riderPt]);

  const remainingKm =
    status === "DELIVERED"
      ? 0
      : status === "OUT_FOR_DELIVERY"
        ? Math.max(0.1, Number((tracking.distance_total_km * (1 - routeT)).toFixed(1)))
        : tracking.distance_total_km;

  const initials = tracking.rider?.name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2);

  return (
    <div className="rounded-2xl overflow-hidden border border-stone-200/80 dark:border-white/12 bg-[#F8F3EC] dark:bg-[#131117]">
      {/* Interactive Route Canvas */}
      <div className="relative w-full aspect-[16/9] max-h-[260px] overflow-hidden">
        <svg
          viewBox="0 0 100 56"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 w-full h-full"
          aria-label={`Simulated delivery map from ${restaurantName} to ${tracking.delivery_label}`}
        >
          <defs>
            <linearGradient id="tgRouteGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FF6B35" />
              <stop offset="100%" stopColor="#FF9F1C" />
            </linearGradient>
            <radialGradient id="tgRiderGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FF6B35" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#FF6B35" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Subtle parks & blocks */}
          <rect x="6" y="6" width="18" height="12" rx="3" className="fill-emerald-200/45 dark:fill-emerald-900/25" />
          <rect x="68" y="34" width="24" height="16" rx="4" className="fill-emerald-200/35 dark:fill-emerald-900/20" />
          <rect x="34" y="8" width="22" height="10" rx="2.5" className="fill-stone-200/55 dark:fill-white/[0.04]" />
          <rect x="28" y="36" width="24" height="14" rx="2.5" className="fill-stone-200/45 dark:fill-white/[0.03]" />

          {/* Road grid lines */}
          {[12, 24, 36, 48].map((y) => (
            <line
              key={`h-${y}`}
              x1="0"
              y1={y}
              x2="100"
              y2={y}
              strokeWidth="0.45"
              className="stroke-stone-300/65 dark:stroke-white/10"
            />
          ))}
          {[14, 30, 46, 62, 78, 92].map((x) => (
            <line
              key={`v-${x}`}
              x1={x}
              y1="0"
              x2={x}
              y2="56"
              strokeWidth="0.45"
              className="stroke-stone-300/65 dark:stroke-white/10"
            />
          ))}

          {/* Diagonal arterial road accent */}
          <path
            d="M 0 50 Q 45 25 100 10"
            fill="none"
            strokeWidth="1.2"
            className="stroke-white/80 dark:stroke-white/[0.07]"
          />

          {/* Remaining route (dashed) */}
          <path
            d={fullPath}
            fill="none"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeDasharray="2.2 2"
            className="stroke-stone-400/80 dark:stroke-stone-500/70"
          />

          {/* Completed route (glowing orange) */}
          {status !== "CANCELLED" && routeT > 0 && (
            <path
              d={completedPath}
              fill="none"
              stroke="url(#tgRouteGrad)"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Rider ambient halo */}
          {status !== "CANCELLED" && (
            <circle
              cx={riderPt.x}
              cy={riderPt.y}
              r="7.5"
              fill="url(#tgRiderGlow)"
              className="transition-all duration-700 ease-linear"
            />
          )}
        </svg>

        {/* Restaurant pin */}
        <div
          style={{ left: `${startPt.x}%`, top: `${(startPt.y / 56) * 100}%` }}
          className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
        >
          <div className="w-8 h-8 rounded-full bg-white dark:bg-[#2D201B] border-2 border-[#FF9F1C] shadow-lg flex items-center justify-center">
            <Store className="w-4 h-4 text-[#C2410C] dark:text-[#FFB347]" />
          </div>
          <span className="mt-1 rounded-md bg-white/90 dark:bg-[#211916]/90 px-1.5 py-0.5 text-[9px] font-semibold text-stone-800 dark:text-stone-100 shadow max-w-[96px] truncate">
            {restaurantName}
          </span>
        </div>

        {/* Customer Home pin */}
        <div
          style={{ left: `${endPt.x}%`, top: `${(endPt.y / 56) * 100}%` }}
          className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
        >
          <div className="w-8 h-8 rounded-full bg-emerald-600 border-2 border-white dark:border-[#211916] shadow-lg flex items-center justify-center">
            <Home className="w-4 h-4 text-white" />
          </div>
          <span className="mt-1 rounded-md bg-white/90 dark:bg-[#211916]/90 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700 dark:text-emerald-300 shadow max-w-[96px] truncate">
            You
          </span>
        </div>

        {/* Moving Rider Pin */}
        {status !== "CANCELLED" && status !== "PLACED" && (
          <div
            style={{
              left: `${riderPt.x}%`,
              top: `${(riderPt.y / 56) * 100}%`,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-1000 ease-linear z-10"
          >
            {status === "OUT_FOR_DELIVERY" && (
              <span className="absolute inset-0 -m-1.5 rounded-full bg-[#FF6B35]/35 animate-ping" />
            )}
            <div className="relative w-9 h-9 rounded-full bg-gradient-to-br from-[#FF6B35] to-[#FF9F1C] border-2 border-white shadow-xl flex items-center justify-center text-white">
              <Bike className="w-4 h-4" />
            </div>
          </div>
        )}

        {/* Top-left city & distance chip */}
        <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/90 dark:bg-[#211916]/90 backdrop-blur px-2.5 py-1 text-[10px] font-semibold text-stone-800 dark:text-stone-100 shadow border border-stone-200/70 dark:border-white/10">
          <MapPin className="w-3 h-3 text-[#FF6B35]" />
          <span>
            {tracking.area}, {tracking.city}
          </span>
          <span className="text-stone-400">·</span>
          <span className="text-[#C2410C] dark:text-[#FFB347]">
            {status === "DELIVERED" ? "Arrived" : `${remainingKm} km away`}
          </span>
        </div>

        {/* Top-right honest simulation badge */}
        <div className="absolute top-2.5 right-2.5 rounded-full bg-stone-900/75 text-white/90 backdrop-blur px-2.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide">
          Simulated Live Map
        </div>

        {/* Bottom route progress bar */}
        <div className="absolute inset-x-3 bottom-2.5 rounded-full bg-white/85 dark:bg-[#211916]/85 backdrop-blur px-2.5 py-1.5 flex items-center gap-2 shadow border border-stone-200/70 dark:border-white/10">
          <div className="flex-1 h-1.5 rounded-full bg-stone-200 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FF6B35] to-[#FF9F1C] transition-all duration-1000 ease-linear"
              style={{ width: `${status === "DELIVERED" ? 100 : status === "CANCELLED" ? 0 : liveProgress}%` }}
            />
          </div>
          <span className="text-[10px] font-semibold text-stone-700 dark:text-stone-200 shrink-0">
            {status === "DELIVERED" ? 100 : status === "CANCELLED" ? 0 : liveProgress}%
          </span>
        </div>
      </div>

      {/* Rider & Delivery Address Strip */}
      <div className="px-4 py-3 space-y-2 bg-white/80 dark:bg-[#19161D] border-t border-stone-200/70 dark:border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {tracking.rider ? (
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#FF6B35] to-[#FF9F1C] text-white text-[11px] font-bold flex items-center justify-center shadow">
                {initials}
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-stone-900 dark:text-[#FFF8F0]">
                  <span>{tracking.rider.name}</span>
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                    <Star className="w-2.5 h-2.5 fill-current" />
                    {tracking.rider.rating}
                  </span>
                </div>
                <div className="text-[10px] text-stone-500 dark:text-[#C4B5A8]">
                  {tracking.status_label} · {tracking.rider.vehicle}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-stone-600 dark:text-[#C4B5A8]">{tracking.status_label}</div>
          )}

          {tracking.rider && status !== "DELIVERED" && status !== "CANCELLED" && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-white/15 px-2.5 py-1 text-[10px] font-semibold text-stone-600 dark:text-stone-300">
              <Phone className="w-3 h-3 text-[#FF6B35]" />
              {tracking.rider.phone_masked}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-stone-600 dark:text-[#C4B5A8] pt-1.5 border-t border-stone-200/60 dark:border-white/10">
          <Home className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="font-semibold text-stone-700 dark:text-stone-200 shrink-0">Delivering to:</span>
          <span className="truncate">{tracking.delivery_label}</span>
        </div>
      </div>
    </div>
  );
}

