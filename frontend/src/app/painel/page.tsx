"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarCheck2, CalendarPlus, Copy, Lock, Megaphone, PlayCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { AgendaActionsProvider, useAgendaActions } from "@/components/agenda/agenda-actions";
import { AppointmentCard, AppointmentList } from "@/components/agenda/appointment-card";
import { BlockTimeDialog, NewAppointmentDialog } from "@/components/agenda/dialogs";
import { Elapsed } from "@/components/agenda/elapsed";
import { filterByStatus, StatusFilter, type StatusGroup } from "@/components/agenda/status-filter";
import { DepositsToCheck } from "@/components/agenda/deposits-to-check";
import { UpcomingDays } from "@/components/agenda/upcoming-days";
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
  const [group, setGroup] = useState<StatusGroup>("all");
  const dash = useQuery({ queryKey: qk.dashboard(today), queryFn: () => api<Dashboard>("/reports/dashboard/", { query: { date: today } }), refetchInterval: 60_000 });
  const list = useAppointments({ date: today });
  const hour = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hourCycle: "h23", timeZone: tz }).format(new Date()));
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const c = dash.data?.counts;
  const next = dash.data?.next_appointment;

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] text-muted-foreground first-letter:uppercase">{greeting}, {session.user.full_name.split(" ")[0]} · {longDay(new Date(), tz)}</p>
          <h1 className="mt-0.5 font-heading text-[26px] leading-tight font-extrabold tracking-[-0.01em]">
            {!c ? "Seu dia" : c.total === 0 ? "Agenda livre hoje" : `${c.total} ${c.total === 1 ? "agendamento" : "agendamentos"} hoje`}
          </h1>
        </div>
        <div className="flex gap-2">
          {(can("availability.manage_own") || can("availability.manage_all")) && !readOnly && (
            <Button size="icon" variant="outline" onClick={() => setBlockOpen(true)} aria-label="Bloquear horário" title="Bloquear horário"><Lock /></Button>
          )}
          <Button size="icon" variant="outline" aria-label="Copiar meu link" title="Copiar meu link"
            onClick={async () => { await navigator.clipboard.writeText(tenant!.public_url); toast.success("Link copiado"); }}><Copy /></Button>
          {can("agenda.manage") && !readOnly && (
            <Button onClick={() => setNewOpen(true)}><CalendarPlus /> Agendar</Button>
          )}
        </div>
      </div>

      {dash.error ? <ErrorState error={dash.error} onRetry={() => dash.refetch()} /> : (
        <div className="surface grid grid-cols-3 divide-x divide-foreground/5">
          <DayStat label="A atender" value={c ? c.waiting + c.confirmed + c.pending : null} hint={c?.waiting ? `${c.waiting} na recepção` : undefined} />
          <DayStat label="Atendendo" value={c ? c.in_progress : null} hint={c ? `${c.completed} finalizado(s)` : undefined} />
          {dash.data?.received_revenue !== null ? (
            <DayStat label="Recebido" value={dash.data ? short(money(dash.data.received_revenue)) : null} accent
              hint={dash.data?.expected_revenue != null ? `de ${short(money(dash.data.expected_revenue))}` : undefined} />
          ) : <DayStat label="Finalizados" value={c ? c.completed : null} />}
        </div>
      )}

      {can("finance.register_payment") && <DepositsToCheck tz={tz} today={today} onOpen={open} />}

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
        {!!list.data?.results.length && <StatusFilter items={list.data.results} value={group} onChange={setGroup} className="mb-3" />}
        {list.isLoading ? <ListSkeleton /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> :
          !list.data?.results.length ? (
            <EmptyState icon={CalendarCheck2} title="Nenhum agendamento hoje" description="Compartilhe seu link para receber agendamentos online."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="outline" size="sm" onClick={async () => { await navigator.clipboard.writeText(tenant!.public_url); toast.success("Link copiado"); }}><Copy /> Copiar meu link</Button>
                  <Button size="sm" render={<Link href="/painel/divulgar" />}><Megaphone /> Criar arte para postar</Button>
                </div>
              } />
          ) : (
            !filterByStatus(list.data.results, group).length ? (
              <p className="surface px-4 py-6 text-center text-[13px] text-muted-foreground">Nenhum agendamento nesta situação.</p>
            ) :
            <AppointmentList>
              {filterByStatus(list.data.results, group).map((a) => (
                <AppointmentCard key={a.id} appt={a} tz={tz} onOpen={open} onQuick={readOnly ? undefined : quick}
                  canOperate={perms.canOperate} canPay={perms.canPay} showMoney={perms.showMoney} showProfessional={can("agenda.view_all")} />
              ))}
            </AppointmentList>
          )}
      </section>

      <UpcomingDays tz={tz} today={today} onOpen={open} showProfessional={can("agenda.view_all")} />

      <NewAppointmentDialog open={newOpen} onOpenChange={setNewOpen} defaultDate={today} />
      <BlockTimeDialog open={blockOpen} onOpenChange={setBlockOpen} defaultDate={today} />
    </div>
  );
}

/** Valor sem centavos redondos ("R$ 730,00" → "R$ 730") para caber no bloco. */
const short = (v: string) => v.replace(/,00$/, "");

function DayStat({ label, value, hint, accent }: { label: string; value: React.ReactNode | null; hint?: string; accent?: boolean }) {
  return (
    <div className="min-w-0 px-3.5 py-3">
      <p className="truncate text-[12px] text-muted-foreground">{label}</p>
      {value === null ? <div className="mt-1.5 h-6 w-10 animate-pulse rounded bg-muted" /> : (
        <p className={cn("mt-0.5 truncate font-heading text-[21px] leading-tight font-bold tabular", accent && "text-primary")}>{value}</p>
      )}
      {hint && <p className="truncate text-[11px] text-muted-foreground">{hint}</p>}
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
