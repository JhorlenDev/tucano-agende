"use client";

import {
  CalendarClock, CheckCircle2, CircleDollarSign, Clock, LogIn, MessageCircle, Phone, Play, QrCode, Square, StickyNote, UserX, XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm";
import { ErrorState, ListSkeleton, Spinner } from "@/components/shared/states";
import { PaymentBadge, StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useIsDesktop } from "@/hooks/use-media";
import { useTenantSession } from "@/hooks/use-session";
import { fmt, minutes, money, phoneMask, timeOf, whatsappLink } from "@/lib/format";
import { useAppointment, useAppointmentAction } from "@/lib/queries";
import type { AppointmentDetail, AppointmentEvent } from "@/lib/types";
import { cn } from "@/lib/utils";

import { Elapsed } from "./elapsed";

const EVENT_LABEL: Record<string, string> = {
  created: "Agendamento criado",
  confirm: "Confirmado",
  check_in: "Cliente chegou",
  start: "Atendimento iniciado",
  finish: "Atendimento finalizado",
  no_show: "Marcado como ausente",
  cancel: "Cancelado",
  reschedule: "Remarcado",
  payment: "Pagamento registrado",
  refund: "Pagamento estornado",
  notes: "Observações atualizadas",
  deposit_reported: "Cliente informou o Pix do sinal",
  deposit_confirmed: "Sinal confirmado",
  deposit_refunded: "Sinal devolvido",
  deposit_kept: "Sinal retido",
};

function eventDetail(e: AppointmentEvent, tz: string) {
  if (e.action === "reschedule") {
    const before = e.data.before as { start_at: string } | undefined;
    const after = e.data.after as { start_at: string } | undefined;
    if (before && after) return `${fmt(before.start_at, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }, tz)} → ${fmt(after.start_at, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }, tz)}`;
  }
  if (e.action === "payment") {
    const p = (e.data.payments as { method: string; amount: string }[] | undefined) ?? [];
    return p.map((x) => `${money(x.amount)} (${x.method})`).join(" + ");
  }
  if (e.action === "finish" && e.data.real_minutes !== undefined) return `Duração real: ${minutes(Number(e.data.real_minutes))}`;
  return "";
}

export type SheetHandlers = {
  onFinish: (a: AppointmentDetail) => void;
  onPay: (a: AppointmentDetail) => void;
  onReschedule: (a: AppointmentDetail) => void;
};

export function AppointmentSheet({ id, onClose, handlers }: { id: string | null; onClose: () => void; handlers: SheetHandlers }) {
  const desktop = useIsDesktop();
  const { tz, can } = useTenantSession();
  const { data: appt, isLoading, error, refetch } = useAppointment(id);
  const action = useAppointmentAction();
  const [confirm, setConfirm] = useState<null | "cancel" | "no_show">(null);
  const [notes, setNotes] = useState("");
  useEffect(() => setNotes(appt?.internal_notes ?? ""), [appt?.internal_notes]);

  const run = (name: string, body?: unknown, msg?: string) =>
    action.mutateAsync({ id: appt!.id, action: name, body }).then((r) => { if (msg) toast.success(msg); return r; });

  const operate = can("agenda.operate");
  const manage = can("agenda.manage");
  const pay = can("finance.register_payment");
  const allowed = appt?.allowed_actions ?? [];

  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side={desktop ? "right" : "bottom"} className={desktop ? "w-full overflow-y-auto sm:max-w-md" : "max-h-[94dvh] overflow-y-auto rounded-t-2xl pb-safe"}>
        <SheetHeader className="border-b">
          <SheetTitle className="flex items-center gap-2">
            Agendamento {appt && <span className="font-mono text-xs text-muted-foreground">#{appt.code}</span>}
          </SheetTitle>
        </SheetHeader>
        <div className="grid gap-4 px-4 pb-6">
          {isLoading && <ListSkeleton rows={4} />}
          {error && <ErrorState error={error} onRetry={() => refetch()} />}
          {appt && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-base font-semibold">{appt.customer.name}</p>
                  <div className="mt-0.5 flex items-center gap-2 text-[12.5px] text-muted-foreground">
                    <Phone className="size-3.5" /> {phoneMask(appt.customer.phone)}
                    <a href={whatsappLink(appt.customer.phone)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                      <MessageCircle className="size-3.5" /> WhatsApp
                    </a>
                  </div>
                </div>
                <StatusBadge status={appt.status} />
              </div>

              <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-xl bg-muted/50 p-3 text-[13px]">
                <div><dt className="text-[11px] text-muted-foreground">Data</dt><dd className="font-medium">{fmt(appt.start_at, { weekday: "short", day: "2-digit", month: "short" }, tz)}</dd></div>
                <div><dt className="text-[11px] text-muted-foreground">Horário</dt><dd className="font-medium tabular">{timeOf(appt.start_at, tz)}–{timeOf(appt.end_at, tz)}</dd></div>
                <div><dt className="text-[11px] text-muted-foreground">Profissional</dt><dd className="font-medium">{appt.professional.name}</dd></div>
                <div><dt className="text-[11px] text-muted-foreground">Duração</dt><dd className="font-medium">{minutes(appt.duration_minutes)}</dd></div>
                <div className="col-span-2">
                  <dt className="text-[11px] text-muted-foreground">Serviços</dt>
                  <dd>{appt.items.map((i) => (
                    <div key={i.id} className="flex justify-between"><span>{i.name}</span><span className="tabular text-muted-foreground">{money(i.price)}</span></div>
                  ))}</dd>
                </div>
                <div className="col-span-2 flex items-center justify-between border-t pt-2">
                  <div>
                    <span className="text-[11px] text-muted-foreground">Total </span>
                    {Number(appt.discount) > 0 && <span className="text-[11px] text-muted-foreground">(desc. {money(appt.discount)}) </span>}
                    {Number(appt.surcharge) > 0 && <span className="text-[11px] text-muted-foreground">(acrés. {money(appt.surcharge)}) </span>}
                    <PaymentBadge status={appt.payment_status} />
                  </div>
                  <span className="text-base font-semibold tabular">{money(appt.total)}</span>
                </div>
              </dl>

              {appt.status === "in_progress" && appt.started_at && (
                <div className="flex items-center gap-2 rounded-lg bg-primary-soft px-3 py-2 text-[13px] text-primary-soft-foreground">
                  <Clock className="size-4" /> Em atendimento há <strong><Elapsed since={appt.started_at} /></strong>
                </div>
              )}
              {appt.customer_notes && <p className="rounded-lg bg-muted px-3 py-2 text-[13px]"><span className="text-muted-foreground">Cliente: </span>{appt.customer_notes}</p>}

              <DepositBox appt={appt} tz={tz} canAct={pay} busy={action.isPending}
                onConfirm={() => run("confirm-deposit", {}, "Sinal confirmado. Horário garantido!")}
                onReject={() => setConfirm("cancel")}
                onSettle={(refund) => run("settle-deposit", { refund }, refund ? "Devolução registrada" : "Sinal mantido")} />

              {/* Ações: o próximo passo em destaque; as demais discretas */}
              {(() => {
                const canPayNow = pay && appt.status !== "cancelled" && appt.status !== "no_show" && Number(appt.balance_due) > 0;
                const main = operate && allowed.includes("finish") ? (
                  <Button size="lg" className="w-full" onClick={() => handlers.onFinish(appt)}><Square /> Finalizar</Button>
                ) : operate && allowed.includes("start") ? (
                  <Button size="lg" className="w-full" disabled={action.isPending} onClick={() => run("start", {}, "Atendimento iniciado")}><Play /> Iniciar atendimento</Button>
                ) : appt.status === "completed" && canPayNow ? (
                  <Button size="lg" className="w-full" onClick={() => handlers.onPay(appt)}><CircleDollarSign /> Registrar pagamento</Button>
                ) : manage && allowed.includes("confirm") && !allowed.includes("confirm_deposit") ? (
                  <Button size="lg" className="w-full" disabled={action.isPending} onClick={() => run("confirm", {}, "Confirmado")}><CheckCircle2 /> Confirmar</Button>
                ) : null;
                const secondary = [
                  operate && allowed.includes("check_in") && (
                    <Button key="ci" variant="outline" size="sm" disabled={action.isPending} onClick={() => run("check-in", {}, "Chegada registrada")}><LogIn /> Cliente chegou</Button>
                  ),
                  manage && allowed.includes("confirm") && !(main && !allowed.includes("start") && !allowed.includes("finish")) && (
                    <Button key="cf" variant="outline" size="sm" disabled={action.isPending} onClick={() => run("confirm", {}, "Confirmado")}><CheckCircle2 /> {allowed.includes("confirm_deposit") ? "Confirmar sem sinal" : "Confirmar"}</Button>
                  ),
                  canPayNow && appt.status !== "completed" && (
                    <Button key="pay" variant="outline" size="sm" onClick={() => handlers.onPay(appt)}><CircleDollarSign /> Registrar pagamento</Button>
                  ),
                  manage && allowed.includes("reschedule") && (
                    <Button key="rs" variant="outline" size="sm" onClick={() => handlers.onReschedule(appt)}><CalendarClock /> Remarcar</Button>
                  ),
                ].filter(Boolean);
                const quiet = [
                  operate && allowed.includes("no_show") && (
                    <Button key="ns" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setConfirm("no_show")}><UserX /> Marcar ausência</Button>
                  ),
                  manage && allowed.includes("cancel") && (
                    <Button key="cx" variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => setConfirm("cancel")}><XCircle /> Cancelar</Button>
                  ),
                ].filter(Boolean);
                if (!main && !secondary.length && !quiet.length) return null;
                return (
                  <div className="grid gap-2">
                    {main}
                    {secondary.length > 0 && <div className="flex flex-wrap gap-2">{secondary}</div>}
                    {quiet.length > 0 && <div className="-mx-2 flex flex-wrap">{quiet}</div>}
                  </div>
                );
              })()}

              {/* Observações internas */}
              {manage && (
                <div className="grid gap-1.5">
                  <label htmlFor="inotes" className="flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground"><StickyNote className="size-3.5" /> Observações internas</label>
                  <Textarea id="inotes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} placeholder="Visível apenas para a equipe" />
                  {notes !== (appt.internal_notes ?? "") && (
                    <Button size="sm" variant="outline" className="justify-self-end" disabled={action.isPending}
                      onClick={() => run("notes", { internal_notes: notes }, "Observações salvas")}>
                      {action.isPending && <Spinner />} Salvar observações
                    </Button>
                  )}
                </div>
              )}

              {appt.payments.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[12px] font-medium text-muted-foreground">Pagamentos</p>
                  <ul className="divide-y overflow-hidden surface text-[13px]">
                    {appt.payments.map((p) => (
                      <li key={p.id} className="flex items-center justify-between px-3 py-2">
                        <span>{p.method_label} <span className="text-[11px] text-muted-foreground">· {fmt(p.paid_at, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }, tz)}</span></span>
                        <span className={p.status === "refunded" ? "tabular text-red-600 line-through" : "tabular font-medium"}>{money(p.amount)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <p className="mb-1.5 text-[12px] font-medium text-muted-foreground">Histórico</p>
                <ol className="relative ml-1.5 space-y-3 border-l pl-4">
                  {appt.events.map((e) => (
                    <li key={e.id} className="relative text-[12.5px]">
                      <span className="absolute top-1.5 -left-[21px] size-2 rounded-full bg-border ring-2 ring-background" aria-hidden />
                      <p className="font-medium">{EVENT_LABEL[e.action] ?? e.action}</p>
                      <p className="text-[11.5px] text-muted-foreground">
                        {fmt(e.created_at, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }, tz)} ·{" "}
                        {e.actor_type === "customer" ? "Cliente (página pública)" : e.actor_name ?? "Sistema"}
                      </p>
                      {eventDetail(e, tz) && <p className="text-[11.5px]">{eventDetail(e, tz)}</p>}
                      {e.reason && <p className="text-[11.5px] italic text-muted-foreground">“{e.reason}”</p>}
                    </li>
                  ))}
                </ol>
              </div>
            </>
          )}
        </div>
      </SheetContent>

      <ConfirmDialog open={confirm === "cancel"} onOpenChange={(o) => !o && setConfirm(null)} title="Cancelar agendamento?"
        description="O horário será liberado para outros clientes." confirmLabel="Cancelar agendamento" destructive reason
        onConfirm={(reason) => run("cancel", { reason }, "Agendamento cancelado")} />
      <ConfirmDialog open={confirm === "no_show"} onOpenChange={(o) => !o && setConfirm(null)} title="Marcar como ausente?"
        description="O cliente não compareceu. O horário restante será liberado." confirmLabel="Marcar ausência" reason
        onConfirm={(reason) => run("no-show", { reason }, "Ausência registrada")} />
    </Sheet>
  );
}

/** Situação do sinal via Pix e as ações de conferência. */
function DepositBox({ appt, tz, canAct, busy, onConfirm, onReject, onSettle }: {
  appt: AppointmentDetail; tz: string; canAct: boolean; busy: boolean;
  onConfirm: () => void; onReject: () => void; onSettle: (refund: boolean) => void;
}) {
  const st = appt.deposit_status;
  if (!st) return null;
  const amount = money(appt.deposit_amount);
  if (st === "awaiting" || st === "reported") {
    return (
      <div className={cn("grid gap-3 rounded-xl p-3.5 text-[13px]", st === "reported" ? "bg-amber-100 text-amber-950" : "bg-amber-50 text-amber-900")}>
        <div className="flex items-start gap-2.5">
          <QrCode className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-semibold">{st === "reported" ? `Cliente informou o Pix do sinal (${amount})` : `Aguardando sinal de ${amount} via Pix`}</p>
            <p className="mt-0.5 opacity-85">
              {st === "reported"
                ? <>Avisou às {timeOf(appt.deposit_reported_at!, tz)}. Confira no extrato do seu banco antes de confirmar.</>
                : <>Reservado até {appt.deposit_due_at ? timeOf(appt.deposit_due_at, tz) : "—"}. Sem pagamento, o horário é liberado sozinho.</>}
            </p>
          </div>
        </div>
        {canAct && (
          <div className="grid grid-cols-2 gap-2">
            <Button disabled={busy} onClick={onConfirm}><CheckCircle2 /> Confirmar sinal</Button>
            <Button variant="outline" className="bg-white/70" disabled={busy} onClick={onReject}><XCircle /> Não recebi</Button>
          </div>
        )}
      </div>
    );
  }
  if (st === "refund_pending") {
    return (
      <div className="grid gap-3 rounded-xl bg-red-50 p-3.5 text-[13px] text-red-900">
        <p><b>Agendamento cancelado com sinal pago ({amount}).</b> Devolva pelo seu banco e registre aqui, ou mantenha o sinal.</p>
        {canAct && (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" className="bg-white" disabled={busy} onClick={() => onSettle(true)}>Devolvi o sinal</Button>
            <Button variant="outline" className="bg-white" disabled={busy} onClick={() => onSettle(false)}>Manter o sinal</Button>
          </div>
        )}
      </div>
    );
  }
  const text: Record<string, string> = {
    confirmed: `Sinal de ${amount} recebido via Pix.`,
    expired: "O sinal não foi pago no prazo e o horário foi liberado.",
    refunded: `Sinal de ${amount} devolvido ao cliente.`,
    forfeited: `Sinal de ${amount} retido.`,
  };
  return (
    <p className={cn("flex items-center gap-2 rounded-lg px-3 py-2 text-[13px]", st === "confirmed" ? "bg-emerald-50 text-emerald-800" : "bg-muted text-muted-foreground")}>
      <QrCode className="size-4 shrink-0" /> {text[st]}
    </p>
  );
}
