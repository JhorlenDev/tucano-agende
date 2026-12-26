"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarOff, Lock, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { BlockTimeDialog } from "@/components/agenda/dialogs";
import { Field, NativeSelect } from "@/components/shared/field";
import { PageHeader, Section } from "@/components/shared/page-header";
import { EmptyState, ListSkeleton, Spinner } from "@/components/shared/states";
import { hoursPayload, WeekEditor } from "@/components/shared/week-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTenantSession } from "@/hooks/use-session";
import { api, errorMessage, type Paginated } from "@/lib/api";
import { dateOf, fmt, isoDate } from "@/lib/format";
import { useProfessionals } from "@/lib/queries";
import type { Holiday, Hours, TimeOff } from "@/lib/types";

function useSaver() {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    try { await fn(); toast.success(msg); } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  return { busy, run };
}

export default function AvailabilityPage() {
  const { can, active, tz, readOnly } = useTenantSession();
  const qc = useQueryClient();
  const manageAll = can("availability.manage_all");
  const settings = can("settings.manage");
  const { data: professionals } = useProfessionals();
  const [prof, setProf] = useState<string>(active.professional_id ?? "");
  useEffect(() => { if (!prof && professionals?.length && manageAll) setProf(professionals[0].id); }, [professionals, prof, manageAll]);

  const business = useQuery({ queryKey: ["business-hours"], queryFn: () => api<Hours[]>("/tenants/current/business-hours/") });
  const [bh, setBh] = useState<Hours[]>([]);
  useEffect(() => { if (business.data) setBh(business.data); }, [business.data]);

  const personal = useQuery({ queryKey: ["working-hours", prof], queryFn: () => api<Hours[]>(`/availability/working-hours/${prof}/`), enabled: !!prof });
  const [wh, setWh] = useState<Hours[]>([]);
  useEffect(() => { if (personal.data) setWh(personal.data); }, [personal.data]);

  const holidays = useQuery({ queryKey: ["holidays"], queryFn: () => api<Holiday[]>("/availability/holidays/") });
  const today = isoDate(new Date(), tz);
  const offs = useQuery({ queryKey: ["time-offs", "upcoming"], queryFn: () => api<Paginated<TimeOff>>("/availability/time-offs/", { query: { start: `${today}T00:00:00`, page_size: 100, ordering: "start_at" } }) });

  const saverBh = useSaver();
  const saverWh = useSaver();
  const [hDate, setHDate] = useState("");
  const [hName, setHName] = useState("");
  const [blockOpen, setBlockOpen] = useState(false);
  const editable = !readOnly;
  const canEditPersonal = editable && (manageAll || (prof === active.professional_id && can("availability.manage_own")));

  return (
    <div className="grid gap-4">
      <PageHeader title="Disponibilidade" description="Horários usados pelo motor de agendamento."
        actions={editable && <Button variant="outline" onClick={() => setBlockOpen(true)}><Lock /> Bloquear horário</Button>} />

      {settings && (
        <Section title="Horário de funcionamento" description="Nenhum agendamento é oferecido fora destes horários."
          actions={editable && <Button size="sm" disabled={saverBh.busy} onClick={() => saverBh.run(async () => {
            await api("/tenants/current/business-hours/", { method: "PUT", body: hoursPayload(bh) });
            qc.invalidateQueries({ queryKey: ["business-hours"] });
          }, "Horário de funcionamento salvo")}>{saverBh.busy && <Spinner />} Salvar</Button>}>
          {business.isLoading ? <ListSkeleton rows={3} /> : <WeekEditor value={bh} onChange={setBh} disabled={!editable} />}
        </Section>
      )}

      {prof && (
        <Section title="Jornada individual" description="Sem jornada própria, o profissional segue o horário do estabelecimento. Use intervalos para almoço."
          actions={canEditPersonal && <Button size="sm" disabled={saverWh.busy} onClick={() => saverWh.run(async () => {
            await api(`/availability/working-hours/${prof}/`, { method: "PUT", body: hoursPayload(wh) });
            qc.invalidateQueries({ queryKey: ["working-hours", prof] });
          }, "Jornada salva")}>{saverWh.busy && <Spinner />} Salvar</Button>}>
          {manageAll && (
            <Field label="Profissional" className="mb-3 max-w-xs">
              <NativeSelect value={prof} onChange={(e) => setProf(e.target.value)}>
                {(professionals ?? []).filter((p) => p.is_active).map((p) => <option key={p.id} value={p.id}>{p.public_name}</option>)}
              </NativeSelect>
            </Field>
          )}
          {personal.isLoading ? <ListSkeleton rows={3} /> : (
            <>
              {!wh.length && <p className="mb-2 rounded-lg bg-muted px-3 py-2 text-[12.5px] text-muted-foreground">Seguindo o horário do estabelecimento.</p>}
              <WeekEditor value={wh} onChange={setWh} disabled={!canEditPersonal} />
              {canEditPersonal && wh.length > 0 && <Button variant="link" size="xs" className="mt-1 px-0" onClick={() => setWh([])}>Usar o horário do estabelecimento</Button>}
            </>
          )}
        </Section>
      )}

      <Section title="Folgas, férias e bloqueios" description="Próximos bloqueios de agenda.">
        {offs.isLoading ? <ListSkeleton rows={2} /> : !offs.data?.results.length ? <EmptyState icon={CalendarOff} title="Nenhum bloqueio programado" /> : (
          <ul className="divide-y overflow-hidden surface">
            {offs.data.results.map((o) => (
              <li key={o.id} className="flex items-center gap-2 px-3 py-2 text-[13px]">
                <span className="flex-1">
                  <span className="font-medium">{{ block: "Bloqueio", break: "Intervalo", day_off: "Folga", vacation: "Férias" }[o.kind]}</span>
                  <span className="text-muted-foreground"> · {o.professional_name ?? "Todos"} · {fmt(o.start_at, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }, tz)} → {fmt(o.end_at, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }, tz)}</span>
                  {o.reason && <span className="text-muted-foreground"> · {o.reason}</span>}
                </span>
                {editable && (manageAll || o.professional_id === active.professional_id) && (
                  <Button variant="ghost" size="icon-xs" aria-label="Remover" onClick={async () => {
                    try { await api(`/availability/time-offs/${o.id}/`, { method: "DELETE" }); offs.refetch(); toast.success("Removido"); } catch (err) { toast.error(errorMessage(err)); }
                  }}><Trash2 /></Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>

      {manageAll && (
        <Section title="Feriados" description="Dias em que o estabelecimento fica fechado.">
          {editable && (
            <div className="mb-3 flex flex-wrap items-end gap-2">
              <Field label="Data" htmlFor="h-date"><Input id="h-date" type="date" value={hDate} onChange={(e) => setHDate(e.target.value)} /></Field>
              <Field label="Nome" htmlFor="h-name" className="min-w-40 flex-1"><Input id="h-name" value={hName} onChange={(e) => setHName(e.target.value)} placeholder="Ex.: Natal" /></Field>
              <Button disabled={!hDate || !hName} onClick={async () => {
                try { await api("/availability/holidays/", { body: { date: hDate, name: hName, closed: true } }); setHDate(""); setHName(""); holidays.refetch(); toast.success("Feriado adicionado"); } catch (err) { toast.error(errorMessage(err)); }
              }}><Plus /> Adicionar</Button>
            </div>
          )}
          {!holidays.data?.length ? <p className="text-[13px] text-muted-foreground">Nenhum feriado cadastrado.</p> : (
            <ul className="divide-y overflow-hidden surface">
              {holidays.data.map((h) => (
                <li key={h.id} className="flex items-center justify-between px-3 py-2 text-[13px]">
                  <span><span className="font-medium tabular">{dateOf(`${h.date}T12:00:00`)}</span> · {h.name}</span>
                  {editable && <Button variant="ghost" size="icon-xs" aria-label="Remover feriado" onClick={async () => { await api(`/availability/holidays/${h.id}/`, { method: "DELETE" }); holidays.refetch(); }}><Trash2 /></Button>}
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      <BlockTimeDialog open={blockOpen} onOpenChange={(o) => { setBlockOpen(o); if (!o) offs.refetch(); }} defaultDate={today} />
    </div>
  );
}
