import crypto from "node:crypto";
import type { OrderEventRecord, OrderStatus, OrderTrackingTelemetry } from "../types";

const CITY_ANCHORS: Record<string, { lat: number; lng: number; plate: string }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946, plate: "KA-01" },
  Mumbai: { lat: 19.076, lng: 72.8777, plate: "MH-01" },
  Delhi: { lat: 28.6139, lng: 77.209, plate: "DL-03" },
  Hyderabad: { lat: 17.385, lng: 78.4867, plate: "TS-09" },
  Pune: { lat: 18.5204, lng: 73.8567, plate: "MH-12" },
  Chennai: { lat: 13.0827, lng: 80.2707, plate: "TN-01" },
};

const RIDER_POOL = [
  "Rohan K.",
  "Ananya S.",
  "Karthik R.",
  "Vikram M.",
  "Priya N.",
  "Suresh P.",
  "Arjun D.",
  "Meera V.",
];

function seedBytes(orderId: string): Buffer {
  return crypto.createHash("sha256").update(`twiggy-track:${orderId}`).digest();
}

function roundCoord(val: number): number {
  return Number(val.toFixed(5));
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Generates deterministic simulated live delivery telemetry (rider pin, route curve,
 * distance remaining, and progress percentage) anchored to the order's city and real
 * persisted transition timestamps (`next_transition_at`).
 *
 * Explicitly tagged `simulated: true` — no real courier GPS is claimed.
 */
export function buildOrderTrackingTelemetry(input: {
  orderId: string;
  status: OrderStatus;
  placedAt: string;
  nextTransitionAt?: string | null;
  events: OrderEventRecord[];
  city?: string | null;
  area?: string | null;
  distanceKm?: number | null;
  deliveryAddress?: string | null;
}): OrderTrackingTelemetry {
  const bytes = seedBytes(input.orderId);
  const city = input.city && CITY_ANCHORS[input.city] ? input.city : "Bengaluru";
  const anchor = CITY_ANCHORS[city];
  const area = input.area?.trim() || "City Center";
  const totalDistKm = Number(clamp(Number(input.distanceKm ?? 3.2), 0.8, 12).toFixed(1));

  // Deterministic angle & offset around city anchor
  const restOffsetLat = ((bytes[0] / 255) - 0.5) * 0.03;
  const restOffsetLng = ((bytes[1] / 255) - 0.5) * 0.03;
  const headingRad = (bytes[2] / 255) * Math.PI * 2;
  const latDelta = Math.cos(headingRad) * (totalDistKm / 111);
  const lngDelta = Math.sin(headingRad) * (totalDistKm / (111 * Math.cos((anchor.lat * Math.PI) / 180)));

  const restaurant_coords = {
    lat: roundCoord(anchor.lat + restOffsetLat),
    lng: roundCoord(anchor.lng + restOffsetLng),
  };
  const customer_coords = {
    lat: roundCoord(restaurant_coords.lat + latDelta),
    lng: roundCoord(restaurant_coords.lng + lngDelta),
  };

  // Build deterministic curved SVG route in 0..100 viewport space
  const flipCurve = bytes[3] % 2 === 0 ? 1 : -1;
  const curveOffset = (10 + (bytes[4] % 10)) * flipCurve;
  const start = { x: 14, y: bytes[5] % 2 === 0 ? 72 : 28 };
  const end = { x: 86, y: start.y === 72 ? 28 : 72 };
  const ctrl = {
    x: 50 + (bytes[6] % 12) - 6,
    y: clamp(50 + curveOffset, 12, 88),
  };

  const route_points: Array<{ x: number; y: number }> = [];
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    route_points.push({
      x: Number((inv * inv * start.x + 2 * inv * t * ctrl.x + t * t * end.x).toFixed(2)),
      y: Number((inv * inv * start.y + 2 * inv * t * ctrl.y + t * t * end.y).toFixed(2)),
    });
  }

  // Compute time-interpolated progress synced to actual persisted stage timing
  const nowMs = Date.now();
  const stageEvent = [...input.events].reverse().find((e) => e.to_status === input.status);
  const stageStartedAt = stageEvent?.created_at ?? input.placedAt;
  const stageEndsAt = input.nextTransitionAt ?? null;

  const startMs = Date.parse(stageStartedAt);
  const endMs = stageEndsAt ? Date.parse(stageEndsAt) : NaN;
  const stageFraction =
    Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs
      ? clamp((nowMs - startMs) / (endMs - startMs), 0, 1)
      : 0.5;

  let progressPct = 0;
  let statusLabel = "Order placed — confirming with restaurant";
  let assignRider = false;

  switch (input.status) {
    case "PLACED":
      progressPct = 0;
      statusLabel = "Order placed — waiting for restaurant confirmation";
      break;
    case "ACCEPTED":
      progressPct = Math.round(4 + stageFraction * 4);
      statusLabel = "Restaurant accepted — assigning a delivery partner";
      assignRider = true;
      break;
    case "PREPARING":
      progressPct = Math.round(8 + stageFraction * 8);
      statusLabel = "Being prepared — delivery partner is at the restaurant";
      assignRider = true;
      break;
    case "OUT_FOR_DELIVERY":
      progressPct = Math.round(20 + stageFraction * 76);
      statusLabel = "On the way — delivery partner heading to your location";
      assignRider = true;
      break;
    case "DELIVERED":
      progressPct = 100;
      statusLabel = "Delivered at your doorstep";
      assignRider = true;
      break;
    case "CANCELLED":
      progressPct = 0;
      statusLabel = "Order cancelled before dispatch";
      break;
  }

  const routeT =
    input.status === "OUT_FOR_DELIVERY"
      ? clamp((progressPct - 16) / 84, 0, 1)
      : input.status === "DELIVERED"
        ? 1
        : 0;

  const rider_coords = {
    lat: roundCoord(lerp(restaurant_coords.lat, customer_coords.lat, routeT)),
    lng: roundCoord(lerp(restaurant_coords.lng, customer_coords.lng, routeT)),
  };

  const distanceRemainingKm =
    input.status === "DELIVERED"
      ? 0
      : input.status === "OUT_FOR_DELIVERY"
        ? Number(Math.max(0.1, totalDistKm * (1 - routeT)).toFixed(1))
        : totalDistKm;

  const rider = assignRider
    ? {
        name: RIDER_POOL[bytes[7] % RIDER_POOL.length],
        vehicle: `${anchor.plate}-EV-${String(1000 + ((bytes[8] << 8) | bytes[9]) % 8999)}`,
        rating: Number((4.5 + (bytes[10] % 5) * 0.1).toFixed(1)),
        phone_masked: `+91 ••••• ${String(1000 + ((bytes[11] << 8) | bytes[12]) % 8999)}`,
      }
    : null;

  return {
    simulated: true,
    city,
    area,
    delivery_label: input.deliveryAddress?.trim() || `${city} Delivery Address`,
    progress_pct: progressPct,
    distance_total_km: totalDistKm,
    distance_remaining_km: distanceRemainingKm,
    stage_started_at: stageStartedAt,
    stage_ends_at: stageEndsAt,
    status_label: statusLabel,
    rider,
    restaurant_coords,
    customer_coords,
    rider_coords,
    route_points,
  };
}
