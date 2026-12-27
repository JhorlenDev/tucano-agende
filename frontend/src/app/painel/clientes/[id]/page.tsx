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
import { Chip, NameAvatar } from "@/components/shared/visual";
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
      <section className="surface p-4">
        <div className="flex items-center gap-3.5">
          <NameAvatar name={c.name} className="size-16 text-[20px]" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-heading text-[21px] leading-tight font-extrabold">{c.name}</h1>
            <p className="truncate text-[13px] text-muted-foreground">{phoneMask(c.phone)}{c.email && ` · ${c.email}`}</p>
            {c.birthday && <p className="text-[12px] text-muted-foreground">Aniversário {dateOf(`${c.birthday}T12:00:00`).slice(0, 5)}</p>}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 divide-x divide-foreground/5 rounded-2xl bg-muted/50 py-2.5 text-center">
          <div><p className="text-[18px] font-bold tabular">{c.visits ?? 0}</p><p className="text-[11.5px] text-muted-foreground">visitas</p></div>
          {can("finance.view") ? (
            <div><p className="text-[18px] font-bold tabular">{money(c.total_spent ?? 0).replace(/,00$/, "")}</p><p className="text-[11.5px] text-muted-foreground">total gasto</p></div>
          ) : (
            <div><p className="text-[18px] font-bold tabular">{c.cancellations ?? 0}</p><p className="text-[11.5px] text-muted-foreground">cancelamentos</p></div>
          )}
          <div><p className="text-[18px] font-bold tabular">{c.last_visit ? dateOf(c.last_visit, tz).slice(0, 5) : "—"}</p><p className="text-[11.5px] text-muted-foreground">última visita</p></div>
        </div>
        {((c.no_shows ?? 0) > 0 || (can("finance.view") && (c.cancellations ?? 0) > 0)) && (
          <p className="mt-2.5 flex flex-wrap gap-1.5">
            {(c.no_shows ?? 0) > 0 && <Chip tone="orange">{c.no_shows} {c.no_shows === 1 ? "ausência" : "ausências"}</Chip>}
            {can("finance.view") && (c.cancellations ?? 0) > 0 && <Chip tone="zinc">{c.cancellations} {c.cancellations === 1 ? "cancelamento" : "cancelamentos"}</Chip>}
          </p>
        )}
        <div className="mt-4 grid grid-cols-3 gap-2">
          {!c.anonymized_at ? <Button variant="outline" render={<a href={whatsappLink(c.phone)} target="_blank" rel="noreferrer" />}><MessageCircle /> WhatsApp</Button> : <span />}
          {can("customers.manage") && !readOnly && !c.anonymized_at ? <Button variant="outline" onClick={() => setEdit(true)}><Pencil /> Editar</Button> : <span />}
          {can("agenda.manage") && <Button render={<Link href="/painel/agenda" />}><CalendarPlus /> Agendar</Button>}
        </div>
      </section>

      {c.notes && <p className="rounded-2xl bg-amber-50 px-4 py-3 text-[13px] text-amber-950 ring-1 ring-amber-200/60"><span className="font-medium">Observações: </span>{c.notes}</p>}

      {services.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {services.map(([name, n]) => <Chip key={name} tone="primary">{name} · {n}x</Chip>)}
        </div>
      )}

      <section>
        <h2 className="mb-2.5 px-1 font-heading text-[17px] font-bold">Histórico</h2>
        {history.isLoading ? <ListSkeleton /> : !history.data?.length ? <EmptyState title="Sem atendimentos" /> : (
          <div className="grid gap-2">
            {history.data.map((a) => (
              <div key={a.id}>
                <p className="mb-1 px-1 text-[12px] font-medium text-muted-foreground">{dateOf(a.start_at, tz)}</p>
                <AppointmentCard appt={a} tz={tz} showCustomer={false} onOpen={open} onQuick={readOnly ? undefined : quick} canOperate={perms.canOperate} canPay={perms.canPay} showMoney={perms.showMoney} />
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
