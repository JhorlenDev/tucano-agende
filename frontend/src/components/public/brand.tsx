"use client";

import { MapPin, Phone } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";
import { initials, whatsappLink } from "@/lib/format";

import type { PublicTenant } from "./types";

function readableOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return "#ffffff";
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#111827" : "#ffffff";
}

/** Aplica a cor do estabelecimento aos tokens do tema dentro da página pública. */
export function BrandScope({ color, children, className }: { color?: string; children: React.ReactNode; className?: string }) {
  const c = color && /^#[0-9a-f]{6}$/i.test(color) ? color : "#059669";
  const style = {
    "--primary": c,
    "--ring": c,
    "--primary-foreground": readableOn(c),
    "--primary-soft": `color-mix(in oklab, ${c} 12%, white)`,
    "--primary-soft-foreground": `color-mix(in oklab, ${c} 80%, black)`,
  } as React.CSSProperties;
  return <div style={style} className={className}>{children}</div>;
}

export function TenantHeader({ tenant, compact }: { tenant: PublicTenant; compact?: boolean }) {
  return (
    <header className="relative">
      {!compact && tenant.cover && (
        <div className="h-32 w-full overflow-hidden sm:h-44">
          <img src={tenant.cover} alt="" className="size-full object-cover" />
        </div>
      )}
      <div className={cn("mx-auto flex max-w-2xl items-center gap-3 px-4", compact ? "py-3" : tenant.cover ? "-mt-7 items-end" : "pt-6")}>
        <div className={cn("grid shrink-0 place-items-center overflow-hidden rounded-2xl bg-primary text-primary-foreground", compact ? "size-10" : "size-14", tenant.cover && !compact && "ring-4 ring-background")}>
          {tenant.logo ? <img src={tenant.logo} alt={`Logo ${tenant.name}`} className="size-full object-cover" /> : <span aria-hidden className={cn("font-semibold", compact ? "text-sm" : "text-base")}>{initials(tenant.name)}</span>}
        </div>
        <div className="min-w-0 pb-0.5">
          <h1 className="truncate text-[17px] font-semibold leading-tight">
            <Link href={`/agendar/${tenant.slug}`}>{tenant.name}</Link>
          </h1>
          <p className="truncate text-[12px] text-muted-foreground">{tenant.segment}</p>
        </div>
      </div>
      {!compact && (
        <div className="mx-auto mt-3 max-w-2xl space-y-1.5 px-4 text-[13px] text-muted-foreground">
          {tenant.description && <p className="text-foreground/80">{tenant.description}</p>}
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {tenant.address && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{tenant.address}</span>}
            {(tenant.whatsapp || tenant.phone) && (
              <a href={whatsappLink(tenant.whatsapp || tenant.phone)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-primary">
                <Phone className="size-3.5" />WhatsApp
              </a>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="mx-auto max-w-2xl px-4 py-8 text-center text-[11px] text-muted-foreground">
      Agendamento online por <Link href="/" className="font-medium hover:text-foreground">Tucano Agende</Link> ·{" "}
      <Link href="/privacidade" className="hover:text-foreground">Privacidade</Link>
    </footer>
  );
}
