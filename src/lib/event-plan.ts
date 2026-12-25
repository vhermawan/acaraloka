import { APP_NAME } from "@/lib/brand";
import { LEGAL_OPERATOR } from "@/lib/legal";

export const EVENT_PLANS = {
  FREE: { label: "Gratis", maxParticipants: 50, price: 0 },
  STANDARD: { label: "Paket 300", maxParticipants: 300, price: 149_000 },
  LARGE: { label: "Paket 1.000", maxParticipants: 1_000, price: 349_000 },
} as const;

export type EventPlanKey = keyof typeof EVENT_PLANS;

export const EVENT_PLAN_KEYS = Object.keys(EVENT_PLANS) as EventPlanKey[];

export function isEventPlan(value: string): value is EventPlanKey {
  return Object.hasOwn(EVENT_PLANS, value);
}

/** Sisa peserta yang masih bisa mendaftar di paket ini, lintas semua jenis tiket. */
export function planSeatsLeft(plan: EventPlanKey, reserved: number): number {
  return Math.max(EVENT_PLANS[plan].maxParticipants - reserved, 0);
}

export function totalReserved(tickets: { reservedCount: number }[]): number {
  return tickets.reduce((sum, ticket) => sum + ticket.reservedCount, 0);
}

export function upgradeOptions(plan: EventPlanKey): EventPlanKey[] {
  return EVENT_PLAN_KEYS.filter((key) => EVENT_PLANS[key].maxParticipants > EVENT_PLANS[plan].maxParticipants);
}

export function planUpgradeUrl(plan: EventPlanKey, event: { id: string; title: string }): string {
  const phone = LEGAL_OPERATOR.phone.replace(/\D/g, "").replace(/^0/, "62");
  const message = `Halo ${APP_NAME}, saya mau mengaktifkan ${EVENT_PLANS[plan].label} untuk acara "${event.title}" (ID: ${event.id}).`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
