import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/email-outbox", () => ({ drainOutbox: vi.fn() }));

const { DRAIN_START_WINDOW_MS, drainOutboxFully } = await import("@/server/email-drain");

const batch = (sent: number, extra = {}) => ({ skipped: false as const, sent, failed: 0, retrying: 0, rateLimited: false, ...extra });

describe("drainOutboxFully", () => {
  it("keeps draining until a batch is not full", async () => {
    const drain = vi.fn().mockResolvedValueOnce(batch(100)).mockResolvedValueOnce(batch(100)).mockResolvedValueOnce(batch(40));
    expect(await drainOutboxFully(drain, () => 0)).toEqual(batch(240));
    expect(drain).toHaveBeenCalledTimes(3);
  });

  it("runs once for a small queue", async () => {
    const drain = vi.fn().mockResolvedValue(batch(3));
    expect(await drainOutboxFully(drain, () => 0)).toEqual(batch(3));
    expect(drain).toHaveBeenCalledTimes(1);
  });

  it("stops when another drain holds the lock", async () => {
    const drain = vi.fn().mockResolvedValue({ skipped: true });
    expect(await drainOutboxFully(drain, () => 0)).toEqual({ skipped: true });
  });

  it("stops when Resend rate limits", async () => {
    const drain = vi.fn().mockResolvedValue(batch(100, { rateLimited: true }));
    await drainOutboxFully(drain, () => 0);
    expect(drain).toHaveBeenCalledTimes(1);
  });

  it("does not start another batch after the time window", async () => {
    const drain = vi.fn().mockResolvedValue(batch(100));
    const now = vi.fn().mockReturnValueOnce(0).mockReturnValue(DRAIN_START_WINDOW_MS);
    await drainOutboxFully(drain, now);
    expect(drain).toHaveBeenCalledTimes(1);
  });
});
