import { ShieldCheck } from "lucide-react";
import Link from "next/link";

import { Logo, LogoMark } from "@/components/shared/logo";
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

const FOOTER_LINKS: [string, string][] = [
  ["Recursos", "/#recursos"], ["Planos", "/#planos"], ["Dúvidas", "/#duvidas"],
  ["Privacidade", "/privacidade"], ["Termos", "/termos"],
];

export function SiteFooter() {
  return (
    <footer className="border-t bg-muted/30">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 px-4 py-5 md:flex-row md:justify-between">
        <div className="flex items-center gap-2">
          <LogoMark className="size-6" />
          <span className="text-[13px] font-semibold tracking-tight">Tucano Agende</span>
          <span className="text-[12px] text-muted-foreground">· Seu tempo. Seu negócio.</span>
        </div>
        <nav className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-[12.5px] text-muted-foreground" aria-label="Rodapé">
          {FOOTER_LINKS.map(([label, href]) => (
            <Link key={href} href={href} className="transition-colors hover:text-foreground">{label}</Link>
          ))}
        </nav>
      </div>
      <p className="flex items-center justify-center gap-1.5 border-t px-4 py-3 text-center text-[11.5px] text-muted-foreground">
        <ShieldCheck className="size-3.5 text-primary" /> Sem vitrine · © {new Date().getFullYear()} Tucano Dev
      </p>
    </footer>
  );
}
