import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  recordError: vi.fn(async () => undefined),
  requireEventOwner: vi.fn(),
  requireOrganizer: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  prune: vi.fn(),
  removeAi: vi.fn(),
  reportCleanupFailure: vi.fn(async () => undefined),
  create: vi.fn(),
  count: vi.fn(),
  updateMany: vi.fn(),
  cancelEvent: vi.fn(),
  signedUpload: vi.fn(),
  download: vi.fn(),
  removeQuietly: vi.fn(async () => undefined),
  revalidatePath: vi.fn(),
  scheduleEmailDrain: vi.fn(),
}));

vi.mock("next/navigation", async () => (await import("../mocks/next-navigation")).nextNavigationMock);
vi.mock("@/server/error-log", () => ({ recordError: mocks.recordError }));
vi.mock("@/lib/paid-tickets", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/paid-tickets")>()),
  PAID_TICKETS_ENABLED: true,
  isTicketAvailable: () => true,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/server/flash", () => ({ setFlash: vi.fn() }));
vi.mock("@/server/authz", () => ({
  requireEventOwner: mocks.requireEventOwner,
  requireOrganizer: mocks.requireOrganizer,
}));
vi.mock("@/server/db", () => ({
  prisma: {
    event: { update: mocks.update, delete: mocks.remove, create: mocks.create, updateMany: mocks.updateMany },
    ticketType: { count: mocks.count },
  },
}));
vi.mock("@/server/storage", () => ({
  POSTER_BUCKET: "posters",
  EVENT_IMAGE_BUCKET: "event-images",
  createSignedUploadUrl: mocks.signedUpload,
  downloadObject: mocks.download,
  publicObjectUrl: (bucket: string, path: string) => `https://s.test/storage/v1/object/public/${bucket}/${path}`,
  removeObjects: async () => undefined,
}));
vi.mock("@/server/storage-cleanup", () => ({
  removeObjectsQuietly: mocks.removeQuietly,
  reportCleanupFailure: mocks.reportCleanupFailure,
}));
vi.mock("@/server/cancellation", () => ({ cancelEvent: mocks.cancelEvent }));
vi.mock("@/server/email-schedule", () => ({ scheduleEmailDrain: mocks.scheduleEmailDrain }));
vi.mock("@/server/certificate-config", () => ({ pruneCertificateBackgrounds: mocks.prune }));
vi.mock("@/server/ai/artifacts", () => ({ removeAiEventArtifacts: mocks.removeAi }));

const { ACTION_ERROR_MESSAGE } = await import("@/actions/_lib/handle-action-error");
const { createEvent, updateEvent, deleteEvent, setEventPoster, createPosterUpload, createEventImageUpload, confirmEventImage, publishEvent, cancelEventAction } = await import(
  "@/actions/organizer-events"
);

function formData(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.append(key, value);
  return data;
}

const validForm = {
  title: "Workshop Next.js",
  description: "Belajar App Router dari nol sampai deploy.",
  timezone: "Asia/Jakarta",
  startAt: "2026-11-01T09:00",
  endAt: "2026-11-01T12:00",
  locationType: "OFFLINE",
  venueName: "Aula Kampus A",
  venueAddress: "",
  placeId: "",
  onlineUrl: "",
};

beforeEach(() => {
  vi.clearAllMocks();
  for (const mock of [mocks.update, mocks.remove, mocks.create, mocks.count, mocks.cancelEvent]) mock.mockReset();
  mocks.removeAi.mockReset();
  mocks.download.mockReset();
  mocks.signedUpload.mockImplementation(async (_bucket: string, path: string) => `https://storage.test/${path}?token=t`);
});

describe("event actions authorization", () => {
  it("does not update when the caller is not the owner", async () => {
    mocks.requireEventOwner.mockRejectedValue(new Error("NOT_FOUND"));
    await expect(updateEvent("e1", {}, formData(validForm))).rejects.toThrow("NOT_FOUND");
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("updates for the owner", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "DRAFT" } });
    const result = await updateEvent("e1", {}, formData(validForm));
    expect(result.savedAt).toBeDefined();
    expect(mocks.update).toHaveBeenCalledOnce();
  });

  it("refuses to delete published events", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "PUBLISHED" } });
    await expect(deleteEvent("e1")).resolves.toEqual({ error: "Hanya acara draf yang bisa dihapus." });
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it("deletes every certificate background of a deleted draft event", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "DRAFT", posterPath: null } });
    mocks.remove.mockResolvedValue(undefined);
    await expect(deleteEvent("e1")).rejects.toThrow("REDIRECT:/organizer");
    expect(mocks.prune).toHaveBeenCalledWith("e1", null);
  });

  it("removes the AI generation files of a deleted draft event", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "DRAFT", posterPath: null } });
    mocks.remove.mockResolvedValue(undefined);
    await expect(deleteEvent("e1")).rejects.toThrow("REDIRECT:/organizer");
    expect(mocks.removeAi).toHaveBeenCalledWith("e1");
  });

  it("does not touch AI files when the event cannot be deleted", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "PUBLISHED" } });
    await deleteEvent("e1");
    expect(mocks.removeAi).not.toHaveBeenCalled();
  });

  it("rejects poster paths outside the event folder", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "DRAFT", posterPath: null } });
    await expect(setEventPoster("e1", "events/e2/x.png")).resolves.toHaveProperty("error");
    await expect(setEventPoster("e1", "events/e1/../e2/x.png")).resolves.toHaveProperty("error");
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("creates signed upload paths under the event folder", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "DRAFT" } });
    const result = await createPosterUpload("e1", { contentType: "image/png", size: 1000 });
    expect(result).toMatchObject({ path: expect.stringMatching(/^events\/e1\/[0-9a-f]{16}\.png$/) });
  });
});

