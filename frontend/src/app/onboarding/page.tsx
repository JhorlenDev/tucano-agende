"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, ArrowRight, Check, Copy, MessageCircle, Plus, Sparkles, Trash2, User, Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Field, NativeSelect } from "@/components/shared/field";
import { Logo, LogoMark } from "@/components/shared/logo";
import { Spinner } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { SESSION_KEY, useSession } from "@/hooks/use-session";
import { api, ApiError, errorMessage } from "@/lib/api";
import { phoneMask, WEEKDAYS, whatsappShare } from "@/lib/format";
import type { Tenant } from "@/lib/types";
import { cn } from "@/lib/utils";

const SEGMENTS = [
  { value: "barbershop", label: "Barbearia" },
  { value: "salon", label: "Salão de beleza" },
  { value: "nails", label: "Nail designer / Manicure" },
  { value: "makeup", label: "Maquiagem" },
  { value: "brows", label: "Sobrancelhas" },
  { value: "aesthetics", label: "Estética" },
  { value: "other", label: "Outro" },
];

/** Sugestões editáveis (apenas atalhos de preenchimento; nada fica fixo no sistema). */
const SUGGESTIONS: Record<string, [string, string, number][]> = {
  barbershop: [["Corte masculino", "45", 30], ["Barba", "30", 20], ["Corte + barba", "70", 50]],
  salon: [["Corte feminino", "80", 60], ["Escova", "60", 45], ["Hidratação", "90", 60]],
  nails: [["Manicure", "40", 45], ["Pedicure", "45", 50], ["Alongamento em gel", "150", 120]],
  makeup: [["Maquiagem social", "150", 60], ["Maquiagem para noivas", "450", 120]],
  brows: [["Design de sobrancelhas", "50", 30], ["Design com henna", "70", 45]],
  aesthetics: [["Limpeza de pele", "150", 60], ["Drenagem linfática", "120", 60]],
  other: [],
};

type ServiceRow = { name: string; price: string; duration_minutes: number };
type DayRow = { enabled: boolean; start: string; end: string; lunch: boolean; lunchStart: string; lunchEnd: string };

const STEPS = ["Negócio", "Equipe", "Serviços", "Horários", "Página", "Pronto"];

function slugify(v: string) {
  return v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}

