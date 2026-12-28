"use client";

import { CalendarRange } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import { ScrollRow } from "@/components/shared/scroll-row";
import { addDays, isoDate, timeOf, weekdayOf, WEEKDAYS_SHORT } from "@/lib/format";
import { useAppointments } from "@/lib/queries";
import type { Appointment } from "@/lib/types";
import { cn } from "@/lib/utils";

const INACTIVE = new Set(["cancelled", "no_show"]);

/** Próximos 7 dias: quantos agendamentos há em cada dia e os próximos da fila (a partir de amanhã). */
export function UpcomingDays({ tz, today, onOpen, showProfessional }: {
  tz: string; today: string; onOpen: (a: Appointment) => void; showProfessional?: boolean;
}) {
  const from = addDays(today, 1);
  const to = addDays(today, 7);
  const q = useAppointments({ date_from: from, date_to: to });

  const { days, upcoming } = useMemo(() => {
    const active = (q.data?.results ?? []).filter((a) => !INACTIVE.has(a.status));
    const count: Record<string, number> = {};
    for (const a of active) count[isoDate(new Date(a.start_at), tz)] = (count[isoDate(new Date(a.start_at), tz)] ?? 0) + 1;
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(from, i);
      return { iso: d, label: i === 0 ? "Amanhã" : WEEKDAYS_SHORT[weekdayOf(d)], day: d.slice(8, 10), n: count[d] ?? 0 };
    });
    const upcoming = [...active].sort((a, b) => a.start_at.localeCompare(b.start_at)).slice(0, 4);
    return { days, upcoming };
  }, [q.data, tz, from]);

  const total = days.reduce((s, d) => s + d.n, 0);

  return (
    <section>
      <div className="mb-2.5 flex items-baseline justify-between px-1">
        <h2 className="font-heading text-[18px] font-bold tracking-[-0.01em]">Próximos dias</h2>
        <Link href="/painel/agenda?visao=semana" className="text-[13px] font-medium text-primary hover:underline">Ver semana</Link>
      </div>
      <div className="-mx-4 min-w-0 md:mx-0">
        <ScrollRow label="Próximos dias" className="px-4 md:px-0">
          {days.map((d) => (
            <Link key={d.iso} href={`/painel/agenda?data=${d.iso}`} aria-label={`${d.label} ${d.day}: ${d.n} agendamento(s)`}
              className={cn("flex w-[68px] shrink-0 flex-col items-center rounded-2xl py-2.5 transition-colors",
                d.n ? "bg-primary-soft text-primary-soft-foreground" : "surface text-muted-foreground")}>
              <span className="text-[11.5px] font-medium">{d.label}</span>
              <span className="font-heading text-[20px] leading-tight font-bold text-foreground tabular">{d.day}</span>
              {q.isLoading ? <span className="mt-1 h-4 w-6 animate-pulse rounded-full bg-muted" /> : (
                <span className={cn("mt-1 min-w-6 rounded-full px-1.5 text-center text-[11px] font-semibold tabular",
                  d.n ? "bg-primary text-primary-foreground" : "bg-muted")}>{d.n}</span>
              )}
            </Link>
          ))}
        </ScrollRow>
      </div>
      {!q.isLoading && (
        total === 0 ? (
          <p className="mt-2.5 flex items-center gap-2 px-1 text-[13px] text-muted-foreground">
            <CalendarRange className="size-4 shrink-0" /> Nada marcado nos próximos 7 dias ainda.
          </p>
        ) : (
          <ul className="surface mt-2.5 divide-y divide-foreground/5 overflow-hidden">
            {upcoming.map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => onOpen(a)} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/40">
                  <span className="w-[74px] shrink-0 text-[12px] leading-tight text-muted-foreground">
                    <span className="block font-semibold text-foreground">{dayShort(a.start_at, tz, today)}</span>
                    <span className="tabular">{timeOf(a.start_at, tz)}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">{a.customer.name}</span>
                    <span className="block truncate text-[12px] text-muted-foreground">
                      {a.services.join(" + ")}{showProfessional ? ` · ${a.professional.name}` : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )
      )}
    </section>
  );
}

function dayShort(iso: string, tz: string, today: string) {
  const d = isoDate(new Date(iso), tz);
  if (d === addDays(today, 1)) return "Amanhã";
  return `${WEEKDAYS_SHORT[weekdayOf(d)]} ${d.slice(8, 10)}/${d.slice(5, 7)}`;
}
