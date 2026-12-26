"use client";

import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WEEKDAYS } from "@/lib/format";
import type { Hours } from "@/lib/types";

/** Editor de horários semanais com vários intervalos por dia (ex.: manhã e tarde). */
export function WeekEditor({ value, onChange, disabled }: { value: Hours[]; onChange: (v: Hours[]) => void; disabled?: boolean }) {
  const byDay = (d: number) => value.map((h, i) => ({ ...h, i })).filter((h) => h.weekday === d);
  const update = (i: number, patch: Partial<Hours>) => onChange(value.map((h, j) => (j === i ? { ...h, ...patch } : h)));
  return (
    <div className="-mx-1 divide-y">
      {WEEKDAYS.map((label, d) => {
        const rows = byDay(d);
        return (
          <div key={d} className="flex flex-wrap items-start gap-x-3 gap-y-1.5 px-1 py-2.5">
            <span className="w-20 pt-1 text-[13px] font-medium">{label}</span>
            <div className="grid flex-1 gap-1.5">
              {rows.length === 0 && <span className="pt-1 text-[13px] text-muted-foreground">Fechado</span>}
              {rows.map((r) => (
                <div key={r.i} className="flex items-center gap-1.5">
                  <Input type="time" className="h-8 w-[6.75rem]" value={r.start_time.slice(0, 5)} disabled={disabled} aria-label={`${label} início`}
                    onChange={(e) => update(r.i, { start_time: e.target.value })} />
                  <span className="text-muted-foreground">–</span>
                  <Input type="time" className="h-8 w-[6.75rem]" value={r.end_time.slice(0, 5)} disabled={disabled} aria-label={`${label} fim`}
                    onChange={(e) => update(r.i, { end_time: e.target.value })} />
                  <Button variant="ghost" size="icon-xs" disabled={disabled} aria-label="Remover intervalo" onClick={() => onChange(value.filter((_, j) => j !== r.i))}><Trash2 /></Button>
                </div>
              ))}
            </div>
            <Button variant="ghost" size="xs" disabled={disabled} onClick={() => {
              const last = rows[rows.length - 1];
              onChange([...value, last ? { weekday: d, start_time: last.end_time.slice(0, 5) < "13:00" ? "13:00" : last.end_time.slice(0, 5), end_time: "18:00" } : { weekday: d, start_time: "09:00", end_time: "18:00" }]);
            }}><Plus /> {rows.length ? "Intervalo" : "Abrir"}</Button>
          </div>
        );
      })}
    </div>
  );
}

export function hoursPayload(rows: Hours[]) {
  return { hours: rows.map((r) => ({ weekday: r.weekday, start_time: r.start_time.slice(0, 5), end_time: r.end_time.slice(0, 5) })) };
}
