"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Trash2, UserPlus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Field, NativeSelect } from "@/components/shared/field";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { Spinner } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useTenantSession } from "@/hooks/use-session";
import { api, errorMessage } from "@/lib/api";
import { isoDate, minutes, money, phoneMask, tzOffset } from "@/lib/format";
import {
  useAppointmentAction, useAvailability, useCustomers, useInvalidateAgenda, useProfessionals, useServices,
} from "@/lib/queries";
import type { Appointment, AppointmentDetail } from "@/lib/types";
import { cn } from "@/lib/utils";

import { SlotPicker } from "./slot-picker";

const METHODS = [
  { value: "pix", label: "Pix" },
  { value: "cash", label: "Dinheiro" },
  { value: "credit_card", label: "Crédito" },
  { value: "debit_card", label: "Débito" },
  { value: "other", label: "Outros" },
];

const toNumber = (v: string) => Number((v || "0").replace(",", "."));
const toMoneyString = (n: number) => n.toFixed(2);

/* ------------------------------------------------------------------ Finalizar */
export function FinishDialog({ appt, open, onOpenChange, onDone }: {
  appt: Appointment | AppointmentDetail | null; open: boolean; onOpenChange: (o: boolean) => void; onDone?: (a: AppointmentDetail) => void;
}) {
  const { can } = useTenantSession();
  const { data: services } = useServices();
  const action = useAppointmentAction();
  const [selected, setSelected] = useState<string[]>([]);
  const [discount, setDiscount] = useState("");
  const [surcharge, setSurcharge] = useState("");
  const [notes, setNotes] = useState("");

  const original = useMemo(() => {
    if (!appt || !services) return [];
    if ("items" in appt) return appt.items.map((i) => i.service).filter(Boolean) as string[];
    return services.filter((s) => appt.services.includes(s.name)).map((s) => s.id);
  }, [appt, services]);
  useEffect(() => {
    if (open) {
      setSelected(original);
      setDiscount("");
      setSurcharge("");
      setNotes("");
    }
  }, [open, original]);

  if (!appt) return null;
  const subtotal = (services ?? []).filter((s) => selected.includes(s.id)).reduce((acc, s) => acc + Number(s.price), 0);
  const total = subtotal - toNumber(discount) + toNumber(surcharge);
  const changed = selected.length !== original.length || selected.some((s) => !original.includes(s));

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title="Finalizar atendimento" description={`${appt.customer.name} · ${appt.professional.name}`}>
      <div className="grid gap-4">
        <Field label="Serviços realizados">
          <div className="max-h-48 divide-y overflow-y-auto rounded-lg border">
            {(services ?? []).filter((s) => s.is_active || selected.includes(s.id)).map((s) => (
              <label key={s.id} className="flex items-center gap-2 px-3 py-2 text-[13px]">
                <Checkbox checked={selected.includes(s.id)} onCheckedChange={(v) => setSelected((cur) => (v ? [...cur, s.id] : cur.filter((x) => x !== s.id)))} />
                <span className="flex-1">{s.name}</span>
                <span className="tabular text-muted-foreground">{money(s.price)}</span>
              </label>
            ))}
          </div>
        </Field>
        {can("finance.discount") && (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Desconto (R$)" htmlFor="discount"><Input id="discount" inputMode="decimal" value={discount} placeholder="0,00" onChange={(e) => setDiscount(e.target.value.replace(/[^\d,.]/g, ""))} /></Field>
            <Field label="Acréscimo (R$)" htmlFor="surcharge"><Input id="surcharge" inputMode="decimal" value={surcharge} placeholder="0,00" onChange={(e) => setSurcharge(e.target.value.replace(/[^\d,.]/g, ""))} /></Field>
          </div>
        )}
        <Field label="Observações do atendimento" htmlFor="fnotes" optional>
          <Textarea id="fnotes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
        </Field>
        <div className="flex items-center justify-between rounded-lg bg-muted px-3 py-2 text-[13px]">
          <span>Total</span><span className="text-base font-semibold tabular">{money(total)}</span>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Voltar</Button>
          <Button
            disabled={!selected.length || total < 0 || action.isPending}
            onClick={() =>
              action.mutate(
                {
                  id: appt.id, action: "finish",
                  body: {
                    notes,
                    ...(changed ? { service_ids: selected } : {}),
                    ...(discount ? { discount: toMoneyString(toNumber(discount)) } : {}),
                    ...(surcharge ? { surcharge: toMoneyString(toNumber(surcharge)) } : {}),
                  },
                },
                { onSuccess: (d) => { toast.success("Atendimento finalizado"); onOpenChange(false); onDone?.(d); } },
              )
            }
          >
            {action.isPending && <Spinner />} Finalizar
          </Button>
        </div>
      </div>
    </ResponsiveDialog>
  );
}

