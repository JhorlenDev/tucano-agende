"use client";

import { CalendarDays, CircleCheck, CircleX, Clock } from "lucide-react";

import { ScrollRow } from "@/components/shared/scroll-row";
import type { Appointment, AppointmentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export type StatusGroup = "all" | "open" | "done" | "cancelled";

const GROUPS: Record<Exclude<StatusGroup, "all">, AppointmentStatus[]> = {
  open: ["pending", "confirmed", "waiting", "in_progress"],
  done: ["completed"],
  cancelled: ["cancelled", "no_show"],
};

const ICONS = { all: CalendarDays, open: Clock, done: CircleCheck, cancelled: CircleX };

const LABELS: Record<StatusGroup, string> = { all: "Todos", open: "Em aberto", done: "Finalizados", cancelled: "Cancelados" };

export function filterByStatus(list: Appointment[], group: StatusGroup) {
  return group === "all" ? list : list.filter((a) => GROUPS[group].includes(a.status));
}

/** Filtro rápido por situação, com contagem; "Cancelados" só aparece se houver algum. */
export function StatusFilter({ items, value, onChange, className }: {
  items: Appointment[]; value: StatusGroup; onChange: (g: StatusGroup) => void; className?: string;
}) {
  const groups = (["all", "open", "done", "cancelled"] as StatusGroup[]).filter(
    (g) => g !== "cancelled" || filterByStatus(items, g).length > 0 || value === g,
  );
  return (
    <div className={cn("-mx-4 min-w-0 md:mx-0", className)}>
      <ScrollRow label="Filtrar por situação" className="gap-2 px-4 py-1 md:px-0">
        {groups.map((g) => {
          const on = value === g;
          const n = filterByStatus(items, g).length;
          const Icon = ICONS[g];
          return (
            <button key={g} type="button" aria-pressed={on} onClick={() => onChange(g)}
              className={cn("inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-card px-3.5 text-[13px] font-medium shadow-[0_1px_2px_oklch(0.2_0.02_165/0.06)] ring-1 ring-foreground/5 transition-colors",
                on && "bg-primary text-primary-foreground ring-primary")}>
              <Icon className="size-4" />
              {LABELS[g]}
              <span className={cn("tabular text-[11.5px]", on ? "text-primary-foreground/75" : "text-muted-foreground")}>{n}</span>
            </button>
          );
        })}
      </ScrollRow>
    </div>
  );
}
