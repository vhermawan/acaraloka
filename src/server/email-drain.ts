import "server-only";

import { MAX_EMAILS_PER_DRAIN } from "@/lib/email-outbox";
import { drainOutbox, type DrainResult } from "@/server/email-outbox";

/** Putaran baru tidak dimulai lewat batas ini, supaya selesai sebelum fungsi 300 detik dihentikan. */
export const DRAIN_START_WINDOW_MS = 170_000;

/** Menguras antrean berulang kali, karena satu putaran hanya mengirim sampai MAX_EMAILS_PER_DRAIN email. */
export async function drainOutboxFully(
  drain: () => Promise<DrainResult> = drainOutbox,
  now: () => number = Date.now,
): Promise<DrainResult> {
  const startedAt = now();
  const total = await drain();
  if (total.skipped) return total;

  let last = { ...total };
  while (
    !last.rateLimited &&
    last.sent + last.failed + last.retrying >= MAX_EMAILS_PER_DRAIN &&
    now() - startedAt < DRAIN_START_WINDOW_MS
  ) {
    const next = await drain();
    if (next.skipped) break;
    total.sent += next.sent;
    total.failed += next.failed;
    total.retrying += next.retrying;
    total.rateLimited = next.rateLimited;
    last = next;
  }
  return total;
}
