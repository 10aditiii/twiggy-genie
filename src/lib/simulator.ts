// Order status simulator: no background jobs. Status is a pure function of
// "how many minutes since the order was placed", computed whenever someone asks.
//
//   0 .. 1 min                      PLACED            (restaurant hasn't seen it yet)
//   1 .. 2 min                      ACCEPTED
//   2 .. 2+prep                     PREPARING
//   2+prep .. 2+prep+travel         OUT_FOR_DELIVERY
//   after that                      DELIVERED
//
// SIM_SPEED (env) speeds the clock up for demos: 10 means 1 real minute = 10 simulated.

export const STATUSES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
export type OrderStatus = (typeof STATUSES)[number] | "CANCELLED";

const ACCEPT_AT = 1;
const PREP_START = 2;

export function simSpeed(): number {
  const n = Number(process.env.SIM_SPEED ?? "1");
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export type Timeline = { status: OrderStatus; atMinute: number }[];

export function timeline(prepMinutes: number, travelMinutes: number): Timeline {
  return [
    { status: "PLACED", atMinute: 0 },
    { status: "ACCEPTED", atMinute: ACCEPT_AT },
    { status: "PREPARING", atMinute: PREP_START },
    { status: "OUT_FOR_DELIVERY", atMinute: PREP_START + prepMinutes },
    { status: "DELIVERED", atMinute: PREP_START + prepMinutes + travelMinutes },
  ];
}

export function computeStatus(o: {
  placedAt: Date;
  cancelledAt: Date | null;
  prepMinutes: number;
  travelMinutes: number;
  now?: Date;
  speed?: number;
}): { status: OrderStatus; elapsedMinutes: number; minutesToDelivery: number } {
  const now = o.now ?? new Date();
  const speed = o.speed ?? simSpeed();
  const elapsed = ((now.getTime() - o.placedAt.getTime()) / 60000) * speed;
  const tl = timeline(o.prepMinutes, o.travelMinutes);
  const deliverAt = tl[tl.length - 1].atMinute;
  if (o.cancelledAt) return { status: "CANCELLED", elapsedMinutes: elapsed, minutesToDelivery: 0 };
  let status: OrderStatus = "PLACED";
  for (const step of tl) if (elapsed >= step.atMinute) status = step.status;
  return { status, elapsedMinutes: elapsed, minutesToDelivery: Math.max(0, Math.ceil(deliverAt - elapsed)) };
}

/** Cancel rules per state. Once the kitchen starts cooking, the order can't be cancelled. */
export function canCancel(status: OrderStatus): { ok: boolean; reason: string } {
  switch (status) {
    case "PLACED":
    case "ACCEPTED":
      return { ok: true, reason: "Order not yet being prepared; full refund." };
    case "PREPARING":
      return { ok: false, reason: "The restaurant is already preparing this order, so it can no longer be cancelled." };
    case "OUT_FOR_DELIVERY":
      return { ok: false, reason: "The order is out for delivery and cannot be cancelled." };
    case "DELIVERED":
      return { ok: false, reason: "The order was already delivered." };
    case "CANCELLED":
      return { ok: false, reason: "The order is already cancelled." };
  }
}
