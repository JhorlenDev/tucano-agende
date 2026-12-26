"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, CalendarCheck, CalendarPlus, Check, ChevronRight, Clock, MessageCircle, Search, Share2, UserRound, Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { SlotPicker } from "@/components/agenda/slot-picker";
import { Field } from "@/components/shared/field";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { ErrorState, ListSkeleton, Spinner } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError, errorMessage } from "@/lib/api";
import { addDays, initials, isoDate, longDay, minutes, money, phoneMask, timeOf, weekdayOf, whatsappLink } from "@/lib/format";
import type { AvailabilityResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

import { BrandScope, PublicFooter, TenantHeader } from "./brand";
import { DayStrip } from "./day-strip";
import {
  type PublicAppointment, type PublicProfessional, type PublicService, type PublicTenant, saveBooking, savedBookings,
} from "./types";

type Step = "services" | "professional" | "time" | "details" | "done";
const ANY = "any";

export function usePublicTenant(slug: string) {
  return useQuery({
    queryKey: ["public", slug],
    queryFn: () => api<PublicTenant>(`/public/${slug}/`),
    retry: (n, err) => !(err instanceof ApiError && err.status === 404) && n < 2,
  });
}

export function PublicNotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <p className="text-4xl">🔎</p>
        <h1 className="mt-3 text-lg font-semibold">Página não encontrada</h1>
        <p className="mt-1 text-sm text-muted-foreground">Confira o link de agendamento recebido do estabelecimento.</p>
      </div>
    </div>
  );
}

export function BookingFlow({ slug }: { slug: string }) {
  const tenantQ = usePublicTenant(slug);
  if (tenantQ.error instanceof ApiError && tenantQ.error.status === 404) return <PublicNotFound />;
  if (tenantQ.error) return <div className="p-6"><ErrorState error={tenantQ.error} onRetry={() => tenantQ.refetch()} /></div>;
  if (!tenantQ.data) return <div className="mx-auto max-w-2xl p-4"><ListSkeleton rows={5} /></div>;
  return (
    <BrandScope color={tenantQ.data.primary_color} className="min-h-dvh bg-background">
      <Flow tenant={tenantQ.data} />
    </BrandScope>
  );
}

