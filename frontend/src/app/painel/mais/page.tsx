"use client";

import { ChevronRight, LogOut, UserRound } from "lucide-react";
import Link from "next/link";

import { allowed, NAV } from "@/components/layout/nav";
import { LogoMark } from "@/components/shared/logo";
import { IconTile, type Tone } from "@/components/shared/visual";
import { useLogout, useTenantSession } from "@/hooks/use-session";

const TONES: Record<string, Tone> = {
  "/painel/divulgar": "orange",
  "/painel/servicos": "rose",
  "/painel/profissionais": "violet",
  "/painel/disponibilidade": "sky",
  "/painel/relatorios": "amber",
  "/painel/configuracoes": "zinc",
  "/painel/assinatura": "primary",
};

export default function MorePage() {
  const { active } = useTenantSession();
  const logout = useLogout();
  const items = NAV.filter((i) => i.mobile === "more" && allowed(i, active.permissions));
  const row = "flex items-center gap-3 px-3 py-2.5 text-[15px] font-medium transition-colors hover:bg-muted/50 active:bg-muted/60";
  return (
    <div className="grid gap-4">
      <h1 className="font-heading text-[24px] font-extrabold">Mais</h1>
      <ul className="divide-y divide-foreground/5 overflow-hidden surface">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className={row}>
              <IconTile icon={i.icon} tone={TONES[i.href] ?? "primary"} className="size-9" iconClassName="size-[18px]" />
              <span className="flex-1">{i.label}</span>
              <ChevronRight className="size-4 text-muted-foreground/60" />
            </Link>
          </li>
        ))}
      </ul>
      <ul className="divide-y divide-foreground/5 overflow-hidden surface">
        <li>
          <Link href="/painel/perfil" className={row}>
            <IconTile icon={UserRound} tone="orange" className="size-9" iconClassName="size-[18px]" />
            <span className="flex-1">Meu perfil</span>
            <ChevronRight className="size-4 text-muted-foreground/60" />
          </Link>
        </li>
        <li>
          <button type="button" onClick={logout} className={`${row} w-full text-left text-destructive`}>
            <IconTile icon={LogOut} tone="red" className="size-9" iconClassName="size-[18px]" />
            <span className="flex-1">Sair</span>
          </button>
        </li>
      </ul>
      <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
        <LogoMark className="size-4" /> Tucano Agende · Seu tempo. Seu negócio.
      </p>
    </div>
  );
}
