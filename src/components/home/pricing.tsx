import Link from "next/link";
import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Container } from "@/components/layout/container";
import { CREATE_EVENT_HREF } from "@/components/layout/create-event-href";
import { SectionHeading } from "@/components/home/section-heading";
import { EVENT_PLAN_KEYS, EVENT_PLANS, type EventPlanKey } from "@/lib/event-plan";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

const PLAN_FEATURES: Record<EventPlanKey, string[]> = {
  FREE: [
    "Pendaftaran dan e-tiket QR",
    "Check-in dengan scanner di HP panitia",
    "Sertifikat bertanda tangan untuk peserta hadir",
  ],
  STANDARD: ["Semua fitur paket Gratis", "Sekali bayar per acara, tanpa langganan"],
  LARGE: ["Semua fitur paket Gratis", "Sekali bayar per acara, tanpa langganan"],
};

function Pricing() {
  return (
    <section id="harga" aria-labelledby="harga-heading" className="scroll-mt-16 bg-muted py-18 lg:py-25">
      <Container className="flex max-w-300 flex-col items-center gap-10">
        <SectionHeading id="harga-heading" eyebrow="harga" title="Mulai gratis, bayar kalau acaranya besar" align="center" />
        <div className="grid w-full items-start gap-6 md:grid-cols-3">
          {EVENT_PLAN_KEYS.map((key) => {
            const plan = EVENT_PLANS[key];
            return (
              <article
                key={key}
                className={cn(
                  "flex flex-col gap-4 rounded-xl bg-card p-6 ring-1",
                  key === "FREE" ? "ring-primary" : "ring-border",
                )}
              >
                <h3 className="text-xl font-semibold text-foreground">{plan.label}</h3>
                <div>
                  <p className="text-4xl font-bold tracking-tight text-foreground">{formatRupiah(plan.price)}</p>
                  <p className="mt-1 text-[15px]/6 text-neutral-600">
                    Sampai {plan.maxParticipants.toLocaleString("id-ID")} peserta per acara
                  </p>
                </div>
                <ul className="flex flex-col gap-3">
                  {PLAN_FEATURES[key].map((feature) => (
                    <li key={feature} className="flex gap-2.5 text-[15px]/6 text-foreground">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={2} aria-hidden="true" />
                      {feature}
                    </li>
                  ))}
                </ul>
                {key === "FREE" ? (
                  <Button nativeButton={false} render={<Link href={CREATE_EVENT_HREF} />} className="mt-1 h-11 w-full text-[15px]">
                    Buat acara gratis
                  </Button>
                ) : null}
              </article>
            );
          })}
        </div>
        <p className="max-w-155 text-center text-[15px]/6 text-neutral-600">
          Buat acaranya dulu, lalu pilih paket di halaman kelola acara. Tiket berbayar untuk peserta segera hadir.
        </p>
      </Container>
    </section>
  );
}

export { Pricing };