describe("updateEvent payment guard", () => {
  const published = { id: "e1", status: "PUBLISHED" };

  it("stores payment fields on update", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: published });
    mocks.count.mockResolvedValue(1);
    const result = await updateEvent("e1", {}, formData({ ...validForm, paymentInstructions: "BCA 123", paymentWindowHours: "48" }));
    expect(result.savedAt).toBeDefined();
    expect(mocks.update.mock.calls[0][0].data).toMatchObject({ paymentInstructions: "BCA 123", paymentWindowHours: 48 });
  });

  it("refuses to clear payment setup while a published event has paid tickets", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: published });
    mocks.count.mockResolvedValue(1);
    const result = await updateEvent("e1", {}, formData({ ...validForm, paymentInstructions: "", paymentWindowHours: "24" }));
    expect(result.errors?.paymentInstructions).toBeDefined();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("allows an empty payment setup for a published free event", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: published });
    mocks.count.mockResolvedValue(0);
    const result = await updateEvent("e1", {}, formData(validForm));
    expect(result.savedAt).toBeDefined();
  });

  it("rejects an invalid payment window", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "DRAFT" } });
    const result = await updateEvent("e1", {}, formData({ ...validForm, paymentWindowHours: "500" }));
    expect(result.errors?.paymentWindowHours).toBeDefined();
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

describe("description sanitizing", () => {
  const html = '<h2>Agenda</h2><p onclick="x()">Belajar <strong>App Router</strong> dari nol.</p><script>alert(1)</script>';

  it("stores sanitized html on create", async () => {
    mocks.requireOrganizer.mockResolvedValue({ user: { id: "u1" } });
    mocks.create.mockResolvedValue({ id: "e9" });
    await expect(createEvent({}, formData({ ...validForm, description: html }))).rejects.toThrow("REDIRECT");
    expect(mocks.create.mock.calls[0][0].data.description).toBe(
      "<h2>Agenda</h2><p>Belajar <strong>App Router</strong> dari nol.</p>",
    );
  });

  it("stores sanitized html on update", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "DRAFT" } });
    await updateEvent("e1", {}, formData({ ...validForm, description: html }));
    expect(mocks.update.mock.calls[0][0].data.description).not.toContain("script");
  });

  it("converts legacy plain text to paragraphs on update", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "DRAFT" } });
    await updateEvent("e1", {}, formData({ ...validForm, description: "Baris satu <b>x</b>\nBaris dua panjang" }));
    expect(mocks.update.mock.calls[0][0].data.description).toBe("<p>Baris satu &lt;b&gt;x&lt;/b&gt;<br />Baris dua panjang</p>");
  });

  it("rejects descriptions whose text is too short after sanitizing", async () => {
    mocks.requireOrganizer.mockResolvedValue({ user: { id: "u1" } });
    const result = await createEvent({}, formData({ ...validForm, description: "<p>hi</p><script>alert(1)</script>" }));
    expect(result.errors?.description?.[0]).toBe("Deskripsi minimal 10 karakter.");
    expect(mocks.create).not.toHaveBeenCalled();
  });
});

