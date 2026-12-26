"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarCheck2, CalendarPlus, Copy, Lock, PlayCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { AgendaActionsProvider, useAgendaActions } from "@/components/agenda/agenda-actions";
import { AppointmentCard, AppointmentList } from "@/components/agenda/appointment-card";
import { BlockTimeDialog, NewAppointmentDialog } from "@/components/agenda/dialogs";
import { Elapsed } from "@/components/agenda/elapsed";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { useTenantSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { isoDate, longDay, money, timeOf } from "@/lib/format";
import { qk, useAppointments } from "@/lib/queries";
import type { Appointment } from "@/lib/types";
import { cn } from "@/lib/utils";

type Dashboard = {
  date: string;
  counts: Record<"total" | "pending" | "confirmed" | "waiting" | "in_progress" | "completed" | "no_show" | "cancelled", number>;
  expected_revenue: string | null;
  received_revenue: string | null;
  next_appointment: Appointment | null;
  in_progress: Appointment[];
};

function DashboardContent() {
  const { session, tz, tenant, can, readOnly } = useTenantSession();
  const today = isoDate(new Date(), tz);
  const { open, quick, perms } = useAgendaActions();
  const [newOpen, setNewOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const dash = useQuery({ queryKey: qk.dashboard(today), queryFn: () => api<Dashboard>("/reports/dashboard/", { query: { date: today } }), refetchInterval: 60_000 });
  const list = useAppointments({ date: today });
  const hour = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hourCycle: "h23", timeZone: tz }).format(new Date()));
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const c = dash.data?.counts;
  const next = dash.data?.next_appointment;

  return (
    <div className="grid gap-5">
      <div className="relative overflow-hidden rounded-[28px] bg-primary p-4 text-primary-foreground sm:p-5 md:p-6">
        <div aria-hidden className="pointer-events-none absolute -top-16 -right-10 size-48 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[13px] text-primary-foreground/75 first-letter:uppercase">{greeting}, {session.user.full_name.split(" ")[0]} · {longDay(new Date(), tz)}</p>
            <h1 className="mt-1 font-heading text-[28px] leading-tight font-extrabold tracking-[-0.01em] md:text-[32px]">
              {!c ? "Seu dia" : c.total === 0 ? "Agenda livre hoje" : `${c.total} ${c.total === 1 ? "agendamento" : "agendamentos"} hoje`}
            </h1>
            {c && (c.no_show > 0 || c.cancelled > 0) && (
              <p className="mt-0.5 text-[12.5px] text-primary-foreground/70">
                {[c.no_show && `${c.no_show} ausente(s)`, c.cancelled && `${c.cancelled} cancelado(s)`].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>
          <div className="flex gap-2">
            {can("agenda.manage") && !readOnly && (
              <Button size="lg" onClick={() => setNewOpen(true)} className="bg-beak text-beak-foreground shadow-none hover:bg-beak/90"><CalendarPlus /> Agendar</Button>
            )}
            {(can("availability.manage_own") || can("availability.manage_all")) && !readOnly && (
              <Button size="icon-lg" variant="ghost" onClick={() => setBlockOpen(true)} aria-label="Bloquear horário" title="Bloquear horário"
                className="bg-white/15 text-primary-foreground hover:bg-white/25 hover:text-primary-foreground"><Lock /></Button>
            )}
            <Button size="icon-lg" variant="ghost" aria-label="Copiar meu link" title="Copiar meu link"
              className="bg-white/15 text-primary-foreground hover:bg-white/25 hover:text-primary-foreground"
              onClick={async () => { await navigator.clipboard.writeText(tenant!.public_url); toast.success("Link copiado"); }}><Copy /></Button>
          </div>
        </div>

        {dash.error ? <div className="relative mt-4"><ErrorState error={dash.error} onRetry={() => dash.refetch()} /></div> : (
          <div className="relative mt-4 grid grid-cols-3 gap-2 md:mt-5 md:max-w-xl">
            <HeroStat label="A atender" value={c ? c.waiting + c.confirmed + c.pending : null} hint={c?.waiting ? `${c.waiting} na recepção` : undefined} />
            <HeroStat label="Atendendo" value={c ? c.in_progress : null} hint={c ? `${c.completed} finalizado(s)` : undefined} />
            {dash.data?.received_revenue !== null ? (
              <HeroStat label="Recebido" value={dash.data ? short(money(dash.data.received_revenue)) : null}
                hint={dash.data?.expected_revenue != null ? `de ${short(money(dash.data.expected_revenue))}` : undefined} />
            ) : <HeroStat label="Finalizados" value={c ? c.completed : null} />}
          </div>
        )}
      </div>

      {(next || (dash.data?.in_progress.length ?? 0) > 0) && (
        <div className={cn("grid gap-2", (dash.data?.in_progress.length ?? 0) + (next ? 1 : 0) > 1 && "md:grid-cols-2")}>
          {dash.data?.in_progress.map((a) => (
            <button key={a.id} onClick={() => open(a)} className="surface flex items-center gap-3 px-4 py-3 text-left outline-1 -outline-offset-1 outline-primary/30">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary"><PlayCircle className="size-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-[11.5px] font-medium text-primary-soft-foreground">Em atendimento · <Elapsed since={a.started_at!} /></p>
                <p className="truncate text-[14px] font-semibold">{a.customer.name} · {a.services.join(" + ")}</p>
              </div>
            </button>
          ))}
          {next && (
            <button onClick={() => open(next)} className="surface flex items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40">
              <span className="flex h-10 min-w-12 shrink-0 items-center justify-center rounded-xl bg-beak/20 px-2 text-[13px] font-bold text-beak-foreground tabular">{timeOf(next.start_at, tz)}</span>
              <div className="min-w-0 flex-1">
                <p className="text-[11.5px] font-medium text-muted-foreground">Próximo · {next.professional.name}</p>
                <p className="truncate text-[14px] font-semibold">{next.customer.name} · {next.services.join(" + ")}</p>
              </div>
            </button>
          )}
        </div>
      )}

      <section>
        <div className="mb-2.5 flex items-baseline justify-between px-1">
          <h2 className="font-heading text-[18px] font-bold tracking-[-0.01em]">Agenda de hoje</h2>
          <Link href="/painel/agenda" className="text-[13px] font-medium text-primary hover:underline">Ver agenda</Link>
        </div>
        {list.isLoading ? <ListSkeleton /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> :
          !list.data?.results.length ? (
            <EmptyState icon={CalendarCheck2} title="Nenhum agendamento hoje" description="Compartilhe seu link para receber agendamentos online."
              action={<Button variant="outline" size="sm" onClick={async () => { await navigator.clipboard.writeText(tenant!.public_url); toast.success("Link copiado"); }}><Copy /> Copiar meu link</Button>} />
          ) : (
            <AppointmentList>
              {list.data.results.map((a) => (
                <AppointmentCard key={a.id} appt={a} tz={tz} onOpen={open} onQuick={readOnly ? undefined : quick}
                  canOperate={perms.canOperate} canPay={perms.canPay} showMoney={perms.showMoney} showProfessional={can("agenda.view_all")} />
              ))}
            </AppointmentList>
          )}
      </section>

      <NewAppointmentDialog open={newOpen} onOpenChange={setNewOpen} defaultDate={today} />
      <BlockTimeDialog open={blockOpen} onOpenChange={setBlockOpen} defaultDate={today} />
    </div>
  );
}

/** Valor sem centavos redondos ("R$ 730,00" → "R$ 730") para caber no bloco. */
const short = (v: string) => v.replace(/,00$/, "");

function HeroStat({ label, value, hint }: { label: string; value: React.ReactNode | null; hint?: string }) {
  return (
    <div className="min-w-0 rounded-2xl bg-white/12 px-2.5 py-2 md:px-3 md:py-2.5">
      <p className="truncate text-[11.5px] text-primary-foreground/75">{label}</p>
      {value === null ? <div className="mt-1 h-6 w-10 animate-pulse rounded bg-white/20" /> : (
        <p className="mt-0.5 truncate font-heading text-[18px] leading-tight font-bold tabular md:text-[20px]">{value}</p>
      )}
      {hint && <p className="truncate text-[11px] text-primary-foreground/65">{hint}</p>}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <AgendaActionsProvider>
      <DashboardContent />
    </AgendaActionsProvider>
  );
}