/* ------------------------------------------------------------------ Pagamento */
export function PaymentDialog({ appt, open, onOpenChange }: {
  appt: Appointment | AppointmentDetail | null; open: boolean; onOpenChange: (o: boolean) => void;
}) {
  const action = useAppointmentAction();
  const [rows, setRows] = useState<{ method: string; amount: string }[]>([]);
  useEffect(() => {
    if (open && appt) setRows([{ method: "pix", amount: Number(appt.balance_due).toFixed(2).replace(".", ",") }]);
  }, [open, appt]);
  if (!appt) return null;
  const balance = Number(appt.balance_due);
  const sum = rows.reduce((acc, r) => acc + toNumber(r.amount), 0);
  const over = sum - balance > 0.001;

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title="Registrar pagamento" description={`Saldo a receber: ${money(balance)}`}>
      <div className="grid gap-3">
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[1fr_110px_32px] gap-2">
            <NativeSelect aria-label="Forma de pagamento" value={r.method} onChange={(e) => setRows((cur) => cur.map((x, j) => (j === i ? { ...x, method: e.target.value } : x)))}>
              {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </NativeSelect>
            <Input aria-label="Valor" inputMode="decimal" value={r.amount} onChange={(e) => setRows((cur) => cur.map((x, j) => (j === i ? { ...x, amount: e.target.value.replace(/[^\d,.]/g, "") } : x)))} />
            <Button variant="ghost" size="icon" aria-label="Remover" disabled={rows.length === 1} onClick={() => setRows((cur) => cur.filter((_, j) => j !== i))}><Trash2 /></Button>
          </div>
        ))}
        {rows.length < 5 && (
          <Button variant="outline" size="sm" className="justify-self-start" onClick={() => setRows((cur) => [...cur, { method: "cash", amount: Math.max(0, balance - sum).toFixed(2).replace(".", ",") }])}>
            <Plus /> Dividir pagamento
          </Button>
        )}
        <div className={cn("flex justify-between rounded-lg bg-muted px-3 py-2 text-[13px]", over && "bg-destructive/10 text-destructive")}>
          <span>{over ? "Valor acima do saldo" : sum < balance ? `Restará ${money(balance - sum)}` : "Quitado"}</span>
          <span className="font-semibold tabular">{money(sum)}</span>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Voltar</Button>
          <Button disabled={over || sum <= 0 || action.isPending}
            onClick={() => action.mutate(
              { id: appt.id, action: "payments", body: { payments: rows.filter((r) => toNumber(r.amount) > 0).map((r) => ({ method: r.method, amount: toMoneyString(toNumber(r.amount)) })) } },
              { onSuccess: () => { toast.success("Pagamento registrado"); onOpenChange(false); } },
            )}>
            {action.isPending && <Spinner />} Registrar
          </Button>
        </div>
      </div>
    </ResponsiveDialog>
  );
}

