"use client";

import { useState } from "react";

import { Input } from "@/components/ui/input";
import { addDays, isoDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export type Period = { from: string; to: string };

export function usePeriod(tz: string, initial: "today" | "7d" | "month" | "30d" = "month") {
  const today = isoDate(new Date(), tz);
  const presets = {
    today: { from: today, to: today },
    "7d": { from: addDays(today, -6), to: today },
    month: { from: `${today.slice(0, 8)}01`, to: today },
    "30d": { from: addDays(today, -29), to: today },
  };
  const [period, setPeriod] = useState<Period>(presets[initial]);
  return { period, setPeriod, presets };
}

export function PeriodPicker({ period, onChange, presets }: {
  period: Period; onChange: (p: Period) => void; presets: Record<string, Period>;
}) {
  const labels: Record<string, string> = { today: "Hoje", "7d": "7 dias", month: "Este mês", "30d": "30 dias" };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {Object.entries(presets).map(([k, p]) => (
        <button key={k} type="button" onClick={() => onChange(p)}
          className={cn("h-7 rounded-lg border px-2.5 text-[12.5px] hover:bg-muted", period.from === p.from && period.to === p.to && "border-primary bg-primary-soft text-primary-soft-foreground")}>
          {labels[k]}
        </button>
      ))}
      <Input type="date" className="h-7 w-[132px] text-base md:text-[12.5px]" value={period.from} max={period.to} aria-label="Data inicial" onChange={(e) => e.target.value && onChange({ ...period, from: e.target.value })} />
      <span className="text-muted-foreground">–</span>
      <Input type="date" className="h-7 w-[132px] text-base md:text-[12.5px]" value={period.to} min={period.from} aria-label="Data final" onChange={(e) => e.target.value && onChange({ ...period, to: e.target.value })} />
    </div>
  );
}