describe("event image actions", () => {
  const path = "u1/0123456789abcdef.png";
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]);

  it("signs uploads under the organizer folder", async () => {
    mocks.requireOrganizer.mockResolvedValue({ user: { id: "u1" } });
    const result = await createEventImageUpload({ contentType: "image/webp", size: 1000 });
    expect(result).toMatchObject({ path: expect.stringMatching(/^u1\/[0-9a-f]{16}\.webp$/) });
    expect(mocks.signedUpload.mock.calls[0][0]).toBe("event-images");
  });

  it("rejects invalid image files before signing", async () => {
    mocks.requireOrganizer.mockResolvedValue({ user: { id: "u1" } });
    expect(await createEventImageUpload({ contentType: "image/gif", size: 1000 })).toHaveProperty("error");
    expect(await createEventImageUpload({ contentType: "image/png", size: 3 * 1024 * 1024 })).toHaveProperty("error");
    expect(mocks.signedUpload).not.toHaveBeenCalled();
  });

  it("confirms a valid upload and returns its public url", async () => {
    mocks.requireOrganizer.mockResolvedValue({ user: { id: "u1" } });
    mocks.download.mockResolvedValue(png);
    expect(await confirmEventImage(path)).toEqual({ url: `https://s.test/storage/v1/object/public/event-images/${path}` });
  });

  it("rejects paths of another organizer without downloading", async () => {
    mocks.requireOrganizer.mockResolvedValue({ user: { id: "u2" } });
    expect(await confirmEventImage(path)).toHaveProperty("error");
    expect(mocks.download).not.toHaveBeenCalled();
  });

  it("removes uploads whose content is not an image", async () => {
    mocks.requireOrganizer.mockResolvedValue({ user: { id: "u1" } });
    mocks.download.mockResolvedValue(new Uint8Array([0x3c, 0x73, 0x76, 0x67]));
    expect(await confirmEventImage(path)).toHaveProperty("error");
    expect(mocks.removeQuietly).toHaveBeenCalledWith("event.image.invalid", "event-images", [path]);
  });

  it("reports a missing upload", async () => {
    mocks.requireOrganizer.mockResolvedValue({ user: { id: "u1" } });
    mocks.download.mockRejectedValue(new Error("404"));
    expect(await confirmEventImage(path)).toEqual({ error: "Gambar belum terunggah. Coba unggah lagi." });
  });
});

describe("createEvent", () => {
  it("rethrows the guard signal for non-organizers", async () => {
    mocks.requireOrganizer.mockRejectedValue(new Error("REDIRECT:/organizer/login"));
    await expect(createEvent({}, formData(validForm))).rejects.toThrow("REDIRECT:/organizer/login");
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.recordError).not.toHaveBeenCalled();
  });

  it("returns field errors and keeps the values when validation fails", async () => {
    mocks.requireOrganizer.mockResolvedValue({ user: { id: "u1" } });
    const result = await createEvent({}, formData({ ...validForm, title: "" }));
    expect(result.errors?.title?.length).toBeGreaterThan(0);
    expect(result.values?.venueName).toBe("Aula Kampus A");
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("creates the event for the session organizer and redirects", async () => {
    mocks.requireOrganizer.mockResolvedValue({ user: { id: "u1" } });
    mocks.create.mockResolvedValue({ id: "e9" });
    await expect(createEvent({}, formData(validForm))).rejects.toThrow("REDIRECT:/organizer/events/e9");
    expect(mocks.create.mock.calls[0][0].data).toMatchObject({ organizerId: "u1", title: "Workshop Next.js" });
    expect(mocks.recordError).not.toHaveBeenCalled();
  });

  it("returns a friendly message with the typed values and records an unexpected failure", async () => {
    const failure = new Error("db down");
    mocks.requireOrganizer.mockResolvedValue({ user: { id: "u1" } });
    mocks.create.mockRejectedValue(failure);
    const result = await createEvent({}, formData(validForm));
    expect(result.message).toBe(ACTION_ERROR_MESSAGE);
    expect(result.values?.title).toBe("Workshop Next.js");
    expect(mocks.recordError).toHaveBeenCalledWith({ source: "action.createEvent", error: failure });
  });
});

describe("updateEvent", () => {
  it("refuses cancelled events", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "CANCELLED" } });
    const result = await updateEvent("e1", {}, formData(validForm));
    expect(result.message).toMatch(/tidak bisa diubah/);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("returns field errors when validation fails", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "DRAFT" } });
    const result = await updateEvent("e1", {}, formData({ ...validForm, title: "" }));
    expect(result.errors?.title?.length).toBeGreaterThan(0);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("returns a friendly message and records an unexpected failure", async () => {
    const failure = new Error("db down");
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "DRAFT" } });
    mocks.update.mockRejectedValue(failure);
    const result = await updateEvent("e1", {}, formData(validForm));
    expect(result.message).toBe(ACTION_ERROR_MESSAGE);
    expect(result.values?.title).toBe("Workshop Next.js");
    expect(mocks.recordError).toHaveBeenCalledWith({ source: "action.updateEvent", error: failure });
  });
});