/* ------------------------------------------------------------------ Remarcar */
export function RescheduleDialog({ appt, open, onOpenChange }: {
  appt: AppointmentDetail | null; open: boolean; onOpenChange: (o: boolean) => void;
}) {
  const { tz, can } = useTenantSession();
  const { data: professionals } = useProfessionals();
  const action = useAppointmentAction();
  const [date, setDate] = useState("");
  const [prof, setProf] = useState("");
  const [slot, setSlot] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (open && appt) {
      setDate(isoDate(new Date(appt.start_at), tz));
      setProf(appt.professional.id);
      setSlot(null);
      setReason("");
    }
  }, [open, appt, tz]);
  const serviceIds = appt?.items.map((i) => i.service).filter(Boolean) as string[] | undefined;
  const avail = useAvailability({ date, services: serviceIds ?? [], professional: prof, exclude: appt?.id }, open && !!appt);
  if (!appt) return null;
  const eligible = (professionals ?? []).filter((p) => p.is_active && serviceIds?.every((s) => p.service_ids.includes(s)));

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title="Remarcar" description={`${appt.customer.name} · ${appt.services.join(" + ")}`}>
      <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Data" htmlFor="rdate"><Input id="rdate" type="date" value={date} onChange={(e) => { setDate(e.target.value); setSlot(null); }} /></Field>
          {can("agenda.view_all") && (
            <Field label="Profissional">
              <NativeSelect value={prof} onChange={(e) => { setProf(e.target.value); setSlot(null); }}>
                {eligible.map((p) => <option key={p.id} value={p.id}>{p.public_name}</option>)}
              </NativeSelect>
            </Field>
          )}
        </div>
        <SlotPicker data={avail.data} loading={avail.isFetching} value={slot} onChange={(s) => setSlot(s)} />
        <Field label="Motivo" htmlFor="rreason" optional><Input id="rreason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></Field>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Voltar</Button>
          <Button disabled={!slot || action.isPending}
            onClick={() => action.mutate(
              { id: appt.id, action: "reschedule", body: { start_at: slot, professional_id: prof, reason } },
              { onSuccess: () => { toast.success("Agendamento remarcado"); onOpenChange(false); } },
            )}>
            {action.isPending && <Spinner />} Confirmar novo horário
          </Button>
        </div>
      </div>
    </ResponsiveDialog>
  );
}

