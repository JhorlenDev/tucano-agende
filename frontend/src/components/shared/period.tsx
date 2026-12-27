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
    <div className="grid min-w-0 gap-2">
      <div className="flex flex-wrap gap-2">
        {Object.entries(presets).map(([k, p]) => {
          const on = period.from === p.from && period.to === p.to;
          return (
            <button key={k} type="button" aria-pressed={on} onClick={() => onChange(p)}
              className={cn("inline-flex h-9 items-center rounded-full bg-card px-3.5 text-[13px] font-medium shadow-[0_1px_2px_oklch(0.2_0.02_165/0.06)] ring-1 ring-foreground/5 transition-colors",
                on ? "bg-primary text-primary-foreground ring-primary" : "text-foreground/80 hover:text-foreground")}>
              {labels[k]}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2">
        <Input type="date" className="h-9 w-[152px] text-base md:h-8 md:w-[140px] md:text-[13px]" value={period.from} max={period.to} aria-label="Data inicial" onChange={(e) => e.target.value && onChange({ ...period, from: e.target.value })} />
        <span className="text-muted-foreground">até</span>
        <Input type="date" className="h-9 w-[152px] text-base md:h-8 md:w-[140px] md:text-[13px]" value={period.to} min={period.from} aria-label="Data final" onChange={(e) => e.target.value && onChange({ ...period, to: e.target.value })} />
      </div>
    </div>
  );
}
