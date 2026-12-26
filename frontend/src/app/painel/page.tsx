"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Ban, CalendarCheck2, CalendarPlus, CheckCheck, CircleDollarSign, Clock, Copy, Hourglass, Lock, PlayCircle, UserX, Wallet,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { AgendaActionsProvider, useAgendaActions } from "@/components/agenda/agenda-actions";
import { AppointmentCard } from "@/components/agenda/appointment-card";
import { BlockTimeDialog, NewAppointmentDialog } from "@/components/agenda/dialogs";
import { Elapsed } from "@/components/agenda/elapsed";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/shared/states";
import { Stat } from "@/components/shared/stat";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useTenantSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { isoDate, longDay, money, timeOf } from "@/lib/format";
import { qk, useAppointments } from "@/lib/queries";
import type { Appointment } from "@/lib/types";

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
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">{greeting}, {session.user.full_name.split(" ")[0]}</h1>
          <p className="text-[13px] capitalize text-muted-foreground">{longDay(new Date(), tz)}</p>
        </div>
        <div className="flex gap-2">
          {can("agenda.manage") && !readOnly && <Button onClick={() => setNewOpen(true)}><CalendarPlus /> Agendar</Button>}
          {(can("availability.manage_own") || can("availability.manage_all")) && !readOnly && (
            <Button variant="outline" onClick={() => setBlockOpen(true)}><Lock /> <span className="hidden sm:inline">Bloquear horário</span></Button>
          )}
          <Button variant="outline" size="icon" className="sm:hidden" aria-label="Copiar meu link"
            onClick={async () => { await navigator.clipboard.writeText(tenant!.public_url); toast.success("Link copiado"); }}><Copy /></Button>
        </div>
      </div>

      {dash.error ? <ErrorState error={dash.error} onRetry={() => dash.refetch()} /> : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          {!c ? Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-[62px] rounded-xl" />) : (
            <>
              <Stat label="Hoje" value={c.total} icon={CalendarCheck2} />
              <Stat label="Aguardando" value={c.waiting + c.confirmed + c.pending} icon={Hourglass} hint={c.waiting ? `${c.waiting} na recepção` : undefined} />
              <Stat label="Em atendimento" value={c.in_progress} icon={PlayCircle} tone={c.in_progress ? "primary" : "default"} />
              <Stat label="Finalizados" value={c.completed} icon={CheckCheck} />
              <Stat label="Ausentes" value={c.no_show} icon={UserX} tone={c.no_show ? "warning" : "muted"} />
              <Stat label="Cancelados" value={c.cancelled} icon={Ban} tone="muted" />
              <Stat label="Receita prevista" value={dash.data?.expected_revenue !== null ? money(dash.data?.expected_revenue) : "—"} icon={Wallet} />
              <Stat label="Recebido" value={dash.data?.received_revenue !== null ? money(dash.data?.received_revenue) : "—"} icon={CircleDollarSign} tone="primary" />
            </>
          )}
        </div>
      )}

      {(next || (dash.data?.in_progress.length ?? 0) > 0) && (
        <div className="grid gap-2 md:grid-cols-2">
          {dash.data?.in_progress.map((a) => (
            <button key={a.id} onClick={() => open(a)} className="flex items-center gap-3 rounded-xl border border-primary/30 bg-primary-soft/50 px-3 py-2.5 text-left">
              <PlayCircle className="size-5 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-primary-soft-foreground">Em atendimento · <Elapsed since={a.started_at!} /></p>
                <p className="truncate text-[13px] font-medium">{a.customer.name} · {a.services.join(" + ")}</p>
              </div>
            </button>
          ))}
          {next && (
            <button onClick={() => open(next)} className="flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left hover:bg-muted/50">
              <Clock className="size-5 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-muted-foreground">Próximo · {timeOf(next.start_at, tz)} · {next.professional.name}</p>
                <p className="truncate text-[13px] font-medium">{next.customer.name} · {next.services.join(" + ")}</p>
              </div>
            </button>
          )}
        </div>
      )}

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Agenda de hoje</h2>
          <Link href="/painel/agenda" className="text-[12.5px] text-primary hover:underline">Ver agenda completa</Link>
        </div>
        {list.isLoading ? <ListSkeleton /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> :
          !list.data?.results.length ? (
            <EmptyState icon={CalendarCheck2} title="Nenhum agendamento hoje" description="Compartilhe seu link para receber agendamentos online."
              action={<Button variant="outline" size="sm" onClick={async () => { await navigator.clipboard.writeText(tenant!.public_url); toast.success("Link copiado"); }}><Copy /> Copiar meu link</Button>} />
          ) : (
            <div className="grid gap-2">
              {list.data.results.map((a) => (
                <AppointmentCard key={a.id} appt={a} tz={tz} onOpen={open} onQuick={readOnly ? undefined : quick}
                  canOperate={perms.canOperate} canPay={perms.canPay} showMoney={perms.showMoney} showProfessional={can("agenda.view_all")} />
              ))}
            </div>
          )}
      </section>

      <NewAppointmentDialog open={newOpen} onOpenChange={setNewOpen} defaultDate={today} />
      <BlockTimeDialog open={blockOpen} onOpenChange={setBlockOpen} defaultDate={today} />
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
