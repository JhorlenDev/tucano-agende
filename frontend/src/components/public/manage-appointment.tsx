"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, CalendarX2, MessageCircle, RefreshCw, Star } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { SlotPicker } from "@/components/agenda/slot-picker";
import { Field } from "@/components/shared/field";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { ErrorState, ListSkeleton, Spinner } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError, errorMessage } from "@/lib/api";
import { addDays, fmt, isoDate, longDay, money, phoneMask, timeOf, whatsappLink } from "@/lib/format";
import type { AvailabilityResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

import { BrandScope, PublicFooter, TenantHeader } from "./brand";
import { icsUrl, PublicNotFound, Row, usePublicTenant } from "./booking-flow";
import { DayStrip } from "./day-strip";
import { DepositPay } from "./deposit-pay";
import { type PublicAppointment, type PublicTenant, saveBooking, tokenFor } from "./types";

const STATUS_CLS: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800", confirmed: "bg-primary-soft text-primary-soft-foreground", waiting: "bg-sky-50 text-sky-700",
  in_progress: "bg-sky-50 text-sky-700", completed: "bg-zinc-100 text-zinc-700", cancelled: "bg-red-50 text-red-700", no_show: "bg-red-50 text-red-700",
};

export function ManageAppointment({ slug, code }: { slug: string; code: string }) {
  const tenantQ = usePublicTenant(slug);
  if (tenantQ.error instanceof ApiError && tenantQ.error.status === 404) return <PublicNotFound />;
  if (tenantQ.error) return <div className="p-6"><ErrorState error={tenantQ.error} onRetry={() => tenantQ.refetch()} /></div>;
  if (!tenantQ.data) return <div className="mx-auto max-w-2xl p-4"><ListSkeleton rows={4} /></div>;
  return (
    <BrandScope color={tenantQ.data.primary_color} className="min-h-dvh bg-background">
      <TenantHeader tenant={tenantQ.data} compact />
      <Manage tenant={tenantQ.data} code={code.toUpperCase()} />
      <PublicFooter />
    </BrandScope>
  );
}

type Creds = { token?: string; phone?: string };

