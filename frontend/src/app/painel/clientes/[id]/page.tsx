"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarPlus, MessageCircle, Pencil, ShieldOff } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { AgendaActionsProvider, useAgendaActions } from "@/components/agenda/agenda-actions";
import { AppointmentCard } from "@/components/agenda/appointment-card";
import { ConfirmDialog } from "@/components/shared/confirm";
import { CustomerFormDialog } from "@/components/shared/customer-form";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/shared/states";
import { Stat } from "@/components/shared/stat";
import { Button } from "@/components/ui/button";
import { useTenantSession } from "@/hooks/use-session";
import { api, errorMessage } from "@/lib/api";
import { dateOf, money, phoneMask, whatsappLink } from "@/lib/format";
import { qk } from "@/lib/queries";
import type { Appointment, Customer } from "@/lib/types";

function CustomerDetail() {
  const { id } = useParams<{ id: string }>();
  const { tz, can, readOnly } = useTenantSession();
  const qc = useQueryClient();
  const { open, quick, perms } = useAgendaActions();
  const [edit, setEdit] = useState(false);
  const [anon, setAnon] = useState(false);
  const customer = useQuery({ queryKey: qk.customer(id), queryFn: () => api<Customer>(`/customers/${id}/`) });
  const history = useQuery({ queryKey: ["customer-history", id], queryFn: () => api<Appointment[]>(`/customers/${id}/history/`) });

  if (customer.error) return <ErrorState error={customer.error} onRetry={() => customer.refetch()} />;
  if (!customer.data) return <ListSkeleton rows={5} />;
  const c = customer.data;
  const services = Object.entries(
    (history.data ?? []).filter((a) => a.status === "completed").flatMap((a) => a.services).reduce<Record<string, number>>((acc, s) => ({ ...acc, [s]: (acc[s] ?? 0) + 1 }), {}),
  ).sort((a, b) => b[1] - a[1]);

  return (
    <div className="grid gap-4">
      <Link href="/painel/clientes" className="inline-flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Clientes</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold">{c.name}</h1>
          <p className="text-[13px] text-muted-foreground">{phoneMask(c.phone)}{c.email && ` · ${c.email}`}{c.birthday && ` · aniversário ${dateOf(`${c.birthday}T12:00:00`)}`}</p>
        </div>
        <div className="flex gap-2">
          {!c.anonymized_at && <Button variant="outline" size="sm" render={<a href={whatsappLink(c.phone)} target="_blank" rel="noreferrer" />}><MessageCircle /> WhatsApp</Button>}
          {can("customers.manage") && !readOnly && !c.anonymized_at && <Button variant="outline" size="sm" onClick={() => setEdit(true)}><Pencil /> Editar</Button>}
          {can("agenda.manage") && <Button size="sm" render={<Link href="/painel/agenda" />}><CalendarPlus /> Agendar</Button>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Stat label="Atendimentos" value={c.visits ?? 0} />
        {can("finance.view") && <Stat label="Total gasto" value={money(c.total_spent ?? 0)} />}
        <Stat label="Último" value={c.last_visit ? dateOf(c.last_visit, tz) : "—"} />
        <Stat label="Ausências" value={c.no_shows ?? 0} tone={(c.no_shows ?? 0) > 0 ? "warning" : "muted"} />
        <Stat label="Cancelamentos" value={c.cancellations ?? 0} tone="muted" />
      </div>

      {c.notes && <p className="rounded-xl border bg-amber-50/60 px-3 py-2 text-[13px]"><span className="font-medium">Observações: </span>{c.notes}</p>}

      {services.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {services.map(([name, n]) => <span key={name} className="rounded-full bg-muted px-2.5 py-1 text-[12px]">{name} · {n}x</span>)}
        </div>
      )}

      <section>
        <h2 className="mb-2 text-sm font-semibold">Histórico</h2>
        {history.isLoading ? <ListSkeleton /> : !history.data?.length ? <EmptyState title="Sem atendimentos" /> : (
          <div className="grid gap-2">
            {history.data.map((a) => (
              <div key={a.id}>
                <p className="mb-1 text-[11px] text-muted-foreground">{dateOf(a.start_at, tz)}</p>
                <AppointmentCard appt={a} tz={tz} onOpen={open} onQuick={readOnly ? undefined : quick} canOperate={perms.canOperate} canPay={perms.canPay} showMoney={perms.showMoney} />
              </div>
            ))}
          </div>
        )}
      </section>

      {can("team.manage") && !c.anonymized_at && (
        <div className="rounded-xl border border-dashed p-3 text-[12.5px] text-muted-foreground">
          <p className="mb-2">LGPD: a anonimização remove nome, telefone, e-mail e observações, mantendo o histórico financeiro sem identificação.</p>
          <Button variant="destructive" size="sm" onClick={() => setAnon(true)}><ShieldOff /> Anonimizar cliente</Button>
        </div>
      )}

      <CustomerFormDialog open={edit} onOpenChange={setEdit} customer={c} />
      <ConfirmDialog open={anon} onOpenChange={setAnon} title="Anonimizar cliente?" description="Esta ação não pode ser desfeita." destructive confirmLabel="Anonimizar"
        onConfirm={async () => {
          try {
            await api(`/customers/${c.id}/anonymize/`, { method: "POST" });
            toast.success("Cliente anonimizado");
            qc.invalidateQueries({ queryKey: qk.customer(c.id) });
          } catch (err) { toast.error(errorMessage(err)); }
        }} />
    </div>
  );
}

export default function CustomerPage() {
  return <AgendaActionsProvider><CustomerDetail /></AgendaActionsProvider>;
}
