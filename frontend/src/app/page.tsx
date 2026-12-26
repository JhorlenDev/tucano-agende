import {
  BellRing, CalendarCheck2, CalendarClock, Check, ChevronDown, Link2, ShieldCheck, Smartphone, Users, Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { SiteFooter, SiteHeader } from "@/components/shared/site-chrome";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/format";
import { fetchPlans } from "@/lib/server-api";

export const metadata: Metadata = {
  title: "Tucano Agende — agendamento online para barbearias, salões e estética",
  description: "Sua página exclusiva de agendamento, agenda do dia, clientes e financeiro em um só lugar. Seu tempo. Seu negócio.",
};

export const revalidate = 600;

const FEATURES = [
  { icon: Link2, title: "Sua página exclusiva", text: "Um link só do seu negócio para colocar no Instagram e no WhatsApp. Sem concorrentes ao lado." },
  { icon: CalendarClock, title: "Horários sempre certos", text: "Duração, intervalos, folgas e feriados respeitados. Dois clientes nunca pegam o mesmo horário." },
  { icon: CalendarCheck2, title: "Agenda do dia na palma da mão", text: "Chegou, em atendimento, finalizado. Atenda a fila sem papel e sem confusão." },
  { icon: Wallet, title: "Financeiro e comissões", text: "Pagamentos por Pix, cartão ou dinheiro, despesas, lucro e comissão de cada profissional." },
  { icon: Users, title: "Histórico de clientes", text: "Quem vem sempre, quem sumiu, preferências e observações de cada cliente." },
  { icon: BellRing, title: "Lembretes automáticos", text: "Confirmações e lembretes pelo WhatsApp oficial, para reduzir faltas (planos Profissional e Empresarial)." },
];

const FAQ = [
  ["Meus clientes precisam instalar algum aplicativo?", "Não. Eles abrem seu link pelo celular, escolhem serviço e horário e pronto. Recebem um código para consultar, cancelar ou remarcar."],
  ["Meu negócio aparece junto com outros estabelecimentos?", "Não. O Tucano Agende não tem vitrine, busca pública nem listagem de empresas. Cada negócio tem sua página exclusiva, acessada só por quem tem o link."],
  ["Funciona para quem trabalha sozinho?", "Sim. O plano Individual foi pensado para quem atende sozinho. Se a equipe crescer, é só mudar de plano."],
  ["O que acontece se eu atrasar a mensalidade?", "Existe um período de tolerância. Depois dele o painel fica somente leitura e a página para de receber novos agendamentos, mas seus dados nunca são apagados por atraso."],
  ["Meus dados ficam seguros?", "Cada empresa só enxerga os próprios dados, as senhas são guardadas com criptografia e você pode exportar tudo quando quiser."],
];

export default async function Landing() {
  const plans = await fetchPlans();
  return (
    <div className="min-h-dvh bg-background">
      <SiteHeader />
      <main>
        <section className="relative overflow-hidden border-b bg-gradient-to-b from-primary-soft/60 to-background">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 md:grid-cols-[1.1fr_1fr] md:py-20">
            <div>
              <p className="text-[12.5px] font-medium text-primary">Para barbearias, salões, manicures e estética</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-balance sm:text-[42px] sm:leading-[1.1]">
                Seus clientes agendam sozinhos. Você cuida do que importa.
              </h1>
              <p className="mt-4 max-w-lg text-[15px] text-muted-foreground">
                Página de agendamento exclusiva do seu negócio, agenda do dia, clientes e financeiro. Tudo no celular, sem complicação.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                <Button size="lg" render={<Link href="/criar-conta" />}>Começar teste grátis</Button>
                <Button size="lg" variant="outline" render={<Link href="/entrar" />}>Já tenho conta</Button>
              </div>
              <p className="mt-3 text-[12px] text-muted-foreground">14 dias grátis · sem cartão de crédito · cancele quando quiser</p>
            </div>
            <PhoneMock />
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-center text-2xl font-semibold tracking-tight">Como funciona</h2>
          <ol className="mt-8 grid gap-4 sm:grid-cols-3">
            {[
              ["Cadastre seu negócio", "Serviços, preços, profissionais e horários em poucos minutos."],
              ["Compartilhe seu link", "Coloque na bio do Instagram, no WhatsApp e no Google."],
              ["Receba agendamentos", "Os horários aparecem na sua agenda, prontos para atender."],
            ].map(([t, d], i) => (
              <li key={t} className="rounded-2xl border bg-card p-5">
                <span className="grid size-8 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">{i + 1}</span>
                <h3 className="mt-3 font-semibold">{t}</h3>
                <p className="mt-1 text-[13.5px] text-muted-foreground">{d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-y bg-muted/30">
          <div className="mx-auto max-w-6xl px-4 py-14">
            <h2 className="text-center text-2xl font-semibold tracking-tight">Tudo o que o dia a dia pede</h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, text }) => (
                <div key={title} className="rounded-2xl border bg-card p-5">
                  <Icon className="size-5 text-primary" />
                  <h3 className="mt-3 font-semibold">{title}</h3>
                  <p className="mt-1 text-[13.5px] text-muted-foreground">{text}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-[12.5px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><Smartphone className="size-4" /> Feito para o celular</span>
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-4" /> Dados isolados por empresa</span>
            </div>
          </div>
        </section>

        <section id="planos" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-14">
          <h2 className="text-center text-2xl font-semibold tracking-tight">Planos</h2>
          <p className="mt-1 text-center text-[13.5px] text-muted-foreground">Todos com página exclusiva, agenda, clientes e financeiro.</p>
          {plans?.length ? (
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {plans.map((p, i) => (
                <div key={p.id} className={`flex flex-col rounded-2xl border bg-card p-5 ${i === 1 ? "border-primary ring-1 ring-primary/30" : ""}`}>
                  <p className="font-semibold">{p.name}</p>
                  <p className="mt-1 text-3xl font-semibold tabular">{money(p.price_monthly)}<span className="text-sm font-normal text-muted-foreground">/mês</span></p>
                  <p className="mt-1 text-[13px] text-muted-foreground">{p.description}</p>
                  <ul className="mt-4 grid gap-1.5 text-[13px]">
                    <li className="flex gap-2"><Check className="size-4 shrink-0 text-primary" />{p.max_professionals ? `Até ${p.max_professionals} profissional(is)` : "Profissionais ilimitados"}</li>
                    <li className="flex gap-2"><Check className="size-4 shrink-0 text-primary" />Página exclusiva e agenda online</li>
                    {p.feature_labels.map((f) => <li key={f} className="flex gap-2"><Check className="size-4 shrink-0 text-primary" />{f}</li>)}
                  </ul>
                  <Button className="mt-auto w-full" variant={i === 1 ? "default" : "outline"} render={<Link href="/criar-conta" />}>
                    Testar {p.trial_days} dias grátis
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-6 text-center text-[13px] text-muted-foreground">Não foi possível carregar os planos agora. <Link href="/criar-conta" className="text-primary underline">Crie sua conta</Link> para conhecer.</p>
          )}
        </section>

        <section id="duvidas" className="border-t bg-muted/30">
          <div className="mx-auto max-w-3xl scroll-mt-16 px-4 py-14">
            <h2 className="text-center text-2xl font-semibold tracking-tight">Dúvidas frequentes</h2>
            <div className="mt-6 divide-y rounded-2xl border bg-card">
              {FAQ.map(([q, a]) => (
                <details key={q} className="group px-4 py-3">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[14px] font-medium">
                    {q}<ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="mt-2 text-[13.5px] text-muted-foreground">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 text-center">
          <h2 className="text-2xl font-semibold tracking-tight">Seu tempo. Seu negócio.</h2>
          <p className="mt-1 text-[14px] text-muted-foreground">Comece hoje e receba o primeiro agendamento online ainda esta semana.</p>
          <Button size="lg" className="mt-5" render={<Link href="/criar-conta" />}>Criar minha conta</Button>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function PhoneMock() {
  const slots = ["09:00", "09:30", "10:00", "11:00", "13:30", "14:00", "15:30", "16:00"];
  return (
    <div className="mx-auto w-full max-w-[290px]" aria-hidden>
      <div className="rounded-[2.2rem] border-[6px] border-zinc-900 bg-background p-3 shadow-2xl">
        <div className="flex items-center gap-2">
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-[12px] font-semibold text-primary-foreground">BJ</span>
          <div>
            <p className="text-[12.5px] font-semibold leading-tight">Sua barbearia</p>
            <p className="text-[10px] text-muted-foreground">Barbearia</p>
          </div>
        </div>
        <div className="mt-3 rounded-xl border p-2.5">
          <p className="text-[12px] font-medium">Corte + Barba</p>
          <p className="text-[11px] text-muted-foreground">R$ 65,00 · 1h</p>
        </div>
        <div className="mt-3 flex gap-1">
          {["Seg 12", "Ter 13", "Qua 14", "Qui 15"].map((d, i) => (
            <span key={d} className={`flex-1 rounded-lg border py-1 text-center text-[10px] ${i === 1 ? "border-primary bg-primary text-primary-foreground" : ""}`}>{d}</span>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-4 gap-1">
          {slots.map((s, i) => (
            <span key={s} className={`rounded-md border py-1 text-center text-[10.5px] tabular ${i === 2 ? "border-primary bg-primary text-primary-foreground" : ""}`}>{s}</span>
          ))}
        </div>
        <span className="mt-3 block rounded-lg bg-primary py-2 text-center text-[12px] font-medium text-primary-foreground">Confirmar agendamento</span>
      </div>
    </div>
  );
}