/* ------------------------------------------------------------------ Novo agendamento */
export function NewAppointmentDialog({ open, onOpenChange, defaultDate, defaultProfessional }: {
  open: boolean; onOpenChange: (o: boolean) => void; defaultDate: string; defaultProfessional?: string;
}) {
  const { tz, can, active } = useTenantSession();
  const invalidate = useInvalidateAgenda();
  const { data: services } = useServices();
  const { data: professionals } = useProfessionals();
  const [search, setSearch] = useState("");
  const customers = useCustomers(search);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [customerLabel, setCustomerLabel] = useState("");
  const [newCustomer, setNewCustomer] = useState<{ name: string; phone: string } | null>(null);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [prof, setProf] = useState("");
  const [date, setDate] = useState(defaultDate);
  const [slot, setSlot] = useState<string | null>(null);
  const [slotProfs, setSlotProfs] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const ownPro = active.professional_id;
  const viewAll = can("agenda.view_all");
  useEffect(() => {
    if (open) {
      setSearch(""); setCustomerId(null); setCustomerLabel(""); setNewCustomer(null); setServiceIds([]);
      setProf(defaultProfessional ?? (!viewAll && ownPro ? ownPro : "")); setDate(defaultDate); setSlot(null); setNotes("");
    }
  }, [open, defaultDate, defaultProfessional, viewAll, ownPro]);

  const eligible = (professionals ?? []).filter((p) => p.is_active && serviceIds.every((s) => p.service_ids.includes(s)));
  const avail = useAvailability({ date, services: serviceIds, professional: prof }, open);
  const selectedServices = (services ?? []).filter((s) => serviceIds.includes(s.id));
  const totalPrice = selectedServices.reduce((a, s) => a + Number(s.price), 0);
  const totalMin = selectedServices.reduce((a, s) => a + s.duration_minutes, 0);
  const hasCustomer = !!customerId || (!!newCustomer && newCustomer.name.trim().length >= 2 && newCustomer.phone.replace(/\D/g, "").length >= 10);

  const submit = async () => {
    setBusy(true);
    try {
      await api("/appointments/", {
        body: {
          ...(customerId ? { customer_id: customerId } : { new_customer: newCustomer }),
          service_ids: serviceIds,
          professional_id: prof || slotProfs[0],
          start_at: slot,
          internal_notes: notes,
        },
      });
      toast.success("Agendamento criado");
      await invalidate();
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title="Novo agendamento" wide>
      <div className="grid gap-4">
        <Field label="Cliente">
          {customerId ? (
            <div className="flex items-center justify-between rounded-lg border px-3 py-2 text-[13px]">
              <span className="font-medium">{customerLabel}</span>
              <Button variant="link" size="xs" onClick={() => { setCustomerId(null); setCustomerLabel(""); }}>Trocar</Button>
            </div>
          ) : newCustomer ? (
            <div className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2">
              <Input aria-label="Nome do cliente" autoFocus placeholder="Nome" value={newCustomer.name} onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })} />
              <Input aria-label="Telefone do cliente" placeholder="(11) 99999-9999" inputMode="tel" value={newCustomer.phone} onChange={(e) => setNewCustomer({ ...newCustomer, phone: phoneMask(e.target.value) })} />
              <Button variant="link" size="xs" className="justify-self-start px-0" onClick={() => setNewCustomer(null)}>Buscar cliente existente</Button>
            </div>
          ) : (
            <div className="grid gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
                <Input className="pl-8" placeholder="Buscar por nome ou telefone" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar cliente" />
              </div>
              {search.length >= 2 && (
                <div className="max-h-40 divide-y overflow-y-auto rounded-lg border">
                  {customers.data?.results.map((c) => (
                    <button key={c.id} type="button" className="flex w-full items-center justify-between px-3 py-2 text-left text-[13px] hover:bg-muted"
                      onClick={() => { setCustomerId(c.id); setCustomerLabel(`${c.name} · ${phoneMask(c.phone)}`); }}>
                      <span>{c.name}</span><span className="text-muted-foreground">{phoneMask(c.phone)}</span>
                    </button>
                  ))}
                  {customers.data?.results.length === 0 && <p className="px-3 py-2 text-[13px] text-muted-foreground">Nenhum cliente encontrado.</p>}
                </div>
              )}
              <Button variant="outline" size="sm" className="justify-self-start" onClick={() => setNewCustomer({ name: /\d/.test(search) ? "" : search, phone: /\d/.test(search) ? phoneMask(search) : "" })}>
                <UserPlus /> Cadastrar novo cliente
              </Button>
            </div>
          )}
        </Field>

        <Field label="Serviços">
          <div className="flex flex-wrap gap-1.5">
            {(services ?? []).filter((s) => s.is_active).map((s) => {
              const on = serviceIds.includes(s.id);
              return (
                <button key={s.id} type="button" aria-pressed={on}
                  onClick={() => { setServiceIds((cur) => (on ? cur.filter((x) => x !== s.id) : [...cur, s.id])); setSlot(null); }}
                  className={cn("rounded-full border px-2.5 py-1 text-[12.5px] transition-colors hover:bg-muted", on && "border-primary bg-primary-soft text-primary-soft-foreground")}>
                  {s.name} <span className="text-muted-foreground">· {money(s.price)}</span>
                </button>
              );
            })}
          </div>
          {selectedServices.length > 0 && <p className="text-xs text-muted-foreground">{minutes(totalMin)} · {money(totalPrice)}</p>}
        </Field>

        <div className="grid grid-cols-2 gap-2">
          {viewAll ? (
            <Field label="Profissional">
              <NativeSelect value={prof} onChange={(e) => { setProf(e.target.value); setSlot(null); }}>
                <option value="">Qualquer disponível</option>
                {eligible.map((p) => <option key={p.id} value={p.id}>{p.public_name}</option>)}
              </NativeSelect>
            </Field>
          ) : <div />}
          <Field label="Data" htmlFor="ndate"><Input id="ndate" type="date" value={date} min={isoDate(new Date(), tz)} onChange={(e) => { setDate(e.target.value); setSlot(null); }} /></Field>
        </div>

        {serviceIds.length > 0 && (
          <Field label="Horário">
            <SlotPicker data={avail.data} loading={avail.isFetching} value={slot} onChange={(s, p) => { setSlot(s); setSlotProfs(p); }} />
          </Field>
        )}

        <Field label="Observação interna" htmlFor="nnotes" optional>
          <Textarea id="nnotes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
        </Field>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button disabled={!hasCustomer || !serviceIds.length || !slot || busy} onClick={submit}>{busy && <Spinner />} Agendar</Button>
        </div>
      </div>
    </ResponsiveDialog>
  );
}

