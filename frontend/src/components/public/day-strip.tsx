"use client";

import { useEffect, useRef } from "react";

import { addDays, fmt, weekdayOf } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Faixa horizontal de dias (rolável no celular). */
export function DayStrip({ start, count, value, onChange, isOpen }: {
  start: string; count: number; value: string | null; onChange: (d: string) => void; isOpen: (weekday: number) => boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const days = Array.from({ length: count }, (_, i) => addDays(start, i));
  useEffect(() => {
    ref.current?.querySelector("[aria-pressed=true]")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [value]);
  return (
    <div ref={ref} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 scrollbar-none" role="group" aria-label="Escolha o dia">
      {days.map((d) => {
        const open = isOpen(weekdayOf(d));
        const date = new Date(`${d}T12:00:00Z`);
        return (
          <button key={d} type="button" disabled={!open} aria-pressed={value === d} onClick={() => onChange(d)}
            className={cn(
              "flex w-14 shrink-0 flex-col items-center rounded-xl border py-2 transition-colors",
              open ? "hover:border-primary" : "opacity-40",
              value === d && "border-primary bg-primary text-primary-foreground",
            )}>
            <span className="text-[10.5px] uppercase">{fmt(date, { weekday: "short" }, "UTC").replace(".", "")}</span>
            <span className="text-lg font-semibold leading-tight tabular">{d.slice(8)}</span>
            <span className="text-[10px]">{fmt(date, { month: "short" }, "UTC").replace(".", "")}</span>
          </button>
        );
      })}
    </div>
  );
}
