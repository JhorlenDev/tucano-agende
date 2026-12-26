"use client";

import { ChevronRight, LogOut, UserRound } from "lucide-react";
import Link from "next/link";

import { allowed, NAV } from "@/components/layout/nav";
import { useLogout, useTenantSession } from "@/hooks/use-session";

export default function MorePage() {
  const { active } = useTenantSession();
  const logout = useLogout();
  const items = NAV.filter((i) => i.mobile === "more" && allowed(i, active.permissions));
  return (
    <div className="grid gap-4">
      <h1 className="text-lg font-semibold">Mais</h1>
      <ul className="divide-y rounded-xl border bg-card">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className="flex items-center gap-3 px-3 py-3 text-[14px] hover:bg-muted/50">
              <i.icon className="size-4.5 text-muted-foreground" /> <span className="flex-1">{i.label}</span> <ChevronRight className="size-4 text-muted-foreground" />
            </Link>
          </li>
        ))}
        <li>
          <Link href="/painel/perfil" className="flex items-center gap-3 px-3 py-3 text-[14px] hover:bg-muted/50">
            <UserRound className="size-4.5 text-muted-foreground" /> <span className="flex-1">Meu perfil</span> <ChevronRight className="size-4 text-muted-foreground" />
          </Link>
        </li>
      </ul>
      <button onClick={logout} className="flex items-center gap-3 rounded-xl border px-3 py-3 text-[14px] text-destructive hover:bg-destructive/5">
        <LogOut className="size-4.5" /> Sair
      </button>
      <p className="text-center text-[11px] text-muted-foreground">Tucano Agende · Tucano Dev · Seu tempo. Seu negócio.</p>
    </div>
  );
}