/* ------------------------------------------------------------------ Bloquear horário */
export function BlockTimeDialog({ open, onOpenChange, defaultDate }: { open: boolean; onOpenChange: (o: boolean) => void; defaultDate: string }) {
  const { active, can } = useTenantSession();
  const { data: professionals } = useProfessionals();
  const qc = useQueryClient();
  const all = can("availability.manage_all");
  const [prof, setProf] = useState<string>("");
  const [kind, setKind] = useState("block");
  const [date, setDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState(defaultDate);
  const [start, setStart] = useState("12:00");
  const [end, setEnd] = useState("13:00");
  const [allDay, setAllDay] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) { setProf(all ? "" : active.professional_id ?? ""); setDate(defaultDate); setEndDate(defaultDate); setReason(""); setKind("block"); setAllDay(false); }
  }, [open, defaultDate, all, active.professional_id]);

  const offset = tzOffset(active.tenant.timezone, new Date(`${date}T12:00:00Z`));

  const submit = async () => {
    setBusy(true);
    try {
      await api("/availability/time-offs/", {
        body: {
          professional_id: prof || null, kind, reason,
          start_at: `${date}T${allDay ? "00:00" : start}:00${offset}`,
          end_at: allDay ? `${endDate}T23:59:00${offset}` : `${date}T${end}:00${offset}`,
        },
      });
      toast.success("Horário bloqueado");
      await qc.invalidateQueries({ queryKey: ["time-offs"] });
      await qc.invalidateQueries({ queryKey: ["availability"] });
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title="Bloquear horário" description="Folgas, férias, compromissos ou pausas.">
      <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Tipo">
            <NativeSelect value={kind} onChange={(e) => { setKind(e.target.value); setAllDay(e.target.value !== "block" && e.target.value !== "break"); }}>
              <option value="block">Bloqueio</option><option value="break">Intervalo</option><option value="day_off">Folga</option><option value="vacation">Férias</option>
            </NativeSelect>
          </Field>
          <Field label="Profissional">
            <NativeSelect value={prof} onChange={(e) => setProf(e.target.value)} disabled={!all}>
              {all && <option value="">Todo o estabelecimento</option>}
              {(professionals ?? []).filter((p) => all || p.id === active.professional_id).map((p) => <option key={p.id} value={p.id}>{p.public_name}</option>)}
            </NativeSelect>
          </Field>
        </div>
        <label className="flex items-center gap-2 text-[13px]"><Checkbox checked={allDay} onCheckedChange={(v) => setAllDay(!!v)} /> Dia(s) inteiro(s)</label>
        {allDay ? (
          <div className="grid grid-cols-2 gap-2">
            <Field label="De" htmlFor="bfrom"><Input id="bfrom" type="date" value={date} onChange={(e) => { setDate(e.target.value); if (e.target.value > endDate) setEndDate(e.target.value); }} /></Field>
            <Field label="Até" htmlFor="bto"><Input id="bto" type="date" value={endDate} min={date} onChange={(e) => setEndDate(e.target.value)} /></Field>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <Field label="Data" htmlFor="bdate"><Input id="bdate" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="Início" htmlFor="bstart"><Input id="bstart" type="time" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
            <Field label="Fim" htmlFor="bend"><Input id="bend" type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
          </div>
        )}
        <Field label="Motivo" htmlFor="breason" optional><Input id="breason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} /></Field>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button disabled={busy || (!allDay && end <= start)} onClick={submit}>{busy && <Spinner />} Bloquear</Button>
        </div>
      </div>
    </ResponsiveDialog>
  );
}
