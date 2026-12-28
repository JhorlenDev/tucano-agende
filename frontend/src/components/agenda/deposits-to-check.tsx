"use client";

import { ChevronRight, QrCode } from "lucide-react";

import { addDays, isoDate, money, timeOf, weekdayOf, WEEKDAYS_SHORT } from "@/lib/format";
import { useAppointments } from "@/lib/queries";
import type { Appointment } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Agendamentos online com sinal via Pix para conferir (ou devolver), de qualquer data. */
export function DepositsToCheck({ tz, today, onOpen }: { tz: string; today: string; onOpen: (a: Appointment) => void }) {
  const q = useAppointments({ deposit_status: "awaiting,reported,refund_pending", status: "pending,cancelled" });
  const items = (q.data?.results ?? []).filter((a) =>
    a.deposit_status === "refund_pending" ? a.status === "cancelled" : a.status === "pending");
  if (!items.length) return null;
  const toCheck = items.filter((a) => a.deposit_status === "reported").length;
  return (
    <section aria-labelledby="h-deposits" className="overflow-hidden rounded-2xl bg-amber-50 ring-1 ring-amber-200/70">
      <div className="flex items-center gap-2 px-4 pt-3 pb-2">
        <QrCode className="size-4 text-amber-700" />
        <h2 id="h-deposits" className="font-heading text-[15px] font-bold text-amber-950">Sinais via Pix</h2>
        {toCheck > 0 && <span className="rounded-full bg-amber-400 px-2 text-[11px] font-bold text-amber-950">{toCheck} para conferir</span>}
      </div>
      <ul className="divide-y divide-amber-200/60">
        {items.map((a) => (
          <li key={a.id}>
            <button type="button" onClick={() => onOpen(a)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-amber-100/60">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold text-amber-950">{a.customer.name} · {money(a.deposit_amount)}</span>
                <span className="block truncate text-[12px] text-amber-900/75">{when(a.start_at, tz, today)} · {a.services.join(" + ")}</span>
              </span>
              <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                a.deposit_status === "reported" ? "bg-amber-400 text-amber-950" : a.deposit_status === "refund_pending" ? "bg-red-100 text-red-700" : "bg-white text-amber-800")}>
                {a.deposit_status === "reported" ? "Cliente pagou" : a.deposit_status === "refund_pending" ? "Devolver?" : "Aguardando"}
              </span>
              <ChevronRight className="size-4 shrink-0 text-amber-700/60" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function when(iso: string, tz: string, today: string) {
  const d = isoDate(new Date(iso), tz);
  const day = d === today ? "Hoje" : d === addDays(today, 1) ? "Amanhã" : `${WEEKDAYS_SHORT[weekdayOf(d)]} ${d.slice(8, 10)}/${d.slice(5, 7)}`;
  return `${day} ${timeOf(iso, tz)}`;
}
