import Link from "next/link";

import { Logo } from "@/components/shared/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-muted/40">
      <header className="px-4 py-4 sm:px-8">
        <Link href="/" aria-label="Página inicial"><Logo /></Link>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-6 pb-12 sm:pt-16">
        <div className="w-full max-w-sm rounded-2xl border bg-background p-6 shadow-sm">{children}</div>
      </main>
      <footer className="pb-6 text-center text-[11px] text-muted-foreground">
        Tucano Dev · Seu tempo. Seu negócio. ·{" "}
        <Link href="/privacidade" className="underline">Privacidade</Link> · <Link href="/termos" className="underline">Termos</Link>
      </footer>
    </div>
  );
}
