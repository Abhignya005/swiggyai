import type { OrderStatus } from "../types";

export const ORDER_TERMINAL_STATES: ReadonlySet<OrderStatus> = new Set([
  "DELIVERED",
  "CANCELLED",
]);

export const ORDER_CANCELLABLE_STATES: ReadonlySet<OrderStatus> = new Set([
  "PLACED",
  "ACCEPTED",
  "PREPARING",
]);

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PLACED: ["ACCEPTED", "CANCELLED"],
  ACCEPTED: ["PREPARING", "CANCELLED"],
  PREPARING: ["OUT_FOR_DELIVERY", "CANCELLED"],
  OUT_FOR_DELIVERY: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

export function isTerminalOrderStatus(status: OrderStatus): boolean {
  return ORDER_TERMINAL_STATES.has(status);
}

export function isOrderCancellable(status: OrderStatus): boolean {
  return ORDER_CANCELLABLE_STATES.has(status);
}

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  return ALLOWED_ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export function getNextLifecycleStage(status: OrderStatus): OrderStatus | null {
  switch (status) {
    case "PLACED":
      return "ACCEPTED";
    case "ACCEPTED":
      return "PREPARING";
    case "PREPARING":
      return "OUT_FOR_DELIVERY";
    case "OUT_FOR_DELIVERY":
      return "DELIVERED";
    default:
      return null;
  }
}

export function assertValidOrderTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransitionOrder(from, to)) {
    throw new Error(`INVALID_ORDER_TRANSITION: cannot transition order from ${from} to ${to}.`);
  }
}

