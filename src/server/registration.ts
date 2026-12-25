import "server-only";

import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { ticketConfirmedEmail } from "@/lib/email-notifications";
import { planSeatsLeft } from "@/lib/event-plan";
import { isTicketAvailable } from "@/lib/paid-tickets";
import { generateTicketCode } from "@/lib/ticket-code";
import type { RegistrationAnswer } from "@/lib/validation/registration";
import { prisma } from "@/server/db";
import { enqueueEmails } from "@/server/email-outbox";

export type CreateRegistrationInput = {
  eventId: string;
  ticketTypeId: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  answers: RegistrationAnswer[];
};

export type CreateRegistrationResult =
  | { ok: true; registrationId: string }
  | { ok: false; reason: "ALREADY_REGISTERED" | "SOLD_OUT" | "CLOSED" | "NON_PARTICIPANT_ACCOUNT" | "PAID_UNAVAILABLE" | "PLAN_LIMIT" };

class RegistrationRejected extends Error {
  constructor(readonly reason: "ALREADY_REGISTERED" | "SOLD_OUT" | "CLOSED" | "NON_PARTICIPANT_ACCOUNT" | "PAID_UNAVAILABLE" | "PLAN_LIMIT") {
    super(reason);
  }
}

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function createRegistration(
  input: CreateRegistrationInput,
  db: PrismaClient = prisma,
  now = new Date(),
): Promise<CreateRegistrationResult> {
  try {
    const registration = await db.$transaction(async (tx) => {
      // Kunci baris acara supaya batas paket tetap tepat saat pendaftaran datang bersamaan.
      await tx.$queryRaw`SELECT "id" FROM "events" WHERE "id" = ${input.eventId} FOR NO KEY UPDATE`;
      const event = await tx.event.findUnique({
        where: { id: input.eventId },
        select: {
          status: true,
          plan: true,
          endAt: true,
          title: true,
          startAt: true,
          timezone: true,
          locationType: true,
          venueName: true,
          venueAddress: true,
          placeId: true,
          onlineUrl: true,
        },
      });
      if (!event || event.status !== "PUBLISHED" || event.endAt <= now) throw new RegistrationRejected("CLOSED");

      const account = await tx.user.findUnique({ where: { id: input.userId }, select: { role: true } });
      if (account && account.role !== "PARTICIPANT") throw new RegistrationRejected("NON_PARTICIPANT_ACCOUNT");

      const existing = await tx.registration.findFirst({
        where: { eventId: input.eventId, userId: input.userId, status: "CONFIRMED" },
        select: { id: true },
      });
      if (existing) throw new RegistrationRejected("ALREADY_REGISTERED");

      const ticket = await tx.ticketType.findFirst({
        where: { id: input.ticketTypeId, eventId: input.eventId },
        select: { price: true },
      });
      if (ticket && !isTicketAvailable(ticket)) throw new RegistrationRejected("PAID_UNAVAILABLE");

      const { _sum } = await tx.ticketType.aggregate({
        where: { eventId: input.eventId },
        _sum: { reservedCount: true },
      });
      if (planSeatsLeft(event.plan, _sum.reservedCount ?? 0) === 0) throw new RegistrationRejected("PLAN_LIMIT");

      const reserved = await tx.$executeRaw`
        UPDATE "ticket_types"
        SET "reserved_count" = "reserved_count" + 1, "updated_at" = now()
        WHERE "id" = ${input.ticketTypeId}
          AND "event_id" = ${input.eventId}
          AND "reserved_count" < "quota"
      `;
      if (reserved === 0) throw new RegistrationRejected("SOLD_OUT");

      const created = await tx.registration.create({
        data: {
          eventId: input.eventId,
          ticketTypeId: input.ticketTypeId,
          userId: input.userId,
          name: input.name,
          email: input.email,
          phone: input.phone,
          answers: input.answers,
          consentAt: now,
          confirmedAt: now,
          status: "CONFIRMED",
          ticketCode: generateTicketCode(),
        },
        select: { id: true, name: true, email: true },
      });
      await enqueueEmails(tx, [ticketConfirmedEmail(created, event)]);
      return created;
    });
    return { ok: true, registrationId: registration.id };
  } catch (error) {
    if (error instanceof RegistrationRejected) return { ok: false, reason: error.reason };
    if (isUniqueViolation(error)) return { ok: false, reason: "ALREADY_REGISTERED" };
    throw error;
  }
}
