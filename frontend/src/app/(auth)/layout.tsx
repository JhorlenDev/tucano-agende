import { CalendarCheck2, Link2, ShieldCheck, Wallet } from "lucide-react";
import Link from "next/link";

import { Logo } from "@/components/shared/logo";

const POINTS = [
  { icon: Link2, text: "Página de agendamento só do seu negócio", short: "Link exclusivo" },
  { icon: CalendarCheck2, text: "Agenda do dia, clientes e lembretes", short: "Agenda e clientes" },
  { icon: Wallet, text: "Financeiro e comissões sem planilha", short: "Financeiro" },
  { icon: ShieldCheck, text: "Sem vitrine: seus clientes veem só você", short: "Sem vitrine" },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      {/* Painel da marca (desktop) */}
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-primary to-[oklch(0.38_0.09_170)] p-10 text-primary-foreground lg:flex lg:flex-col">
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 size-80 rounded-full bg-white/10 blur-2xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-16 size-96 rounded-full bg-amber-300/15 blur-3xl" />
        <Link href="/" aria-label="Página inicial" className="relative w-fit rounded-2xl bg-white px-3 py-2 text-foreground shadow-sm"><Logo /></Link>
        <div className="relative my-auto max-w-md">
          <h2 className="text-[34px] leading-[1.1] font-bold tracking-tight text-balance">Seu tempo.<br />Seu negócio.</h2>
          <p className="mt-3 text-[15px] text-white/80">Seus clientes agendam sozinhos pelo seu link. Você acompanha tudo pelo celular.</p>
          <ul className="mt-8 grid gap-3">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-[14px]">
                <span className="grid size-9 place-items-center rounded-xl bg-white/15 ring-1 ring-white/20"><Icon className="size-[18px]" /></span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-[12px] text-white/60">© {new Date().getFullYear()} Tucano Dev</p>
      </aside>

      {/* Formulário */}
      <div className="flex min-h-dvh flex-col bg-gradient-to-b from-primary-soft/50 via-background to-background lg:bg-none lg:bg-background">
        <header className="flex items-center justify-between px-5 py-3 sm:px-8 lg:justify-end">
          <Link href="/" aria-label="Página inicial" className="lg:hidden"><Logo /></Link>
          <Link href="/" className="rounded-full px-3 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">Voltar ao site</Link>
        </header>
        <main className="flex flex-1 flex-col items-center justify-center px-4 pb-8">
          <div className="mb-4 w-full max-w-[400px] lg:hidden">
            <p className="font-heading text-[22px] leading-tight font-extrabold tracking-tight">Seu tempo. <span className="text-primary">Seu negócio.</span></p>
            <ul className="mt-2.5 flex flex-wrap gap-1.5">
              {POINTS.slice(0, 3).map(({ icon: Icon, text, short }) => (
                <li key={text} className="inline-flex items-center gap-1 rounded-full bg-background/80 px-2.5 py-1 text-[11.5px] text-muted-foreground ring-1 ring-black/5">
                  <Icon className="size-3.5 text-primary" />{short}
                </li>
              ))}
            </ul>
          </div>
          <div className="surface w-full max-w-[400px] p-5 sm:p-8 lg:bg-transparent lg:shadow-none">{children}</div>
        </main>
        <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 pb-6 text-[12px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-primary" /> Senhas criptografadas</span>
          <Link href="/privacidade" className="hover:text-foreground">Privacidade</Link>
          <Link href="/termos" className="hover:text-foreground">Termos de uso</Link>
          <span className="lg:hidden">© {new Date().getFullYear()} Tucano Dev</span>
        </footer>
      </div>
    </div>
  );
}