describe("deleteEvent failures", () => {
  it("returns a friendly error and records an unexpected failure", async () => {
    const failure = new Error("db down");
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "DRAFT", posterPath: null } });
    mocks.remove.mockRejectedValue(failure);
    expect(await deleteEvent("e1")).toEqual({ error: ACTION_ERROR_MESSAGE });
    expect(mocks.recordError).toHaveBeenCalledWith({ source: "action.deleteEvent", error: failure });
  });

  it("still redirects and only reports when post-delete cleanup throws", async () => {
    const failure = new Error("storage down");
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "DRAFT", posterPath: null } });
    mocks.remove.mockResolvedValue(undefined);
    mocks.removeAi.mockRejectedValue(failure);
    await expect(deleteEvent("e1")).rejects.toThrow("REDIRECT:/organizer");
    expect(mocks.reportCleanupFailure).toHaveBeenCalledWith("event.delete.cleanup", failure, { eventId: "e1" });
    expect(mocks.recordError).not.toHaveBeenCalled();
  });

  it("does not log the redirect after a successful delete", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "DRAFT", posterPath: null } });
    mocks.remove.mockResolvedValue(undefined);
    await expect(deleteEvent("e1")).rejects.toThrow("REDIRECT:/organizer");
    expect(mocks.recordError).not.toHaveBeenCalled();
  });
});

describe("poster actions", () => {
  it("rejects invalid poster files before signing", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "DRAFT" } });
    const result = await createPosterUpload("e1", { contentType: "application/pdf", size: 1000 });
    expect(result).toHaveProperty("error");
    expect(mocks.signedUpload).not.toHaveBeenCalled();
  });

  it("refuses poster changes on closed events", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "CANCELLED" } });
    expect(await createPosterUpload("e1", { contentType: "image/png", size: 1000 })).toEqual({
      error: "Poster acara ini tidak bisa diubah.",
    });
    expect(await setEventPoster("e1", "events/e1/x.png")).toEqual({ error: "Poster acara ini tidak bisa diubah." });
  });

  it("stores the poster path and revalidates", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "DRAFT", posterPath: null } });
    expect(await setEventPoster("e1", "events/e1/x.png")).toEqual({});
    expect(mocks.update).toHaveBeenCalledWith({ where: { id: "e1" }, data: { posterPath: "events/e1/x.png" } });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/organizer/events/e1");
  });

  it("returns a friendly error and records an unexpected failure when signing", async () => {
    const failure = new Error("storage down");
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "DRAFT" } });
    mocks.signedUpload.mockRejectedValue(failure);
    expect(await createPosterUpload("e1", { contentType: "image/png", size: 1000 })).toEqual({ error: ACTION_ERROR_MESSAGE });
    expect(mocks.recordError).toHaveBeenCalledWith({ source: "action.createPosterUpload", error: failure });
  });

  it("returns a friendly error and records an unexpected failure when saving", async () => {
    const failure = new Error("db down");
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", status: "DRAFT", posterPath: null } });
    mocks.update.mockRejectedValue(failure);
    expect(await setEventPoster("e1", "events/e1/x.png")).toEqual({ error: ACTION_ERROR_MESSAGE });
    expect(mocks.recordError).toHaveBeenCalledWith({ source: "action.setEventPoster", error: failure });
  });
});