function Manage({ tenant, code }: { tenant: PublicTenant; code: string }) {
  const slug = tenant.slug;
  const tz = tenant.timezone;
  const qc = useQueryClient();
  const [creds, setCreds] = useState<Creds | null>(null);
  const [ready, setReady] = useState(false);
  const [phone, setPhone] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reschedOpen, setReschedOpen] = useState(false);

  useEffect(() => {
    // Token pode vir no fragmento (#t=...) de um link enviado ao cliente ou do armazenamento local.
    const hash = new URLSearchParams(window.location.hash.slice(1)).get("t");
    const token = hash || tokenFor(slug, code);
    if (hash) history.replaceState(null, "", window.location.pathname);
    if (token) setCreds({ token });
    setReady(true);
  }, [slug, code]);

  const q = useQuery({
    queryKey: ["public", slug, "appt", code, creds],
    queryFn: () => api<PublicAppointment>(`/public/${slug}/appointments/${code}/`, { body: creds, method: "POST" }),
    enabled: !!creds,
    retry: false,
  });

  useEffect(() => {
    if (q.data && creds?.token) saveBooking(slug, { code, token: creds.token, start_at: q.data.start_at });
  }, [q.data, creds, slug, code]);

  const setData = (a: PublicAppointment) => qc.setQueryData(["public", slug, "appt", code, creds], a);

  if (!ready) return <main className="mx-auto max-w-2xl px-4"><ListSkeleton rows={3} /></main>;

  if (!creds || (q.error instanceof ApiError && q.error.status === 404)) {
    return (
      <main className="mx-auto max-w-md px-4 pt-4">
        <div className="rounded-2xl border bg-card p-5">
          <h2 className="text-[15px] font-semibold">Consultar agendamento <span className="font-mono">{code}</span></h2>
          <p className="mt-1 text-[13px] text-muted-foreground">Para sua segurança, confirme o celular usado no agendamento.</p>
          {q.error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">Agendamento não encontrado. Confira o código e o celular.</p>}
          <form className="mt-3 grid gap-3" onSubmit={(e) => { e.preventDefault(); setCreds({ phone }); }}>
            <Field label="Celular" htmlFor="m-phone">
              <Input id="m-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(phoneMask(e.target.value))} className="h-10" placeholder="(11) 99999-9999" />
            </Field>
            <Button type="submit" size="lg" disabled={phone.replace(/\D/g, "").length < 10}>Consultar</Button>
          </form>
        </div>
        <p className="mt-4 text-center text-[13px]"><Link className="text-primary hover:underline" href={`/agendar/${slug}`}>Fazer um novo agendamento</Link></p>
      </main>
    );
  }
  if (q.error) return <main className="mx-auto max-w-2xl px-4"><ErrorState error={q.error} onRetry={() => q.refetch()} /></main>;
  if (!q.data) return <main className="mx-auto max-w-2xl px-4"><ListSkeleton rows={4} /></main>;
  const a = q.data;
  const active = ["pending", "confirmed"].includes(a.status);

  return (
    <main className="mx-auto max-w-2xl px-4 pt-2">
      <div className="surface p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[12px] text-muted-foreground">Agendamento <span className="font-mono">{a.code}</span></p>
            <p className="mt-0.5 text-lg font-semibold first-letter:uppercase">{longDay(a.start_at, tz)}</p>
            <p className="text-[15px] tabular">{timeOf(a.start_at, tz)} – {timeOf(a.end_at, tz)}</p>
          </div>
          <span className={cn("rounded-md px-2 py-1 text-[12px] font-medium", STATUS_CLS[a.status])} data-testid="appt-status">{a.status_label}</span>
        </div>
      </div>
      {a.deposit && <div className="mt-3"><DepositPay slug={slug} appt={a} creds={creds} onUpdate={setData} /></div>}
      <dl className="mt-3 divide-y overflow-hidden surface text-[13.5px]">
        <Row label="Profissional">{a.professional}</Row>
        <Row label="Serviços">{a.services.map((s) => s.name).join(", ")}</Row>
        <Row label="Total"><span className="font-semibold tabular">{money(a.total)}</span></Row>
        <Row label="Cliente">{a.customer_name} · {a.customer_phone}</Row>
        {a.tenant.address && <Row label="Local">{a.tenant.address}</Row>}
      </dl>

      {active && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {a.can_reschedule && <Button size="lg" onClick={() => setReschedOpen(true)}><RefreshCw /> Remarcar</Button>}
          {a.can_cancel && <Button size="lg" variant="outline" className="text-destructive" onClick={() => setCancelOpen(true)}><CalendarX2 /> Cancelar</Button>}
          <Button size="lg" variant="outline" render={<a href={icsUrl(slug, a.code, creds.token, creds.phone)} />}><CalendarPlus /> Adicionar ao calendário</Button>
          {a.tenant.phone && (
            <Button size="lg" variant="outline" render={<a href={whatsappLink(a.tenant.phone, `Olá! Sobre meu agendamento ${a.code}.`)} target="_blank" rel="noreferrer" />}>
              <MessageCircle /> WhatsApp do estabelecimento
            </Button>
          )}
        </div>
      )}
      {active && !a.can_cancel && !a.can_reschedule && (
        <p className="mt-3 text-[12.5px] text-muted-foreground">
          Alterações pela internet não estão disponíveis para este agendamento
          {tenant.booking.allow_customer_cancel || tenant.booking.allow_customer_reschedule ? ` (prazo até ${fmt(a.change_deadline, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }, tz)})` : ""}.
          Fale com o estabelecimento.
        </p>
      )}
      {(a.can_review || a.review) && (
        <ReviewBox slug={slug} code={a.code} creds={creds} review={a.review} professional={a.professional}
          onDone={(review) => setData({ ...a, review, can_review: false })} />
      )}
      <p className="mt-5 text-center text-[13px]"><Link className="text-primary hover:underline" href={`/agendar/${slug}`}>Fazer um novo agendamento</Link></p>

      <CancelDialog open={cancelOpen} onOpenChange={setCancelOpen} slug={slug} code={a.code} creds={creds} onDone={setData} />
      {reschedOpen && <RescheduleDialog open onOpenChange={setReschedOpen} tenant={tenant} appt={a} creds={creds} onDone={setData} />}
    </main>
  );
}

function ReviewBox({ slug, code, creds, review, professional, onDone }: {
  slug: string; code: string; creds: Creds; review: PublicAppointment["review"]; professional: string;
  onDone: (r: NonNullable<PublicAppointment["review"]>) => void;
}) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  if (review) {
    return (
      <div className="surface mt-4 p-4 text-center">
        <p className="text-[13px] text-muted-foreground">Sua avaliação</p>
        <p className="mt-1 flex justify-center gap-1" aria-label={`${review.rating} de 5 estrelas`}>
          {[1, 2, 3, 4, 5].map((i) => <Star key={i} aria-hidden className={cn("size-6", i <= review.rating ? "fill-beak text-beak" : "text-muted-foreground/30")} />)}
        </p>
        {review.comment && <p className="mt-2 text-[13.5px] text-foreground/80">“{review.comment}”</p>}
        <p className="mt-2 text-[12px] text-muted-foreground">Obrigado pelo retorno!</p>
      </div>
    );
  }
  const labels = ["", "Ruim", "Regular", "Bom", "Muito bom", "Excelente"];
  const submit = async () => {
    setBusy(true);
    try {
      const r = await api<NonNullable<PublicAppointment["review"]>>(`/public/${slug}/appointments/${code}/review/`, { body: { ...creds, rating, comment } });
      toast.success("Avaliação enviada. Obrigado!");
      onDone(r);
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <div className="surface mt-4 p-5">
      <p className="text-center font-heading text-[17px] font-bold">Como foi seu atendimento?</p>
      <p className="mt-0.5 text-center text-[13px] text-muted-foreground">com {professional}</p>
      <div className="mt-3 flex justify-center gap-1" role="radiogroup" aria-label="Nota" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((i) => (
          <button key={i} type="button" role="radio" aria-checked={rating === i} aria-label={`${i} ${i === 1 ? "estrela" : "estrelas"}`}
            onClick={() => setRating(i)} onMouseEnter={() => setHover(i)} className="grid size-11 place-items-center rounded-full transition-transform active:scale-90">
            <Star aria-hidden className={cn("size-8 transition-colors", i <= (hover || rating) ? "fill-beak text-beak" : "text-muted-foreground/30")} />
          </button>
        ))}
      </div>
      <p className="h-5 text-center text-[12.5px] font-medium text-beak-foreground">{labels[hover || rating]}</p>
      {rating > 0 && (
        <div className="mt-2 grid gap-2">
          <Textarea rows={3} maxLength={600} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Conte como foi (opcional)" aria-label="Comentário" />
          <p className="text-[11.5px] text-muted-foreground">Sua avaliação aparece na página com seu primeiro nome e a inicial do sobrenome.</p>
          <Button size="lg" disabled={busy} onClick={submit}>{busy && <Spinner />} Enviar avaliação</Button>
        </div>
      )}
    </div>
  );
}