export default function OnboardingPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { data: session, isLoading } = useSession();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Tenant | null>(null);

  const [name, setName] = useState("");
  const [segment, setSegment] = useState("barbershop");
  const [mode, setMode] = useState<"solo" | "team">("solo");
  const [ownerIsPro, setOwnerIsPro] = useState(true);
  const [services, setServices] = useState<ServiceRow[]>([{ name: "", price: "", duration_minutes: 30 }]);
  const [interval, setInterval] = useState(30);
  const [days, setDays] = useState<DayRow[]>(
    WEEKDAYS.map((_, i) => ({ enabled: i < 6, start: "09:00", end: i === 5 ? "14:00" : "18:00", lunch: false, lunchStart: "12:00", lunchEnd: "13:00" })),
  );
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugStatus, setSlugStatus] = useState<{ ok: boolean; msg?: string } | null>(null);
  const [whatsapp, setWhatsapp] = useState("");
  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [uf, setUf] = useState("");

  useEffect(() => {
    if (!isLoading && session === null) router.replace("/entrar?next=/onboarding");
  }, [isLoading, session, router]);
  useEffect(() => {
    if (session?.user.phone && !whatsapp) setWhatsapp(phoneMask(session.user.phone));
  }, [session, whatsapp]);
  useEffect(() => {
    if (!slugTouched) setSlug(slugify(name));
  }, [name, slugTouched]);
  useEffect(() => {
    if (slug.length < 3) return setSlugStatus(null);
    const t = setTimeout(async () => {
      try {
        const r = await api<{ available: boolean; message?: string }>("/tenants/slug-availability/", { query: { slug } });
        setSlugStatus({ ok: r.available, msg: r.message });
      } catch {
        setSlugStatus(null);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [slug]);

  const validServices = services.filter((s) => s.name.trim() && s.price !== "");
  const canNext = useMemo(() => {
    if (step === 0) return name.trim().length >= 2;
    if (step === 2) return validServices.length > 0;
    if (step === 3) return days.some((d) => d.enabled && d.end > d.start);
    if (step === 4) return slug.length >= 3 && slugStatus?.ok !== false;
    return true;
  }, [step, name, validServices.length, days, slug, slugStatus]);

  const hours = () =>
    days.flatMap((d, weekday) => {
      if (!d.enabled) return [];
      if (d.lunch && d.lunchStart > d.start && d.lunchEnd < d.end && d.lunchEnd > d.lunchStart) {
        return [
          { weekday, start_time: d.start, end_time: d.lunchStart },
          { weekday, start_time: d.lunchEnd, end_time: d.end },
        ];
      }
      return [{ weekday, start_time: d.start, end_time: d.end }];
    });

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const tenant = await api<Tenant>("/tenants/onboarding/", {
        body: {
          name: name.trim(), slug, segment, operation_mode: mode, owner_is_professional: mode === "solo" || ownerIsPro,
          whatsapp, phone: whatsapp, description, address_line: address, address_city: city, address_state: uf,
          slot_interval_minutes: interval,
          services: validServices.map((s) => ({ ...s, price: s.price.replace(",", ".") })),
          business_hours: hours(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo",
        },
      });
      window.localStorage.setItem("ta.tenant", tenant.slug);
      await qc.invalidateQueries({ queryKey: SESSION_KEY });
      setCreated(tenant);
      setStep(5);
    } catch (err) {
      if (err instanceof ApiError && err.code === "validation_error") {
        setError(Object.entries(err.fieldErrors).map(([k, v]) => `${k}: ${v}`).join(" · "));
      } else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!session) return <div className="grid min-h-dvh place-items-center"><LogoMark className="size-10 animate-pulse" /></div>;

  return (
    <div className="min-h-dvh bg-muted/40">
      <header className="flex items-center justify-between px-4 py-4 sm:px-8">
        <Logo />
        {session.active && <Link href="/painel" className="text-[13px] text-muted-foreground hover:underline">Ir para o painel</Link>}
      </header>
      <main className="mx-auto w-full max-w-xl px-4 pb-16">
        <ol className="mb-5 flex items-center gap-1" aria-label="Etapas">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <div className={cn("h-1 rounded-full bg-border", i <= step && "bg-primary")} />
              <span className={cn("mt-1 hidden text-[10.5px] sm:block", i === step ? "font-medium text-foreground" : "text-muted-foreground")}>{s}</span>
            </li>
          ))}
        </ol>

        <div className="rounded-2xl border bg-background p-5 shadow-sm sm:p-6">
          {step === 0 && (
            <div className="grid gap-4">
              <div>
                <h1 className="text-lg font-semibold">Vamos configurar seu negócio</h1>
                <p className="text-[13px] text-muted-foreground">Leva menos de 3 minutos.</p>
              </div>
              <Field label="Nome do negócio" htmlFor="name">
                <Input id="name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Barbearia do João" maxLength={120} />
              </Field>
              <Field label="Segmento">
                <div className="grid grid-cols-2 gap-2">
                  {SEGMENTS.map((s) => (
                    <button key={s.value} type="button" onClick={() => setSegment(s.value)} aria-pressed={segment === s.value}
                      className={cn("rounded-lg border px-3 py-2 text-left text-[13px] transition-colors hover:bg-muted", segment === s.value && "border-primary bg-primary-soft text-primary-soft-foreground")}>
                      {s.label}
                    </button>
                  ))}
                </div>
              </Field>
            </div>
          )}

          {step === 1 && (
            <div className="grid gap-4">
              <h1 className="text-lg font-semibold">Como você trabalha?</h1>
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { v: "solo" as const, icon: User, title: "Trabalho sozinho(a)", text: "Você é o(a) profissional. Não precisa cadastrar equipe." },
                  { v: "team" as const, icon: Users, title: "Tenho equipe", text: "Cadastre profissionais, agendas individuais e comissões." },
                ].map((o) => (
                  <button key={o.v} type="button" onClick={() => setMode(o.v)} aria-pressed={mode === o.v}
                    className={cn("rounded-xl border p-3 text-left transition-colors hover:bg-muted", mode === o.v && "border-primary bg-primary-soft")}>
                    <o.icon className="mb-2 size-5 text-primary" />
                    <p className="text-sm font-medium">{o.title}</p>
                    <p className="text-[12px] text-muted-foreground">{o.text}</p>
                  </button>
                ))}
              </div>
              {mode === "team" && (
                <label className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-[13px]">
                  Eu também atendo clientes
                  <Switch checked={ownerIsPro} onCheckedChange={setOwnerIsPro} />
                </label>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-3">
              <div>
                <h1 className="text-lg font-semibold">Seus serviços</h1>
                <p className="text-[13px] text-muted-foreground">Você pode ajustar e adicionar outros depois.</p>
              </div>
              {SUGGESTIONS[segment]?.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTIONS[segment].filter(([n]) => !services.some((s) => s.name === n)).map(([n, p, d]) => (
                    <button key={n} type="button" className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] hover:bg-muted"
                      onClick={() => setServices((rows) => [...rows.filter((r) => r.name.trim()), { name: n, price: p, duration_minutes: d }])}>
                      <Sparkles className="size-3 text-primary" /> {n}
                    </button>
                  ))}
                </div>
              )}
              <div className="grid gap-2">
                {services.map((s, i) => (
                  <div key={i} className="grid grid-cols-[1fr_84px_84px_32px] items-end gap-2">
                    <Field label={i === 0 ? "Serviço" : ""}>
                      <Input aria-label="Nome do serviço" value={s.name} placeholder="Nome" maxLength={120}
                        onChange={(e) => setServices((rows) => rows.map((r, j) => (j === i ? { ...r, name: e.target.value } : r)))} />
                    </Field>
                    <Field label={i === 0 ? "Preço (R$)" : ""}>
                      <Input aria-label="Preço" inputMode="decimal" value={s.price} placeholder="0,00"
                        onChange={(e) => setServices((rows) => rows.map((r, j) => (j === i ? { ...r, price: e.target.value.replace(/[^\d,.]/g, "") } : r)))} />
                    </Field>
                    <Field label={i === 0 ? "Minutos" : ""}>
                      <Input aria-label="Duração em minutos" type="number" min={5} step={5} value={s.duration_minutes}
                        onChange={(e) => setServices((rows) => rows.map((r, j) => (j === i ? { ...r, duration_minutes: Number(e.target.value) } : r)))} />
                    </Field>
                    <Button variant="ghost" size="icon" aria-label="Remover serviço" disabled={services.length === 1}
                      onClick={() => setServices((rows) => rows.filter((_, j) => j !== i))}><Trash2 /></Button>
                  </div>
                ))}
              </div>
              <Button variant="outline" size="sm" className="justify-self-start" onClick={() => setServices((r) => [...r, { name: "", price: "", duration_minutes: 30 }])}>
                <Plus /> Adicionar serviço
              </Button>
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-3">
              <div>
                <h1 className="text-lg font-semibold">Horário de funcionamento</h1>
                <p className="text-[13px] text-muted-foreground">Os clientes só verão horários dentro destes períodos.</p>
              </div>
              <div className="divide-y overflow-hidden surface">
                {days.map((d, i) => (
                  <div key={i} className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <Switch checked={d.enabled} onCheckedChange={(v) => setDays((rows) => rows.map((r, j) => (j === i ? { ...r, enabled: v } : r)))} aria-label={`Aberto ${WEEKDAYS[i]}`} />
                      <span className="w-16 text-[13px] font-medium">{WEEKDAYS[i].slice(0, 3)}</span>
                      {d.enabled ? (
                        <div className="flex flex-1 items-center gap-1.5">
                          <Input type="time" className="h-7 w-[6.75rem]" value={d.start} aria-label="Abre"
                            onChange={(e) => setDays((rows) => rows.map((r, j) => (j === i ? { ...r, start: e.target.value } : r)))} />
                          <span className="text-muted-foreground">–</span>
                          <Input type="time" className="h-7 w-[6.75rem]" value={d.end} aria-label="Fecha"
                            onChange={(e) => setDays((rows) => rows.map((r, j) => (j === i ? { ...r, end: e.target.value } : r)))} />
                          <button type="button" className={cn("ml-auto text-[11px] text-muted-foreground hover:text-foreground", d.lunch && "text-primary")}
                            onClick={() => setDays((rows) => rows.map((r, j) => (j === i ? { ...r, lunch: !r.lunch } : r)))}>
                            {d.lunch ? "− almoço" : "+ almoço"}
                          </button>
                        </div>
                      ) : <span className="text-[13px] text-muted-foreground">Fechado</span>}
                    </div>
                    {d.enabled && d.lunch && (
                      <div className="mt-1.5 flex items-center gap-1.5 pl-[90px] text-[12px] text-muted-foreground">
                        Pausa
                        <Input type="time" className="h-7 w-[6.75rem]" value={d.lunchStart} aria-label="Início do almoço"
                          onChange={(e) => setDays((rows) => rows.map((r, j) => (j === i ? { ...r, lunchStart: e.target.value } : r)))} />
                        –
                        <Input type="time" className="h-7 w-[6.75rem]" value={d.lunchEnd} aria-label="Fim do almoço"
                          onChange={(e) => setDays((rows) => rows.map((r, j) => (j === i ? { ...r, lunchEnd: e.target.value } : r)))} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <Field label="Intervalo entre horários oferecidos">
                <NativeSelect value={interval} onChange={(e) => setInterval(Number(e.target.value))}>
                  {[5, 10, 15, 20, 30, 60].map((m) => <option key={m} value={m}>A cada {m} minutos</option>)}
                </NativeSelect>
              </Field>
            </div>
          )}

          {step === 4 && (
            <div className="grid gap-4">
              <div>
                <h1 className="text-lg font-semibold">Sua página de agendamento</h1>
                <p className="text-[13px] text-muted-foreground">Exclusiva do seu negócio — seus clientes não verão concorrentes.</p>
              </div>
              <Field label="Seu link" htmlFor="slug" error={slugStatus?.ok === false ? slugStatus.msg ?? "Indisponível" : undefined}
                hint={slugStatus?.ok ? "Disponível ✓" : undefined}>
                <div className="flex items-center rounded-lg border focus-within:ring-3 focus-within:ring-ring/50">
                  <span className="pl-2.5 text-[12px] text-muted-foreground">tucanoagende.com.br/agendar/</span>
                  <input id="slug" className="h-8 min-w-0 flex-1 bg-transparent pr-2 text-base outline-none md:text-sm" value={slug}
                    onChange={(e) => { setSlugTouched(true); setSlug(slugify(e.target.value)); }} />
                </div>
              </Field>
              <Field label="WhatsApp para contato" htmlFor="wa" optional>
                <Input id="wa" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(phoneMask(e.target.value))} placeholder="(11) 99999-9999" />
              </Field>
              <Field label="Descrição curta" htmlFor="desc" optional>
                <Textarea id="desc" rows={2} maxLength={600} value={description} onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex.: Cortes clássicos e modernos com hora marcada." />
              </Field>
              <div className="grid grid-cols-[1fr_120px_64px] gap-2">
                <Field label="Endereço" htmlFor="addr" optional><Input id="addr" value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
                <Field label="Cidade" htmlFor="city"><Input id="city" value={city} onChange={(e) => setCity(e.target.value)} /></Field>
                <Field label="UF" htmlFor="uf"><Input id="uf" maxLength={2} value={uf} onChange={(e) => setUf(e.target.value.toUpperCase())} /></Field>
              </div>
              {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-[13px] text-destructive">{error}</p>}
            </div>
          )}

          {step === 5 && created && (
            <div className="grid gap-4 text-center">
              <div className="mx-auto grid size-12 place-items-center rounded-full bg-primary-soft"><Check className="size-6 text-primary" /></div>
              <div>
                <h1 className="text-lg font-semibold">Tudo pronto!</h1>
                <p className="text-[13px] text-muted-foreground">Compartilhe seu link e comece a receber agendamentos.</p>
              </div>
              <div className="rounded-lg border bg-muted/50 px-3 py-2 font-mono text-[13px] break-all">{created.public_url}</div>
              <div className="grid gap-2 sm:grid-cols-2">
                <Button variant="outline" onClick={async () => { await navigator.clipboard.writeText(created.public_url); toast.success("Link copiado"); }}>
                  <Copy /> Copiar link
                </Button>
                <Button variant="outline" render={<a href={whatsappShare(`Agende seu horário em ${created.name}: ${created.public_url}`)} target="_blank" rel="noreferrer" />}>
                  <MessageCircle /> Compartilhar no WhatsApp
                </Button>
              </div>
              <Button size="lg" onClick={() => router.replace("/painel")}>Ir para o painel <ArrowRight /></Button>
            </div>
          )}

          {step < 5 && (
            <div className="mt-6 flex items-center justify-between">
              <Button variant="ghost" disabled={step === 0 || busy} onClick={() => setStep((s) => s - 1)}><ArrowLeft /> Voltar</Button>
              {step < 4 ? (
                <Button disabled={!canNext} onClick={() => setStep((s) => s + 1)}>Continuar <ArrowRight /></Button>
              ) : (
                <Button disabled={!canNext || busy} onClick={submit}>{busy && <Spinner />} Criar minha página</Button>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
