import Link from "next/link";

import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
        <Link href="/" aria-label="Tucano Agende — início"><Logo /></Link>
        <nav className="ml-auto flex items-center gap-1" aria-label="Principal">
          <Link href="/#planos" className="hidden px-2 text-[13px] text-muted-foreground hover:text-foreground sm:inline">Planos</Link>
          <Link href="/#duvidas" className="hidden px-2 text-[13px] text-muted-foreground hover:text-foreground sm:inline">Dúvidas</Link>
          <Button variant="ghost" size="sm" render={<Link href="/entrar" />}>Entrar</Button>
          <Button size="sm" render={<Link href="/criar-conta" />}>Teste grátis</Button>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t bg-background">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-[12.5px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Logo />
          <p className="mt-2">Seu tempo. Seu negócio.</p>
        </div>
        <nav className="flex gap-4" aria-label="Institucional">
          <Link href="/privacidade" className="hover:text-foreground">Privacidade</Link>
          <Link href="/termos" className="hover:text-foreground">Termos de uso</Link>
          <Link href="/entrar" className="hover:text-foreground">Entrar</Link>
        </nav>
        <p>© {new Date().getFullYear()} Tucano Dev</p>
      </div>
    </footer>
  );
}
