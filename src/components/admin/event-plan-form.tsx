"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { EVENT_PLAN_KEYS, EVENT_PLANS, type EventPlanKey } from "@/lib/event-plan";

type EventPlanFormProps = {
  title: string;
  plan: EventPlanKey;
  action: (plan: string) => Promise<{ error?: string }>;
};

function EventPlanForm({ title, plan, action }: EventPlanFormProps) {
  const [selected, setSelected] = useState<string>(plan);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex min-w-48 items-center gap-2">
      <NativeSelect
        aria-label={`Paket untuk ${title}`}
        value={selected}
        disabled={pending}
        onChange={(event) => setSelected(event.target.value)}
      >
        {EVENT_PLAN_KEYS.map((key) => (
          <option key={key} value={key}>
            {EVENT_PLANS[key].label}
          </option>
        ))}
      </NativeSelect>
      {selected !== plan ? (
        <Button
          size="sm"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await action(selected);
              if (result.error) toast.error(result.error);
              else toast.success("Paket acara diperbarui.");
            })
          }
        >
          {pending ? "Menyimpan..." : "Simpan"}
        </Button>
      ) : null}
    </div>
  );
}

export { EventPlanForm };
