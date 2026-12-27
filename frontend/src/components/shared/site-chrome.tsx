import { ShieldCheck } from "lucide-react";
import Link from "next/link";

import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-black/[0.04] bg-background/75 backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex h-12 max-w-6xl items-center gap-2 px-4 md:h-14">
        <Link href="/" aria-label="Tucano Agende — início"><Logo className="[&_svg]:size-6 md:[&_svg]:size-7" /></Link>
        <nav className="ml-auto flex items-center gap-1" aria-label="Principal">
          <Link href="/#recursos" className="hidden rounded-full px-3 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:inline">Recursos</Link>
          <Link href="/#planos" className="hidden rounded-full px-3 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:inline">Planos</Link>
          <Link href="/#duvidas" className="hidden rounded-full px-3 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:inline">Dúvidas</Link>
          <Button variant="ghost" size="sm" className="rounded-full" render={<Link href="/entrar" />}>Entrar</Button>
          <Button size="sm" className="rounded-full px-3.5" render={<Link href="/criar-conta" />}>Teste grátis</Button>
        </nav>
      </div>
    </header>
  );
}

const FOOTER_COLUMNS: { title: string; links: [string, string][] }[] = [
  { title: "Produto", links: [["Recursos", "/#recursos"], ["Planos", "/#planos"], ["Dúvidas", "/#duvidas"]] },
  { title: "Conta", links: [["Entrar", "/entrar"], ["Criar conta grátis", "/criar-conta"]] },
  { title: "Legal", links: [["Privacidade", "/privacidade"], ["Termos de uso", "/termos"]] },
];

export function SiteFooter() {
  return (
    <footer className="border-t bg-muted/30">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 pt-8 pb-6 md:grid-cols-[1.4fr_2fr]">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-3 text-[13px] text-muted-foreground">
            Agendamento online exclusivo para o seu negócio. Seu tempo. Seu negócio.
          </p>
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-background px-2.5 py-1 text-[11.5px] text-muted-foreground ring-1 ring-black/5">
            <ShieldCheck className="size-3.5 text-primary" /> Sem vitrine: seus clientes veem só você
          </p>
        </div>
        <nav className="grid grid-cols-3 gap-4" aria-label="Rodapé">
          {FOOTER_COLUMNS.map((col) => (
            <div key={col.title}>
              <p className="text-[12px] font-semibold tracking-wide text-foreground">{col.title}</p>
              <ul className="mt-2 grid gap-1.5 text-[13px] text-muted-foreground">
                {col.links.map(([label, href]) => (
                  <li key={href}><Link href={href} className="transition-colors hover:text-foreground">{label}</Link></li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-4 text-[12px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Tucano Dev. Todos os direitos reservados.</p>
          <p>Feito no Brasil, para quem atende com hora marcada.</p>
        </div>
      </div>
    </footer>
  );
}
