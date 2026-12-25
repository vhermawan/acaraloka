import { Button } from "@/components/ui/button";
import { EVENT_PLANS, planSeatsLeft, planUpgradeUrl, upgradeOptions, type EventPlanKey } from "@/lib/event-plan";
import { formatRupiah } from "@/lib/format";

type EventPlanPanelProps = {
  event: { id: string; title: string; plan: EventPlanKey };
  reserved: number;
  quota: number;
  canUpgrade: boolean;
};

function EventPlanPanel({ event, reserved, quota, canUpgrade }: EventPlanPanelProps) {
  const { label, maxParticipants } = EVENT_PLANS[event.plan];
  const limit = maxParticipants.toLocaleString("id-ID");
  const options = canUpgrade ? upgradeOptions(event.plan) : [];
  const full = planSeatsLeft(event.plan, reserved) === 0;

  return (
    <section aria-labelledby="plan-heading" className="flex flex-col gap-4 rounded-xl border border-border p-5">
      <div className="flex flex-col gap-1">
        <h2 id="plan-heading" className="text-lg/[26px] font-semibold">
          Paket acara: {label}
        </h2>
        <p className="text-sm text-muted-foreground tabular-nums">
          {reserved.toLocaleString("id-ID")} dari {limit} peserta terpakai.
        </p>
        {full ? (
          <p className="text-sm font-medium text-destructive">Batas paket tercapai, jadi pendaftaran ditutup.</p>
        ) : quota > maxParticipants ? (
          <p className="text-sm text-foreground">
            Total kuota tiketmu {quota.toLocaleString("id-ID")}, tapi pendaftaran berhenti di {limit} peserta sesuai paket ini.
          </p>
        ) : null}
      </div>
      {options.length > 0 ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {options.map((key) => (
              <Button
                key={key}
                variant="outline"
                className="h-10 px-4"
                nativeButton={false}
                render={<a href={planUpgradeUrl(key, event)} target="_blank" rel="noopener noreferrer" />}
              >
                {EVENT_PLANS[key].label} · {formatRupiah(EVENT_PLANS[key].price)}
                <span className="sr-only"> (lewat WhatsApp, tab baru)</span>
              </Button>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            Sekali bayar untuk acara ini. Pemesanan lewat WhatsApp, dan paket aktif setelah pembayaran dikonfirmasi.
          </p>
        </div>
      ) : null}
    </section>
  );
}

export { EventPlanPanel };