function CancelDialog({ open, onOpenChange, slug, code, creds, onDone }: {
  open: boolean; onOpenChange: (o: boolean) => void; slug: string; code: string; creds: Creds; onDone: (a: PublicAppointment) => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title="Cancelar agendamento?" description="O horário ficará livre para outras pessoas.">
      <div className="grid gap-3">
        <Field label="Motivo" htmlFor="c-reason" optional><Textarea id="c-reason" rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Voltar</Button>
          <Button variant="destructive" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              const a = await api<PublicAppointment>(`/public/${slug}/appointments/${code}/cancel/`, { body: { ...creds, reason } });
              onDone(a); onOpenChange(false); toast.success("Agendamento cancelado");
            } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
          }}>{busy && <Spinner />} Cancelar agendamento</Button>
        </div>
      </div>
    </ResponsiveDialog>
  );
}

function RescheduleDialog({ open, onOpenChange, tenant, appt, creds, onDone }: {
  open: boolean; onOpenChange: (o: boolean) => void; tenant: PublicTenant; appt: PublicAppointment; creds: Creds; onDone: (a: PublicAppointment) => void;
}) {
  const slug = tenant.slug;
  const today = isoDate(new Date(), tenant.timezone);
  const open_ = new Set(tenant.business_hours.map((h) => h.weekday));
  const isOpen = (wd: number) => open_.size === 0 || open_.has(wd);
  const [date, setDate] = useState(() => { let d = isoDate(new Date(appt.start_at), tenant.timezone); if (d < today) d = today; return d; });
  const [slot, setSlot] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const serviceIds = appt.services.map((s) => s.id).filter(Boolean) as string[];
  const canQuery = serviceIds.length === appt.services.length;
  const q = useQuery({
    queryKey: ["public", slug, "availability", serviceIds.join(","), appt.professional_id, date],
    queryFn: () => api<AvailabilityResponse>(`/public/${slug}/availability/`, { query: { services: serviceIds.join(","), professional: appt.professional_id, date } }),
    enabled: canQuery,
  });
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title="Remarcar" description={`Mesmos serviços, com ${appt.professional}.`} wide>
      {!canQuery ? <p className="text-[13px] text-muted-foreground">Um dos serviços não está mais disponível online. Fale com o estabelecimento para remarcar.</p> : (
        <div className="grid gap-3">
          <DayStrip start={today} count={Math.min(tenant.booking.max_days_ahead, 90)} value={date} isOpen={isOpen} onChange={(d) => { setDate(d); setSlot(null); }} />
          <SlotPicker data={q.data} loading={q.isLoading} value={slot} onChange={(s) => setSlot(s)} />
          {q.data && !q.data.slots.length && <Button variant="outline" size="sm" className="justify-self-start" onClick={() => setDate(addDays(date, 1))}>Ver próximo dia</Button>}
          {slot && (
            <p className="rounded-lg bg-muted px-3 py-2 text-[13px]">Novo horário: <strong className="first-letter:uppercase">{longDay(slot, tenant.timezone)} às {timeOf(slot, tenant.timezone)}</strong></p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Voltar</Button>
            <Button disabled={!slot || busy} onClick={async () => {
              setBusy(true);
              try {
                const a = await api<PublicAppointment>(`/public/${slug}/appointments/${appt.code}/reschedule/`, { body: { ...creds, start_at: slot } });
                onDone(a); onOpenChange(false); toast.success("Agendamento remarcado");
              } catch (err) {
                toast.error(err instanceof ApiError && err.status === 409 ? "Esse horário acabou de ser reservado. Escolha outro." : errorMessage(err));
                q.refetch(); setSlot(null);
              } finally { setBusy(false); }
            }}>{busy && <Spinner />} Confirmar novo horário</Button>
          </div>
        </div>
      )}
    </ResponsiveDialog>
  );
}