function Flow({ tenant }: { tenant: PublicTenant }) {
  const slug = tenant.slug;
  const qc = useQueryClient();
  const [step, setStep] = useState<Step>("services");
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [professional, setProfessional] = useState<string | null>(null);
  const [skippedProfessional, setSkippedProfessional] = useState(false);
  const today = isoDate(new Date(), tenant.timezone);
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", notes: "", accept: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PublicAppointment | null>(null);
  const [lookup, setLookup] = useState(false);
  const [recent, setRecent] = useState<ReturnType<typeof savedBookings>>([]);
  useEffect(() => setRecent(savedBookings(slug)), [slug, result]);

  const servicesQ = useQuery({ queryKey: ["public", slug, "services"], queryFn: () => api<PublicService[]>(`/public/${slug}/services/`) });
  const services = servicesQ.data ?? [];
  const selected = services.filter((s) => serviceIds.includes(s.id));
  const totalPrice = selected.reduce((a, s) => a + Number(s.price), 0);
  const totalMin = selected.reduce((a, s) => a + s.duration_minutes, 0);
  const servicesParam = serviceIds.join(",");

  const profsQ = useQuery({
    queryKey: ["public", slug, "professionals", servicesParam],
    queryFn: () => api<PublicProfessional[]>(`/public/${slug}/professionals/`, { query: { services: servicesParam } }),
    enabled: serviceIds.length > 0,
  });

  const availQ = useQuery({
    queryKey: ["public", slug, "availability", servicesParam, professional, date],
    queryFn: () => api<AvailabilityResponse>(`/public/${slug}/availability/`, { query: { services: servicesParam, professional: professional ?? ANY, date } }),
    enabled: step === "time" && !!date && serviceIds.length > 0,
  });

  const openWeekdays = useMemo(() => new Set(tenant.business_hours.map((h) => h.weekday)), [tenant.business_hours]);
  const isOpen = (wd: number) => openWeekdays.size === 0 || openWeekdays.has(wd);

  const grouped = useMemo(() => {
    const map = new Map<string, PublicService[]>();
    for (const s of services) {
      const k = s.category ?? "Serviços";
      map.set(k, [...(map.get(k) ?? []), s]);
    }
    return [...map.entries()];
  }, [services]);

  const goProfessionals = async () => {
    const profs = await qc.fetchQuery({
      queryKey: ["public", slug, "professionals", servicesParam],
      queryFn: () => api<PublicProfessional[]>(`/public/${slug}/professionals/`, { query: { services: servicesParam } }),
    });
    if (!profs.length) {
      toast.error("Nenhum profissional realiza todos os serviços escolhidos juntos. Tente uma combinação diferente.");
      return;
    }
    if (profs.length === 1) {
      setProfessional(profs[0].id);
      setSkippedProfessional(true);
      goTime();
    } else {
      setSkippedProfessional(false);
      setStep("professional");
    }
  };

  const goTime = () => {
    setSlot(null);
    if (!date) {
      let d = today;
      for (let i = 0; i < 14 && !isOpen(weekdayOf(d)); i++) d = addDays(d, 1);
      setDate(d);
    }
    setStep("time");
  };

  const back = () => {
    if (step === "professional") setStep("services");
    else if (step === "time") setStep(skippedProfessional ? "services" : "professional");
    else if (step === "details") setStep("time");
  };

  const submit = async () => {
    setErrors({});
    const local: Record<string, string> = {};
    if (form.name.trim().length < 2) local.name = "Informe seu nome.";
    if (form.phone.replace(/\D/g, "").length < 10) local.phone = "Informe um celular válido com DDD.";
    if (!form.accept) local.accept_privacy = "É necessário concordar para continuar.";
    if (Object.keys(local).length) { setErrors(local); return; }
    setBusy(true);
    try {
      const appt = await api<PublicAppointment>(`/public/${slug}/appointments/`, {
        body: {
          service_ids: serviceIds,
          professional_id: professional && professional !== ANY ? professional : null,
          start_at: slot,
          name: form.name.trim(),
          phone: form.phone,
          notes: form.notes,
          accept_privacy: form.accept,
        },
      });
      if (appt.token) saveBooking(slug, { code: appt.code, token: appt.token, start_at: appt.start_at });
      setResult(appt);
      setStep("done");
      window.scrollTo({ top: 0 });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        toast.error("Esse horário acabou de ser reservado. Escolha outro, por favor.");
        setSlot(null);
        setStep("time");
        qc.invalidateQueries({ queryKey: ["public", slug, "availability"] });
      } else if (err instanceof ApiError && err.code === "validation_error") {
        setErrors(err.fieldErrors);
        toast.error(err.message);
      } else toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const profName = professional && professional !== ANY ? profsQ.data?.find((p) => p.id === professional)?.name : null;

  if (step === "done" && result) return <Receipt tenant={tenant} appt={result} onNew={() => {
    setResult(null); setServiceIds([]); setProfessional(null); setSlot(null); setDate(null); setStep("services");
  }} />;

  return (
    <div className="pb-28">
      <TenantHeader tenant={tenant} compact={step !== "services"} />

      <main className="mx-auto mt-4 max-w-2xl px-4">
        {!tenant.accepting_bookings && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-900">
            Este estabelecimento não está recebendo agendamentos online no momento.
            {(tenant.whatsapp || tenant.phone) && <> <a className="font-medium underline" href={whatsappLink(tenant.whatsapp || tenant.phone)} target="_blank" rel="noreferrer">Fale pelo WhatsApp</a>.</>}
          </div>
        )}
        {tenant.booking.notice && step === "services" && (
          <p className="mb-4 rounded-xl bg-primary-soft px-3 py-2 text-[13px] text-primary-soft-foreground">{tenant.booking.notice}</p>
        )}
        {step === "services" && recent.length > 0 && (
          <div className="mb-4 rounded-xl border bg-card p-3">
            <p className="text-[12px] font-medium text-muted-foreground">Seus agendamentos neste aparelho</p>
            {recent.slice(0, 3).map((b) => (
              <Link key={b.code} href={`/agendar/${slug}/agendamento/${b.code}`} className="mt-1.5 flex items-center justify-between text-[13px] hover:text-primary">
                <span><CalendarCheck className="mr-1.5 inline size-4" />{longDay(b.start_at, tenant.timezone)} às {timeOf(b.start_at, tenant.timezone)}</span>
                <ChevronRight className="size-4" />
              </Link>
            ))}
          </div>
        )}

        {step !== "services" && (
          <button type="button" onClick={back} className="mb-3 inline-flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" /> Voltar
          </button>
        )}

        <Stepper step={step} />

        {step === "services" && (
          <section aria-labelledby="h-services">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="h-services" className="text-[15px] font-semibold">Escolha o serviço</h2>
              <button type="button" onClick={() => setLookup(true)} className="inline-flex items-center gap-1 text-[12.5px] text-muted-foreground hover:text-primary">
                <Search className="size-3.5" /> Já agendei
              </button>
            </div>
            {servicesQ.isLoading ? <ListSkeleton rows={4} /> : servicesQ.error ? <ErrorState error={servicesQ.error} onRetry={() => servicesQ.refetch()} /> : !services.length ? (
              <p className="rounded-xl border bg-card p-4 text-center text-[13px] text-muted-foreground">Nenhum serviço disponível para agendamento online.</p>
            ) : (
              <div className="space-y-4">
                {grouped.map(([cat, items]) => (
                  <div key={cat}>
                    {grouped.length > 1 && <h3 className="mb-1.5 text-[12px] font-medium uppercase tracking-wide text-muted-foreground">{cat}</h3>}
                    <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                      {items.map((s) => {
                        const on = serviceIds.includes(s.id);
                        return (
                          <li key={s.id}>
                            <button type="button" aria-pressed={on} disabled={!tenant.accepting_bookings}
                              onClick={() => setServiceIds(on ? serviceIds.filter((x) => x !== s.id) : [...serviceIds, s.id])}
                              className={cn("flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-muted/40 disabled:opacity-60", on && "bg-primary-soft/60 hover:bg-primary-soft/60")}>
                              {s.image && <img src={s.image} alt="" className="size-12 shrink-0 rounded-lg object-cover" />}
                              <div className="min-w-0 flex-1">
                                <p className="text-[14px] font-medium">{s.name}</p>
                                {s.description && <p className="line-clamp-2 text-[12px] text-muted-foreground">{s.description}</p>}
                                <p className="mt-0.5 flex items-center gap-2 text-[12.5px]">
                                  <span className="font-semibold tabular">{money(s.price)}</span>
                                  <span className="inline-flex items-center gap-0.5 text-muted-foreground"><Clock className="size-3" />{minutes(s.duration_minutes)}</span>
                                </p>
                              </div>
                              <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border", on && "border-primary bg-primary text-primary-foreground")}>
                                {on && <Check className="size-3" />}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {step === "professional" && (
          <section aria-labelledby="h-prof">
            <h2 id="h-prof" className="mb-2 text-[15px] font-semibold">Com quem?</h2>
            {profsQ.isLoading ? <ListSkeleton rows={3} /> : (
              <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                {tenant.booking.allow_any_professional && (
                  <li>
                    <ChoiceRow onClick={() => { setProfessional(ANY); goTime(); }} active={professional === ANY}
                      icon={<span aria-hidden className="grid size-10 place-items-center rounded-full bg-primary-soft text-primary-soft-foreground"><Users className="size-5" /></span>}
                      title="Qualquer profissional" subtitle="Mostra todos os horários livres" />
                  </li>
                )}
                {profsQ.data?.map((p) => (
                  <li key={p.id}>
                    <ChoiceRow onClick={() => { setProfessional(p.id); goTime(); }} active={professional === p.id}
                      icon={p.photo ? <img src={p.photo} alt="" className="size-10 rounded-full object-cover" /> : (
                        <span aria-hidden className="grid size-10 place-items-center rounded-full bg-muted text-[13px] font-semibold">{initials(p.name)}</span>
                      )}
                      title={p.name} subtitle={p.specialties} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {step === "time" && date && (
          <section aria-labelledby="h-time" className="space-y-3">
            <h2 id="h-time" className="text-[15px] font-semibold">Escolha o dia e horário</h2>
            <DayStrip start={today} count={Math.min(tenant.booking.max_days_ahead, 90)} value={date} isOpen={isOpen}
              onChange={(d) => { setDate(d); setSlot(null); }} />
            <p className="text-[13px] font-medium first-letter:uppercase">{longDay(`${date}T12:00:00Z`, "UTC")}</p>
            {availQ.error ? <ErrorState error={availQ.error} onRetry={() => availQ.refetch()} /> : (
              <SlotPicker data={availQ.data} loading={availQ.isLoading} value={slot} onChange={(s) => setSlot(s)} />
            )}
            {availQ.data && !availQ.data.slots.length && (
              <Button variant="outline" size="sm" onClick={() => {
                setDate(addDays(date, 1));
              }}>Ver próximo dia</Button>
            )}
          </section>
        )}

        {step === "details" && slot && (
          <section aria-labelledby="h-details" className="space-y-4">
            <div className="rounded-xl border bg-card p-3 text-[13px]">
              <p className="font-semibold">{selected.map((s) => s.name).join(" + ")}</p>
              <p className="mt-1 text-muted-foreground first-letter:uppercase">{longDay(slot, tenant.timezone)} · {timeOf(slot, tenant.timezone)}</p>
              <p className="text-muted-foreground">{profName ? `com ${profName}` : "Profissional definido automaticamente"} · {minutes(totalMin)}</p>
              <p className="mt-1 font-semibold tabular">{money(totalPrice)}</p>
            </div>
            <h2 id="h-details" className="text-[15px] font-semibold">Seus dados</h2>
            <div className="grid gap-3">
              <Field label="Nome" htmlFor="b-name" error={errors.name}>
                <Input id="b-name" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-10" />
              </Field>
              <Field label="Celular (WhatsApp)" htmlFor="b-phone" error={errors.phone}>
                <Input id="b-phone" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="(11) 99999-9999" value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: phoneMask(e.target.value) })} className="h-10" />
              </Field>
              <Field label="Observações" htmlFor="b-notes" optional error={errors.notes}>
                <Textarea id="b-notes" rows={2} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </Field>
              <label className="flex items-start gap-2 text-[12.5px] text-muted-foreground">
                <Checkbox className="mt-0.5" checked={form.accept} onCheckedChange={(v) => setForm({ ...form, accept: !!v })} aria-invalid={!!errors.accept_privacy} />
                <span>
                  Concordo com o uso dos meus dados por {tenant.name} para este agendamento, conforme a{" "}
                  <Link href="/privacidade" target="_blank" className="text-primary underline">política de privacidade</Link>.
                  {errors.accept_privacy && <span className="block text-destructive">{errors.accept_privacy}</span>}
                </span>
              </label>
            </div>
          </section>
        )}
      </main>

      {/* Barra inferior fixa (polegar) */}
      {(step === "services" && serviceIds.length > 0) || (step === "time" && slot) || step === "details" ? (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 backdrop-blur pb-safe">
          <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1 text-[12.5px]">
              <p className="font-semibold tabular">{money(totalPrice)} <span className="font-normal text-muted-foreground">· {minutes(totalMin)}</span></p>
              <p className="truncate text-muted-foreground">
                {step === "services" ? `${serviceIds.length} serviço(s)` : slot ? `${timeOf(slot, tenant.timezone)} · ${longDay(slot, tenant.timezone)}` : ""}
              </p>
            </div>
            {step === "services" && <Button size="lg" onClick={goProfessionals}>Continuar <ChevronRight /></Button>}
            {step === "time" && <Button size="lg" onClick={() => setStep("details")}>Continuar <ChevronRight /></Button>}
            {step === "details" && <Button size="lg" disabled={busy} onClick={submit}>{busy && <Spinner />} Confirmar agendamento</Button>}
          </div>
        </div>
      ) : null}

      <LookupDialog open={lookup} onOpenChange={setLookup} slug={slug} />
      <PublicFooter />
    </div>
  );
}

function Stepper({ step }: { step: Step }) {
  const steps: [Step, string][] = [["services", "Serviço"], ["professional", "Profissional"], ["time", "Horário"], ["details", "Dados"]];
  const idx = steps.findIndex(([s]) => s === step);
  return (
    <ol className="mb-4 flex gap-1" aria-label="Etapas">
      {steps.map(([s, label], i) => (
        <li key={s} className="flex-1" aria-current={i === idx ? "step" : undefined}>
          <span className={cn("block h-1 rounded-full bg-muted", i <= idx && "bg-primary")} />
          <span className={cn("mt-1 block text-[10.5px] text-muted-foreground", i === idx && "font-medium text-foreground")}>{label}</span>
        </li>
      ))}
    </ol>
  );
}

function ChoiceRow({ icon, title, subtitle, onClick, active }: { icon: React.ReactNode; title: string; subtitle?: string; onClick: () => void; active?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={cn("flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-muted/40", active && "bg-primary-soft/60")}>
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-medium">{title}</span>
        {subtitle && <span className="block truncate text-[12px] text-muted-foreground">{subtitle}</span>}
      </span>
      <ChevronRight className="size-4 text-muted-foreground" />
    </button>
  );
}

function LookupDialog({ open, onOpenChange, slug }: { open: boolean; onOpenChange: (o: boolean) => void; slug: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title="Consultar agendamento" description="Informe o código recebido na confirmação.">
      <form className="grid gap-3" onSubmit={(e) => {
        e.preventDefault();
        const c = code.trim().toUpperCase();
        if (c.length >= 4) router.push(`/agendar/${slug}/agendamento/${encodeURIComponent(c)}`);
      }}>
        <Field label="Código" htmlFor="l-code">
          <Input id="l-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="h-10 font-mono uppercase tracking-widest" autoCapitalize="characters" />
        </Field>
        <Button type="submit" size="lg" disabled={code.trim().length < 4}>Consultar</Button>
      </form>
    </ResponsiveDialog>
  );
}

export function icsUrl(slug: string, code: string, token?: string | null, phone?: string | null) {
  const q = new URLSearchParams(token ? { token } : phone ? { phone } : {});
  return `/api/v1/public/${slug}/appointments/${code}/calendar.ics?${q}`;
}

function Receipt({ tenant, appt, onNew }: { tenant: PublicTenant; appt: PublicAppointment; onNew: () => void }) {
  const tz = tenant.timezone;
  const manageUrl = typeof window !== "undefined" ? `${window.location.origin}/agendar/${tenant.slug}/agendamento/${appt.code}` : "";
  const shareText = `Agendei ${appt.services.map((s) => s.name).join(" + ")} em ${tenant.name}: ${longDay(appt.start_at, tz)} às ${timeOf(appt.start_at, tz)}. Código ${appt.code}.`;
  const pending = appt.status === "pending";
  return (
    <div className="pb-10">
      <TenantHeader tenant={tenant} compact />
      <main className="mx-auto max-w-2xl px-4">
        <div className="rounded-2xl border bg-card p-5 text-center shadow-sm">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="size-6" /></span>
          <h2 className="mt-3 text-lg font-semibold">{pending ? "Pedido de agendamento enviado!" : "Agendamento confirmado!"}</h2>
          {pending && <p className="mt-1 text-[13px] text-muted-foreground">O estabelecimento vai confirmar seu horário em breve.</p>}
          <p className="mt-3 text-[12px] text-muted-foreground">Código do agendamento</p>
          <p className="font-mono text-2xl font-semibold tracking-[0.2em]" data-testid="booking-code">{appt.code}</p>
        </div>

        <dl className="mt-4 divide-y rounded-2xl border bg-card text-[13.5px]">
          <Row label="Data"><span className="first-letter:uppercase">{longDay(appt.start_at, tz)}</span></Row>
          <Row label="Horário">{timeOf(appt.start_at, tz)} – {timeOf(appt.end_at, tz)}</Row>
          <Row label="Profissional"><UserRound className="mr-1 inline size-3.5" />{appt.professional}</Row>
          <Row label="Serviços">{appt.services.map((s) => s.name).join(", ")}</Row>
          <Row label="Total"><span className="font-semibold tabular">{money(appt.total)}</span></Row>
          {appt.tenant.address && <Row label="Local">{appt.tenant.address}</Row>}
        </dl>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <Button variant="outline" size="lg" render={<a href={icsUrl(tenant.slug, appt.code, appt.token)} />}><CalendarPlus /> Adicionar ao calendário</Button>
          <Button variant="outline" size="lg" render={<a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noreferrer" />}><Share2 /> Compartilhar</Button>
          {appt.tenant.phone && (
            <Button variant="outline" size="lg" render={<a href={whatsappLink(appt.tenant.phone, `Olá! Agendei pelo link (código ${appt.code}).`)} target="_blank" rel="noreferrer" />}>
              <MessageCircle /> Falar com {tenant.name}
            </Button>
          )}
          <Button variant="outline" size="lg" render={<Link href={`/agendar/${tenant.slug}/agendamento/${appt.code}`} />}>Gerenciar agendamento</Button>
        </div>
        <p className="mt-3 text-center text-[12px] text-muted-foreground">
          Guarde o código. Para consultar em outro aparelho, use o código e o celular informado.
          {manageUrl && <span className="sr-only"> {manageUrl}</span>}
        </p>
        <div className="mt-4 text-center"><Button variant="ghost" onClick={onNew}>Fazer outro agendamento</Button></div>
      </main>
      <PublicFooter />
    </div>
  );
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 px-4 py-2.5">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}
