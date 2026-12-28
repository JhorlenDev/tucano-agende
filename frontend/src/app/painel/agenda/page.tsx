"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarPlus, ChevronLeft, ChevronRight, Filter, Lock, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { toast } from "sonner";

import { AgendaActionsProvider, useAgendaActions } from "@/components/agenda/agenda-actions";
import { AppointmentCard, AppointmentList } from "@/components/agenda/appointment-card";
import { filterByStatus, StatusFilter, type StatusGroup } from "@/components/agenda/status-filter";
import { BlockTimeDialog, NewAppointmentDialog } from "@/components/agenda/dialogs";
import { NativeSelect } from "@/components/shared/field";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/shared/states";
import { STATUS_DOT, STATUS_LABEL } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTenantSession } from "@/hooks/use-session";
import { api, errorMessage, type Paginated } from "@/lib/api";
import { addDays, dayLabel, fmt, isoDate, longDay, parseIsoDate, timeOf, weekdayOf, WEEKDAYS_SHORT } from "@/lib/format";
import { useAppointments, useProfessionals } from "@/lib/queries";
import type { Appointment, AppointmentStatus, TimeOff } from "@/lib/types";
import { cn } from "@/lib/utils";

type View = "day" | "week" | "month" | "list" | "team";

function monthGrid(anchor: string) {
  const first = `${anchor.slice(0, 8)}01`;
  const start = addDays(first, -weekdayOf(first));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

function AgendaContent() {
  const { tz, can, active, readOnly } = useTenantSession();
  const today = isoDate(new Date(), tz);
  const viewAll = can("agenda.view_all");
  const search = useSearchParams();
  const [view, setView] = useState<View>(() => (search.get("visao") === "semana" ? "week" : search.get("visao") === "mes" ? "month" : "day"));
  const [date, setDate] = useState(() => {
    const d = search.get("data");
    return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : today;
  });
  const [prof, setProf] = useState("");
  const [status, setStatus] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [group, setGroup] = useState<StatusGroup>("all");
  const [newOpen, setNewOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const { open, quick, perms } = useAgendaActions();
  const { data: professionals } = useProfessionals();

  const range = useMemo(() => {
    if (view === "week") { const s = addDays(date, -weekdayOf(date)); return { from: s, to: addDays(s, 6) }; }
    if (view === "month") { const g = monthGrid(date); return { from: g[0], to: g[41] }; }
    if (view === "list") return { from: date, to: addDays(date, 30) };
    return { from: date, to: date };
  }, [view, date]);

  const params = { date_from: range.from, date_to: range.to, professional: prof || undefined, status: status || undefined };
  const appts = useAppointments(params);
  const offs = useQuery({
    queryKey: ["time-offs", range.from, range.to],
    queryFn: () => api<Paginated<TimeOff>>("/availability/time-offs/", { query: { start: `${range.from}T00:00:00`, end: `${range.to}T23:59:59`, page_size: 200 } }),
  });

  const byDay = useMemo(() => {
    const map: Record<string, Appointment[]> = {};
    for (const a of appts.data?.results ?? []) (map[isoDate(new Date(a.start_at), tz)] ??= []).push(a);
    return map;
  }, [appts.data, tz]);

  const step = (dir: number) => {
    if (view === "month") {
      const [y, m] = date.split("-").map(Number);
      const d = new Date(Date.UTC(y, m - 1 + dir, 1));
      setDate(d.toISOString().slice(0, 10));
    } else setDate(addDays(date, dir * (view === "week" ? 7 : view === "list" ? 30 : 1)));
  };

  const title = view === "month"
    ? fmt(parseIsoDate(date), { month: "long", year: "numeric" })
    : view === "week" ? `${dayLabel(parseIsoDate(range.from))} – ${dayLabel(parseIsoDate(range.to))}`
      : view === "list" ? `A partir de ${dayLabel(parseIsoDate(date))}` : longDay(parseIsoDate(date));

  const cardProps = { tz, onOpen: open, onQuick: readOnly ? undefined : quick, canOperate: perms.canOperate, canPay: perms.canPay, showMoney: perms.showMoney };
  const dayOffs = (d: string) => (offs.data?.results ?? []).filter((o) => isoDate(new Date(o.start_at), tz) <= d && isoDate(new Date(o.end_at), tz) >= d)
    .filter((o) => !prof || !o.professional_id || o.professional_id === prof);

  const removeOff = async (o: TimeOff) => {
    try {
      await api(`/availability/time-offs/${o.id}/`, { method: "DELETE" });
      toast.success("Bloqueio removido");
      offs.refetch();
    } catch (err) { toast.error(errorMessage(err)); }
  };

  const OffItem = ({ o }: { o: TimeOff }) => (
    <div className="flex items-center gap-2 rounded-lg border border-dashed bg-muted/50 px-3 py-1.5 text-[12px] text-muted-foreground">
      <Lock className="size-3.5" />
      <span className="flex-1 truncate">
        {timeOf(o.start_at, tz)}–{timeOf(o.end_at, tz)} · {{ block: "Bloqueio", break: "Intervalo", day_off: "Folga", vacation: "Férias" }[o.kind]}
        {o.professional_name ? ` · ${o.professional_name}` : " · Todos"}{o.reason ? ` · ${o.reason}` : ""}
      </span>
      {(can("availability.manage_all") || o.professional_id === active.professional_id) && !readOnly && (
        <button onClick={() => removeOff(o)} aria-label="Remover bloqueio" className="hover:text-destructive"><Trash2 className="size-3.5" /></button>
      )}
    </div>
  );

  const dayList = (d: string, showEmpty = true) => {
    const items = view === "day" ? filterByStatus(byDay[d] ?? [], group) : byDay[d] ?? [];
    const blocks = dayOffs(d);
    if (view === "day" && group !== "all" && !items.length) return <p className="surface px-4 py-6 text-center text-[13px] text-muted-foreground">Nenhum agendamento nesta situação.</p>;
    if (!items.length && !blocks.length) return showEmpty ? <EmptyState title="Agenda livre" description="Nenhum agendamento para este dia." /> : null;
    return (
      <div className="grid gap-2">
        {blocks.map((o) => <OffItem key={o.id} o={o} />)}
        {items.length > 0 && (
          <AppointmentList>
            {items.map((a) => <AppointmentCard key={a.id} appt={a} showProfessional={viewAll && !prof} {...cardProps} />)}
          </AppointmentList>
        )}
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-heading text-[24px] font-extrabold tracking-[-0.01em]">Agenda</h1>
        <div className="flex gap-2">
          {can("agenda.manage") && !readOnly && <Button onClick={() => setNewOpen(true)}><CalendarPlus /> Agendar</Button>}
          {(can("availability.manage_own") || can("availability.manage_all")) && !readOnly && (
            <Button variant="outline" onClick={() => setBlockOpen(true)}><Lock /> <span className="hidden sm:inline">Bloquear</span></Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Tabs value={view} onValueChange={(v) => setView(v as View)}>
          <TabsList className="h-8">
            <TabsTrigger value="day">Dia</TabsTrigger>
            <TabsTrigger value="week">Semana</TabsTrigger>
            <TabsTrigger value="month">Mês</TabsTrigger>
            <TabsTrigger value="list">Lista</TabsTrigger>
            {viewAll && <TabsTrigger value="team">Equipe</TabsTrigger>}
          </TabsList>
        </Tabs>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon-sm" onClick={() => step(-1)} aria-label="Anterior"><ChevronLeft /></Button>
          <Button variant="outline" size="sm" onClick={() => setDate(today)} disabled={date === today}>Hoje</Button>
          <Button variant="outline" size="icon-sm" onClick={() => step(1)} aria-label="Próximo"><ChevronRight /></Button>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Escolher data"
            className="h-7 rounded-lg border px-2 text-base md:text-[12.5px]" />
        </div>
        <Button variant="ghost" size="sm" className="md:hidden" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}><Filter /> Filtros</Button>
        <div className={cn("w-full gap-2 md:ml-auto md:flex md:w-auto", showFilters ? "grid grid-cols-2" : "hidden")}>
          {viewAll && (
            <NativeSelect value={prof} onChange={(e) => setProf(e.target.value)} aria-label="Profissional" className="md:w-44">
              <option value="">Todos os profissionais</option>
              {(professionals ?? []).filter((p) => p.is_active).map((p) => <option key={p.id} value={p.id}>{p.public_name}</option>)}
            </NativeSelect>
          )}
          <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="md:w-40">
            <option value="">Todos os status</option>
            {(Object.keys(STATUS_LABEL) as AppointmentStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </NativeSelect>
        </div>
      </div>

      <p className="text-[13px] font-medium text-muted-foreground first-letter:uppercase">{title}</p>
      {view === "day" && (byDay[date]?.length ?? 0) > 0 && <StatusFilter items={byDay[date] ?? []} value={group} onChange={setGroup} className="-mt-1.5" />}

      {appts.error ? <ErrorState error={appts.error} onRetry={() => appts.refetch()} /> : appts.isLoading ? <ListSkeleton rows={5} /> : (
        <>
          {view === "day" && dayList(date)}

          {view === "team" && (
            <div className="-mx-3 overflow-x-auto px-3 md:mx-0 md:px-0">
              <div className="flex gap-3" style={{ minWidth: `${Math.max(1, (professionals ?? []).filter((p) => p.is_active).length) * 280}px` }}>
                {(professionals ?? []).filter((p) => p.is_active && (!prof || p.id === prof)).map((p) => {
                  const items = (byDay[date] ?? []).filter((a) => a.professional.id === p.id);
                  return (
                    <div key={p.id} className="w-[280px] shrink-0 md:flex-1">
                      <div className="mb-2 flex items-center justify-between rounded-lg bg-muted px-3 py-1.5">
                        <span className="text-[13px] font-medium">{p.public_name}</span>
                        <span className="text-[11px] text-muted-foreground">{items.length} agend.</span>
                      </div>
                      <div className="grid gap-2">
                        {dayOffs(date).filter((o) => !o.professional_id || o.professional_id === p.id).map((o) => <OffItem key={o.id} o={o} />)}
                        {items.length ? <AppointmentList>{items.map((a) => <AppointmentCard key={a.id} appt={a} showProfessional={false} {...cardProps} />)}</AppointmentList>
                          : <p className="rounded-lg border border-dashed px-3 py-6 text-center text-[12px] text-muted-foreground">Livre</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {view === "week" && (
            <div className="grid gap-3 lg:grid-cols-7 lg:gap-2">
              {Array.from({ length: 7 }, (_, i) => addDays(range.from, i)).map((d) => (
                <div key={d} className="min-w-0">
                  <button onClick={() => { setDate(d); setView("day"); }}
                    className={cn("mb-1.5 flex w-full items-center justify-between rounded-lg px-2 py-1 text-left text-[12.5px] font-medium hover:bg-muted", d === today && "bg-primary-soft text-primary-soft-foreground")}>
                    <span className="inline-block first-letter:uppercase">{dayLabel(parseIsoDate(d))}</span>
                    <span className="text-[11px] text-muted-foreground">{byDay[d]?.length ?? 0}</span>
                  </button>
                  <div className="grid gap-1.5">
                    {(byDay[d] ?? []).map((a) => (
                      <button key={a.id} onClick={() => open(a)} className="flex items-center gap-2 rounded-lg border bg-card px-2 py-1.5 text-left hover:border-foreground/20">
                        <span className={cn("size-1.5 shrink-0 rounded-full", STATUS_DOT[a.status])} />
                        <span className="text-[12px] font-semibold tabular">{timeOf(a.start_at, tz)}</span>
                        <span className="truncate text-[12px]">{a.customer.name}</span>
                      </button>
                    ))}
                    {!byDay[d]?.length && <p className="px-2 text-[11px] text-muted-foreground">—</p>}
                  </div>
                </div>
              ))}
            </div>
          )}

          {view === "month" && (
            <div className="overflow-hidden rounded-xl border">
              <div className="grid grid-cols-7 border-b bg-muted/50 text-center text-[11px] font-medium text-muted-foreground">
                {WEEKDAYS_SHORT.map((w) => <div key={w} className="py-1.5">{w}</div>)}
              </div>
              <div className="grid grid-cols-7">
                {monthGrid(date).map((d) => {
                  const items = (byDay[d] ?? []).filter((a) => a.status !== "cancelled");
                  const inMonth = d.slice(0, 7) === date.slice(0, 7);
                  return (
                    <button key={d} onClick={() => { setDate(d); setView("day"); }}
                      className={cn("min-h-16 border-r border-b p-1.5 text-left hover:bg-muted/60 sm:min-h-20", !inMonth && "bg-muted/30 text-muted-foreground")}>
                      <span className={cn("inline-grid size-6 place-items-center rounded-full text-[12px]", d === today && "bg-primary font-semibold text-primary-foreground")}>{Number(d.slice(8))}</span>
                      {items.length > 0 && (
                        <div className="mt-1">
                          <span className="rounded bg-primary-soft px-1 text-[10.5px] font-medium text-primary-soft-foreground">{items.length} <span className="hidden sm:inline">agend.</span></span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {view === "list" && (
            Object.keys(byDay).length === 0 ? <EmptyState title="Nenhum agendamento nos próximos 30 dias" /> : (
              <div className="grid gap-4">
                {Object.keys(byDay).sort().map((d) => (
                  <div key={d}>
                    <p className="mb-1.5 text-[12.5px] font-semibold first-letter:uppercase">{longDay(parseIsoDate(d))}</p>
                    {dayList(d, false)}
                  </div>
                ))}
              </div>
            )
          )}
        </>
      )}

      <NewAppointmentDialog open={newOpen} onOpenChange={setNewOpen} defaultDate={date < today ? today : date} defaultProfessional={prof || undefined} />
      <BlockTimeDialog open={blockOpen} onOpenChange={setBlockOpen} defaultDate={date} />
    </div>
  );
}

export default function AgendaPage() {
  return (
    <AgendaActionsProvider>
      <Suspense>
        <AgendaContent />
      </Suspense>
    </AgendaActionsProvider>
  );
}
