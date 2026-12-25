import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireEventOwner: vi.fn(),
  createTicket: vi.fn(),
  findTicket: vi.fn(),
  updateTickets: vi.fn(),
  countRegistrations: vi.fn(),
  enqueueEmails: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", async () => (await import("../mocks/next-navigation")).nextNavigationMock);
vi.mock("@/server/error-log", () => ({ recordError: vi.fn(async () => undefined) }));
vi.mock("@/server/authz", () => ({ requireEventOwner: mocks.requireEventOwner }));
vi.mock("@/server/email-outbox", () => ({ enqueueEmails: mocks.enqueueEmails }));
vi.mock("@/server/db", () => ({
  prisma: {
    ticketType: { create: mocks.createTicket, findFirst: mocks.findTicket, updateMany: mocks.updateTickets },
    registration: { count: mocks.countRegistrations },
  },
}));

const { createTicketType, updateTicketType } = await import("@/actions/event-tickets");
const { getPublishIssues } = await import("@/lib/event-publish");
const { PAID_TICKETS_UNAVAILABLE } = await import("@/lib/paid-tickets");
const { createRegistration } = await import("@/server/registration");

const now = new Date("2026-10-01T00:00:00Z");
const startAt = new Date("2026-11-01T02:00:00Z");
const endAt = new Date("2026-11-01T05:00:00Z");
const paymentSetup = { paymentInstructions: "BCA 123", paymentWindowHours: 24 };

function form(price: string) {
  const data = new FormData();
  data.set("name", "Reguler");
  data.set("quota", "50");
  data.set("price", price);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "PUBLISHED", ...paymentSetup } });
});

describe("organizer side while paid tickets are closed", () => {
  it("refuses to create a paid ticket even with payment setup", async () => {
    const result = await createTicketType("e1", {}, form("50000"));
    expect(result.errors?.price).toEqual([PAID_TICKETS_UNAVAILABLE]);
    expect(mocks.createTicket).not.toHaveBeenCalled();
  });

  it("still creates free tickets", async () => {
    expect((await createTicketType("e1", {}, form("0"))).savedAt).toBeDefined();
  });

  it("refuses to change a free ticket into a paid one", async () => {
    mocks.findTicket.mockResolvedValue({ id: "t1", reservedCount: 0, price: 0 });
    const result = await updateTicketType("e1", "t1", {}, form("50000"));
    expect(result.errors?.price).toEqual([PAID_TICKETS_UNAVAILABLE]);
    expect(mocks.updateTickets).not.toHaveBeenCalled();
  });

  it("lets an existing paid ticket become free", async () => {
    mocks.findTicket.mockResolvedValue({ id: "t1", reservedCount: 0, price: 50000 });
    mocks.countRegistrations.mockResolvedValue(0);
    mocks.updateTickets.mockResolvedValue({ count: 1 });
    expect((await updateTicketType("e1", "t1", {}, form("0"))).savedAt).toBeDefined();
  });

  it("blocks publishing an event with a paid ticket", () => {
    const event = { status: "DRAFT", startAt, endAt, ticketTypeCount: 1, ...paymentSetup };
    expect(getPublishIssues({ ...event, paidTicketCount: 1 }, now)).toEqual([
      expect.stringContaining("Tiket berbayar belum tersedia."),
    ]);
    expect(getPublishIssues({ ...event, paidTicketCount: 0 }, now)).toEqual([]);
  });
});

describe("createRegistration while paid tickets are closed", () => {
  const input = {
    eventId: "e1",
    ticketTypeId: "t1",
    userId: "u1",
    name: "Budi",
    email: "budi@kampus.test",
    phone: "081234567890",
    answers: [],
  };

  function fakeDb(price: number, reserved = 0) {
    const tx = {
      event: { findUnique: vi.fn(async () => ({ status: "PUBLISHED", plan: "FREE", title: "Workshop", startAt, endAt, timezone: "Asia/Jakarta", locationType: "OFFLINE", venueName: "Aula", venueAddress: null, placeId: null, onlineUrl: null })) },
      user: { findUnique: vi.fn(async () => ({ role: "PARTICIPANT" })) },
      ticketType: {
        findFirst: vi.fn(async () => ({ price })),
        aggregate: vi.fn(async () => ({ _sum: { reservedCount: reserved } })),
      },
      registration: {
        findFirst: vi.fn(async () => null),
        create: vi.fn(async () => ({ id: "r1", name: input.name, email: input.email })),
      },
      $queryRaw: vi.fn(async () => []),
      $executeRaw: vi.fn(async () => 1),
    };
    const db = { $transaction: (run: (client: typeof tx) => unknown) => run(tx) };
    return { tx, db: db as unknown as Parameters<typeof createRegistration>[1] };
  }

  it("rejects a paid ticket without reserving quota or issuing a ticket", async () => {
    const { tx, db } = fakeDb(50000);
    expect(await createRegistration(input, db, now)).toEqual({ ok: false, reason: "PAID_UNAVAILABLE" });
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(tx.registration.create).not.toHaveBeenCalled();
    expect(mocks.enqueueEmails).not.toHaveBeenCalled();
  });

  it("rejects registrations beyond the plan limit", async () => {
    const { tx, db } = fakeDb(0, 50);
    expect(await createRegistration(input, db, now)).toEqual({ ok: false, reason: "PLAN_LIMIT" });
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(tx.registration.create).not.toHaveBeenCalled();
  });

  it("accepts the last participant within the plan limit", async () => {
    const { db } = fakeDb(0, 49);
    expect(await createRegistration(input, db, now)).toEqual({ ok: true, registrationId: "r1" });
  });

  it("still registers a free ticket", async () => {
    const { db } = fakeDb(0);
    expect(await createRegistration(input, db, now)).toEqual({ ok: true, registrationId: "r1" });
  });
});
