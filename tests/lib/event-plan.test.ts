import { describe, expect, it } from "vitest";

import { isEventPlan, planSeatsLeft, planUpgradeUrl, totalReserved, upgradeOptions } from "@/lib/event-plan";

describe("event plans", () => {
  it("counts seats left and never goes below zero", () => {
    expect(planSeatsLeft("FREE", 49)).toBe(1);
    expect(planSeatsLeft("FREE", 50)).toBe(0);
    expect(planSeatsLeft("FREE", 80)).toBe(0);
    expect(planSeatsLeft("STANDARD", 50)).toBe(250);
  });

  it("sums reservations across ticket types", () => {
    expect(totalReserved([{ reservedCount: 20 }, { reservedCount: 5 }])).toBe(25);
    expect(totalReserved([])).toBe(0);
  });

  it("only offers larger plans", () => {
    expect(upgradeOptions("FREE")).toEqual(["STANDARD", "LARGE"]);
    expect(upgradeOptions("STANDARD")).toEqual(["LARGE"]);
    expect(upgradeOptions("LARGE")).toEqual([]);
  });

  it("rejects unknown plans", () => {
    expect(isEventPlan("STANDARD")).toBe(true);
    expect(isEventPlan("toString")).toBe(false);
  });

  it("builds a WhatsApp link with the event reference", () => {
    const url = new URL(planUpgradeUrl("STANDARD", { id: "e1", title: "Seminar A & B" }));
    expect(url.origin + url.pathname).toMatch(/^https:\/\/wa\.me\/62\d+$/);
    expect(url.searchParams.get("text")).toContain('Paket 300 untuk acara "Seminar A & B" (ID: e1)');
  });
});
