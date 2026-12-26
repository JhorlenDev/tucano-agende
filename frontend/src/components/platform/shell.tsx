"use client";

import { Building2, CreditCard, FileText, LayoutDashboard, LogOut, ScrollText, Store } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { useLogout, useSession } from "@/hooks/use-session";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/plataforma", label: "Visão geral", icon: LayoutDashboard },
  { href: "/plataforma/empresas", label: "Empresas", icon: Building2 },
  { href: "/plataforma/mensalidades", label: "Mensalidades", icon: CreditCard },
  { href: "/plataforma/planos", label: "Planos", icon: FileText },
  { href: "/plataforma/auditoria", label: "Auditoria", icon: ScrollText },
];

export function PlatformShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data } = useSession();
  const logout = useLogout();
  return (
    <div className="min-h-dvh bg-muted/30">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <Logo compact className="sm:hidden" />
          <Logo className="hidden sm:inline-flex" />
          <span className="rounded-md bg-zinc-900 px-1.5 py-0.5 text-[10.5px] font-medium text-white">Superadmin</span>
          <div className="ml-auto flex items-center gap-1">
            {data?.memberships.length ? (
              <Button variant="ghost" size="sm" render={<Link href="/painel" />}><Store /> <span className="hidden sm:inline">Meu painel</span></Button>
            ) : null}
            <Button variant="ghost" size="sm" onClick={logout} aria-label="Sair"><LogOut /></Button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 scrollbar-none" aria-label="Plataforma">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === "/plataforma" ? pathname === href : pathname.startsWith(href);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined}
                className={cn("inline-flex shrink-0 items-center gap-1.5 border-b-2 border-transparent px-2.5 py-2 text-[13px] text-muted-foreground hover:text-foreground",
                  active && "border-primary font-medium text-foreground")}>
                <Icon className="size-4" />{label}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-5">{children}</main>
    </div>
  );
}

export const SUB_STATUS: Record<string, { label: string; cls: string }> = {
  trialing: { label: "Em teste", cls: "bg-sky-50 text-sky-700" },
  active: { label: "Ativa", cls: "bg-emerald-50 text-emerald-700" },
  past_due: { label: "Em atraso", cls: "bg-amber-50 text-amber-800" },
  suspended: { label: "Suspensa", cls: "bg-red-50 text-red-700" },
  cancelled: { label: "Cancelada", cls: "bg-zinc-100 text-zinc-700" },
};

export function SubBadge({ status }: { status?: string | null }) {
  if (!status) return <span className="text-[12px] text-muted-foreground">—</span>;
  const s = SUB_STATUS[status] ?? { label: status, cls: "bg-muted" };
  return <span className={cn("rounded-md px-1.5 py-0.5 text-[11.5px] font-medium", s.cls)}>{s.label}</span>;
}