describe("publishEvent", () => {
  const draft = { id: "e1", slug: "acara", status: "DRAFT" };

  it("reports publish issues without updating", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: { ...draft, title: "" } });
    mocks.count.mockResolvedValue(0);
    const result = await publishEvent("e1");
    expect(result.error).toBeTruthy();
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("rejects paid tickets without payment instructions or window", async () => {
    const future = new Date(Date.now() + 86_400_000);
    const ready = { ...draft, startAt: future, endAt: new Date(future.getTime() + 3_600_000), paymentInstructions: null, paymentWindowHours: null };
    mocks.requireEventOwner.mockResolvedValue({ event: ready });
    mocks.count.mockResolvedValueOnce(2).mockResolvedValueOnce(1);
    const result = await publishEvent("e1");
    expect(result.error).toMatch(/instruksi pembayaran dan batas waktu bayar/);
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("publishes paid tickets once instructions and window are set", async () => {
    const future = new Date(Date.now() + 86_400_000);
    const ready = {
      ...draft,
      startAt: future,
      endAt: new Date(future.getTime() + 3_600_000),
      paymentInstructions: "BCA 123 a.n. Panitia",
      paymentWindowHours: 24,
    };
    mocks.requireEventOwner.mockResolvedValue({ event: ready });
    mocks.count.mockResolvedValueOnce(2).mockResolvedValueOnce(1);
    mocks.updateMany.mockResolvedValue({ count: 1 });
    expect(await publishEvent("e1")).toEqual({});
    expect(mocks.count).toHaveBeenNthCalledWith(2, { where: { eventId: "e1", price: { gt: 0 } } });
  });

  it("publishes a free event without payment setup", async () => {
    const future = new Date(Date.now() + 86_400_000);
    const ready = { ...draft, startAt: future, endAt: new Date(future.getTime() + 3_600_000), paymentInstructions: null, paymentWindowHours: null };
    mocks.requireEventOwner.mockResolvedValue({ event: ready });
    mocks.count.mockResolvedValue(0).mockResolvedValueOnce(1);
    mocks.updateMany.mockResolvedValue({ count: 1 });
    expect(await publishEvent("e1")).toEqual({});
  });

  it("returns a friendly error and records an unexpected failure", async () => {
    const failure = new Error("db down");
    mocks.requireEventOwner.mockResolvedValue({ event: draft });
    mocks.count.mockRejectedValue(failure);
    expect(await publishEvent("e1")).toEqual({ error: ACTION_ERROR_MESSAGE });
    expect(mocks.recordError).toHaveBeenCalledWith({ source: "action.publishEvent", error: failure });
  });
});

describe("cancelEventAction", () => {
  const published = { id: "e1", slug: "acara", status: "PUBLISHED", title: "Workshop Next.js" };

  it("rejects when the confirmation title does not match", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: published });
    const result = await cancelEventAction("e1", {}, formData({ reason: "Pembicara berhalangan hadir", confirmTitle: "salah" }));
    expect(result.errors?.confirmTitle?.length).toBeGreaterThan(0);
    expect(mocks.cancelEvent).not.toHaveBeenCalled();
  });

  it("reports an event that can no longer be cancelled", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: published });
    mocks.cancelEvent.mockResolvedValue(false);
    const result = await cancelEventAction(
      "e1",
      {},
      formData({ reason: "Pembicara berhalangan hadir", confirmTitle: "Workshop Next.js" }),
    );
    expect(result.message).toMatch(/Hanya acara terbit/);
  });

  it("cancels, schedules emails and redirects", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: published });
    mocks.cancelEvent.mockResolvedValue(true);
    await expect(
      cancelEventAction("e1", {}, formData({ reason: "Pembicara berhalangan hadir", confirmTitle: "Workshop Next.js" })),
    ).rejects.toThrow("REDIRECT:/organizer/events/e1");
    expect(mocks.cancelEvent).toHaveBeenCalledWith({ eventId: "e1", reason: "Pembicara berhalangan hadir" });
    expect(mocks.scheduleEmailDrain).toHaveBeenCalled();
    expect(mocks.recordError).not.toHaveBeenCalled();
  });

  it("returns a friendly message with the typed values and records an unexpected failure", async () => {
    const failure = new Error("db down");
    mocks.requireEventOwner.mockResolvedValue({ event: published });
    mocks.cancelEvent.mockRejectedValue(failure);
    const result = await cancelEventAction(
      "e1",
      {},
      formData({ reason: "Pembicara berhalangan hadir", confirmTitle: "Workshop Next.js" }),
    );
    expect(result.message).toBe(ACTION_ERROR_MESSAGE);
    expect(result.values?.reason).toBe("Pembicara berhalangan hadir");
    expect(mocks.recordError).toHaveBeenCalledWith({ source: "action.cancelEventAction", error: failure });
  });
});
