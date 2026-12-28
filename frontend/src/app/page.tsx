import {
  ArrowRight, BellRing, CalendarCheck2, CalendarClock, Check, ChevronDown, Clock, Link2, MapPin, Scissors, Share2,
  ShieldCheck, Smartphone, Sparkles, Store, Users, Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { SiteFooter, SiteHeader } from "@/components/shared/site-chrome";
import { IconTile, type Tone } from "@/components/shared/visual";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/format";
import { fetchPlans } from "@/lib/server-api";

export const metadata: Metadata = {
  title: "Tucano Agende — agendamento online para barbearias, salões e estética",
  description: "Sua página exclusiva de agendamento, agenda do dia, clientes e financeiro em um só lugar. Seu tempo. Seu negócio.",
};

export const revalidate = 600;

const FEATURES: { icon: typeof Link2; tone: Tone; title: string; text: string }[] = [
  { icon: Link2, tone: "primary", title: "Sua página exclusiva", text: "Um link só do seu negócio para colocar no Instagram e no WhatsApp. Sem concorrentes ao lado." },
  { icon: CalendarClock, tone: "sky", title: "Horários sempre certos", text: "Duração, intervalos, folgas e feriados respeitados. Dois clientes nunca pegam o mesmo horário." },
  { icon: CalendarCheck2, tone: "violet", title: "Agenda do dia na palma da mão", text: "Chegou, em atendimento, finalizado. Atenda a fila sem papel e sem confusão." },
  { icon: Wallet, tone: "amber", title: "Financeiro e comissões", text: "Pagamentos por Pix, cartão ou dinheiro, despesas, lucro e comissão de cada profissional." },
  { icon: Users, tone: "rose", title: "Histórico de clientes", text: "Quem vem sempre, quem sumiu, preferências e observações de cada cliente." },
  { icon: BellRing, tone: "orange", title: "Lembretes automáticos", text: "Confirmações e lembretes pelo WhatsApp oficial, para reduzir faltas (planos Profissional e Empresarial)." },
];

const FAQ = [
  ["Meus clientes precisam instalar algum aplicativo?", "Não. Eles abrem seu link pelo celular, escolhem serviço e horário e pronto. Recebem um código para consultar, cancelar ou remarcar."],
  ["Meu negócio aparece junto com outros estabelecimentos?", "Não. O Tucano Agende não tem vitrine, busca pública nem listagem de empresas. Cada negócio tem sua página exclusiva, acessada só por quem tem o link."],
  ["Funciona para quem trabalha sozinho?", "Sim. O plano Individual foi pensado para quem atende sozinho. Se a equipe crescer, é só mudar de plano."],
  ["O que acontece se eu atrasar a mensalidade?", "Existe um período de tolerância. Depois dele o painel fica somente leitura e a página para de receber novos agendamentos, mas seus dados nunca são apagados por atraso."],
  ["Meus dados ficam seguros?", "Cada empresa só enxerga os próprios dados, as senhas são guardadas com criptografia e você pode exportar tudo quando quiser."],
];

const STEPS = [
  { icon: Store, title: "Cadastre seu negócio", text: "Serviços, preços, profissionais e horários em poucos minutos." },
  { icon: Share2, title: "Compartilhe seu link", text: "Coloque na bio do Instagram, no WhatsApp e no Google." },
  { icon: CalendarCheck2, title: "Receba agendamentos", text: "Os horários caem na sua agenda, prontos para atender." },
];

export default async function Landing() {
  const plans = await fetchPlans();
  return (
    <div className="min-h-dvh bg-background">
      <SiteHeader />
      <main>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-b from-primary-soft/70 via-primary-soft/20 to-background" />
          <div aria-hidden className="pointer-events-none absolute -top-40 -right-32 -z-10 size-[28rem] rounded-full bg-primary/10 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute top-60 -left-40 -z-10 size-80 rounded-full bg-amber-200/30 blur-3xl" />
          <div className="mx-auto grid max-w-6xl items-center gap-7 px-4 pt-3 pb-8 md:grid-cols-[1.1fr_1fr] md:gap-12 md:pt-20 md:pb-24">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-background/80 px-2.5 py-0.5 text-[11px] font-medium text-primary shadow-sm ring-1 ring-primary/15">
                <Sparkles className="size-3" /> Barbearias, salões, manicures e estética
              </span>
              <h1 className="mt-2.5 text-[23px] leading-[1.15] min-[400px]:text-[24px] font-extrabold tracking-tight sm:text-balance sm:text-5xl">
                Seus clientes agendam sozinhos. <span className="block text-primary sm:inline">Você cuida do que importa.</span>
              </h1>
              <p className="mt-2 max-w-lg text-[14px] leading-normal text-muted-foreground sm:text-[15.5px]">
                Uma página de agendamento só do seu negócio, agenda do dia, clientes e financeiro. Tudo no celular, sem complicação.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2 sm:flex">
                <Button size="lg" className="h-11 rounded-xl px-5 text-[14.5px] shadow-lg shadow-primary/20" render={<Link href="/criar-conta" />}>
                  Começar grátis <ArrowRight className="size-4" />
                </Button>
                <Button size="lg" variant="outline" className="h-11 rounded-xl bg-background/70 px-5 text-[14.5px]" render={<Link href="/entrar" />}>Já tenho conta</Button>
              </div>
              <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-muted-foreground">
                {["14 dias grátis", "Sem cartão de crédito", "Cancele quando quiser"].map((t) => (
                  <li key={t} className="inline-flex items-center gap-1.5"><Check className="size-3.5 text-primary" />{t}</li>
                ))}
              </ul>
            </div>
            <PhoneMock />
          </div>
        </section>

        {/* Como funciona */}
        <section className="mx-auto max-w-6xl px-4 py-10 md:py-16">
          <SectionTitle eyebrow="Simples assim" title="Como funciona" />
          <ol className="mt-6 grid md:mt-10 gap-3 sm:grid-cols-3">
            {STEPS.map(({ icon, title, text }, i) => (
              <li key={title} className="surface relative flex gap-3 p-4 sm:block sm:p-5">
                <IconTile icon={icon} />
                <span className="absolute top-3 right-4 font-heading text-2xl font-extrabold text-primary/15 tabular sm:top-4 sm:text-3xl">0{i + 1}</span>
                <div className="min-w-0 pr-8 sm:mt-4 sm:pr-0">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-0.5 text-[13.5px] text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Recursos */}
        <section id="recursos" className="scroll-mt-16 bg-muted/40">
          <div className="mx-auto max-w-6xl px-4 py-10 md:py-16">
            <SectionTitle eyebrow="Recursos" title="Tudo o que o dia a dia pede" />
            <div className="mt-6 grid md:mt-10 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon, tone, title, text }) => (
                <div key={title} className="surface flex gap-3 p-4 transition-shadow hover:shadow-md sm:block sm:p-5">
                  <IconTile icon={icon} tone={tone} />
                  <div className="min-w-0 sm:mt-4">
                    <h3 className="font-semibold">{title}</h3>
                    <p className="mt-0.5 text-[13.5px] leading-snug text-muted-foreground">{text}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap justify-center gap-2 text-[12.5px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-background px-3 py-1.5 ring-1 ring-black/5"><Smartphone className="size-4 text-primary" /> Feito para o celular</span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-background px-3 py-1.5 ring-1 ring-black/5"><ShieldCheck className="size-4 text-primary" /> Dados isolados por empresa</span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-background px-3 py-1.5 ring-1 ring-black/5"><Store className="size-4 text-primary" /> Sem vitrine de concorrentes</span>
            </div>
          </div>
        </section>

        {/* Planos */}
        <section id="planos" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-10 md:py-16">
          <SectionTitle eyebrow="Planos" title="Escolha o tamanho do seu negócio" text="Todos com página exclusiva, agenda, clientes e financeiro." />
          {plans?.length ? (
            <div className="mt-6 grid md:mt-10 items-start gap-4 md:grid-cols-3">
              {plans.map((p, i) => {
                const featured = i === 1;
                return (
                  <div key={p.id} className={`surface relative flex flex-col p-5 md:p-6 ${featured ? "ring-2 ring-primary md:-mt-3 md:pb-9 mt-2" : ""}`}>
                    {featured && <span className="absolute -top-3 left-6 rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-semibold text-primary-foreground">Recomendado</span>}
                    <p className="font-semibold">{p.name}</p>
                    <p className="mt-0.5 text-[13px] text-muted-foreground">{p.description}</p>
                    <p className="mt-3 font-heading text-4xl font-extrabold tracking-tight tabular">{money(p.price_monthly)}<span className="ml-1 text-sm font-normal text-muted-foreground">/mês</span></p>
                    <Button className="mt-4 h-11 w-full rounded-xl" variant={featured ? "default" : "outline"} render={<Link href="/criar-conta" />}>
                      Testar {p.trial_days} dias grátis
                    </Button>
                    <ul className="mt-4 grid grid-cols-1 gap-1.5 border-t pt-4 text-[13px] sm:grid-cols-2 md:grid-cols-1">
                      <PlanItem>{p.max_professionals ? `Até ${p.max_professionals} profissional(is)` : "Profissionais ilimitados"}</PlanItem>
                      <PlanItem>Página exclusiva e agenda online</PlanItem>
                      {p.feature_labels.map((f) => <PlanItem key={f}>{f}</PlanItem>)}
                    </ul>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="mt-6 text-center text-[13px] text-muted-foreground">Não foi possível carregar os planos agora. <Link href="/criar-conta" className="text-primary underline">Crie sua conta</Link> para conhecer.</p>
          )}
        </section>

        {/* Dúvidas */}
        <section id="duvidas" className="scroll-mt-16 bg-muted/40">
          <div className="mx-auto max-w-3xl px-4 py-10 md:py-16">
            <SectionTitle eyebrow="Dúvidas" title="Perguntas frequentes" />
            <div className="mt-5 grid gap-2">
              {FAQ.map(([q, a]) => (
                <details key={q} className="surface group px-4 py-3.5 open:shadow-md">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[14.5px] font-medium [&::-webkit-details-marker]:hidden">
                    {q}
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-muted transition-transform group-open:rotate-180"><ChevronDown className="size-4" /></span>
                  </summary>
                  <p className="mt-2 pr-8 text-[13.5px] leading-relaxed text-muted-foreground">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Chamada final */}
        <section className="mx-auto max-w-6xl px-4 py-10 md:py-16">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-[oklch(0.38_0.09_170)] px-6 py-9 text-center md:py-12 text-primary-foreground sm:px-12">
            <div aria-hidden className="pointer-events-none absolute -top-20 -right-20 size-72 rounded-full bg-white/10 blur-2xl" />
            <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-10 size-72 rounded-full bg-amber-300/20 blur-3xl" />
            <h2 className="relative text-2xl font-extrabold tracking-tight sm:text-3xl">Seu tempo. Seu negócio.</h2>
            <p className="relative mx-auto mt-2 max-w-md text-[14px] text-white/80">Comece hoje e receba o primeiro agendamento online ainda esta semana.</p>
            <Button size="lg" variant="secondary" className="relative mt-6 h-12 rounded-xl bg-white px-6 text-[15px] text-primary hover:bg-white/90" render={<Link href="/criar-conta" />}>
              Criar minha conta grátis <ArrowRight className="size-4" />
            </Button>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function SectionTitle({ eyebrow, title, text }: { eyebrow: string; title: string; text?: string }) {
  return (
    <div className="text-center">
      <p className="text-[11px] font-semibold tracking-wider text-primary uppercase">{eyebrow}</p>
      <h2 className="mt-1 text-[22px] font-bold tracking-tight sm:text-balance sm:text-3xl">{title}</h2>
      {text && <p className="mt-1.5 text-[13px] text-muted-foreground">{text}</p>}
    </div>
  );
}

function PlanItem({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-2">
      <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-primary-soft"><Check className="size-3 text-primary" /></span>
      {children}
    </li>
  );
}

/** Ilustração do app (dados fictícios de exemplo, sem interação). */
function PhoneMock() {
  const services = [
    { icon: Scissors, tone: "primary" as Tone, name: "Corte masculino", meta: "R$ 45,00 · 40 min", on: true },
    { icon: Sparkles, tone: "violet" as Tone, name: "Barba completa", meta: "R$ 30,00 · 30 min", on: true },
    { icon: Scissors, tone: "sky" as Tone, name: "Corte infantil", meta: "R$ 35,00 · 30 min", on: false },
  ];
  return (
    <div className="relative mx-auto w-full max-w-[300px]" aria-hidden>
      <div className="absolute -inset-6 -z-10 rounded-[3rem] bg-gradient-to-tr from-primary/20 to-amber-200/30 blur-2xl" />
      <div className="rounded-[2.6rem] bg-zinc-900 p-2 shadow-2xl shadow-primary/20">
        <div className="relative overflow-hidden rounded-[2.1rem] bg-[oklch(0.97_0.008_165)]">
          <div className="absolute top-2 left-1/2 h-5 w-20 -translate-x-1/2 rounded-full bg-zinc-900" />
          <div className="px-3.5 pt-10 pb-3">
            <div className="surface p-3">
              <div className="flex items-center gap-2.5">
                <span className="grid size-10 place-items-center rounded-full bg-primary text-[12px] font-bold text-primary-foreground ring-2 ring-primary-soft">SB</span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold leading-tight">Sua barbearia</p>
                  <p className="mt-0.5 flex items-center gap-1 text-[10px] text-muted-foreground"><MapPin className="size-2.5" /> Centro</p>
                </div>
                <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-medium text-emerald-700"><Clock className="size-2.5" /> Aberto</span>
              </div>
            </div>
            <div className="mt-3 flex gap-1.5">
              {["Todos", "Cabelo", "Barba"].map((c, i) => (
                <span key={c} className={`rounded-full px-2.5 py-1 text-[10.5px] font-medium ${i === 0 ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground ring-1 ring-black/5"}`}>{c}</span>
              ))}
            </div>
            <div className="mt-2.5 grid gap-1.5">
              {services.map((sv) => (
                <div key={sv.name} className={`surface flex items-center gap-2.5 p-2 ${sv.on ? "ring-1 ring-primary/40" : ""}`}>
                  <IconTile icon={sv.icon} tone={sv.tone} className="size-8 rounded-lg" iconClassName="size-4" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11.5px] font-medium leading-tight">{sv.name}</p>
                    <p className="text-[10px] text-muted-foreground">{sv.meta}</p>
                  </div>
                  <span className={`grid size-5 place-items-center rounded-full ${sv.on ? "bg-primary text-primary-foreground" : "ring-1 ring-black/10"}`}>
                    {sv.on && <Check className="size-3" />}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between rounded-2xl bg-primary px-3 py-2.5 text-primary-foreground shadow-lg shadow-primary/30">
              <div>
                <p className="text-[9.5px] text-white/75">2 serviços · 1h10</p>
                <p className="text-[12.5px] font-semibold tabular">R$ 75,00</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-2.5 py-1.5 text-[11px] font-medium">Continuar <ArrowRight className="size-3" /></span>
            </div>
          </div>
        </div>
      </div>
      <div className="glass absolute -bottom-4 -left-6 hidden items-center gap-2 rounded-2xl px-3 py-2 sm:flex">
        <span className="grid size-7 place-items-center rounded-full bg-emerald-100 text-emerald-700"><CalendarCheck2 className="size-3.5" /></span>
        <div>
          <p className="text-[11px] font-semibold leading-tight">Novo agendamento</p>
          <p className="text-[10px] text-muted-foreground">Exemplo: hoje, 14:00</p>
        </div>
      </div>
    </div>
  );
}
