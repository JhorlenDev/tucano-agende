"use client";

import { Globe, MapPin, MessageCircle, Star } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

import { LogoMark } from "@/components/shared/logo";
import { cn } from "@/lib/utils";
import { initials, isoDate, weekdayOf, whatsappLink } from "@/lib/format";

import { FacebookIcon, InstagramIcon, TikTokIcon } from "./social-icons";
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
  // Janelas e gavetas abrem fora desta div (portal no <body>): aplica a cor também lá enquanto a página estiver aberta.
  useEffect(() => {
    const body = document.body.style;
    const entries = Object.entries(style) as [string, string][];
    const previous = entries.map(([k]) => [k, body.getPropertyValue(k)] as const);
    entries.forEach(([k, v]) => body.setProperty(k, v));
    return () => previous.forEach(([k, v]) => (v ? body.setProperty(k, v) : body.removeProperty(k)));
  }, [c]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div style={style} className={className}>{children}</div>;
}

/** Situação de agora, no fuso do estabelecimento (0 = segunda no expediente). */
function openStatus(tenant: PublicTenant): { open: boolean; label: string } {
  const now = new Date();
  const wd = weekdayOf(isoDate(now, tenant.timezone));
  const hhmm = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: tenant.timezone }).format(now);
  const today = tenant.business_hours.filter((h) => h.weekday === wd).sort((a, b) => a.start_time.localeCompare(b.start_time));
  if (!today.length) return { open: false, label: "Fechado hoje" };
  const current = today.find((h) => h.start_time.slice(0, 5) <= hhmm && hhmm < h.end_time.slice(0, 5));
  if (current) return { open: true, label: `Aberto agora · até ${current.end_time.slice(0, 5)}` };
  const later = today.find((h) => h.start_time.slice(0, 5) > hhmm);
  if (later) return { open: false, label: `Abre hoje às ${later.start_time.slice(0, 5)}` };
  return { open: false, label: "Fechado agora" };
}

export function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-label={`${value.toLocaleString("pt-BR")} de 5 estrelas`} role="img">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} aria-hidden className={cn("size-3.5", i <= Math.round(value) ? "fill-beak text-beak" : "fill-muted text-muted-foreground/30")} />
      ))}
    </span>
  );
}

function SocialButton({ href, label, children }: { href: string; label: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" aria-label={label} title={label}
      className="grid size-7 place-items-center rounded-full bg-muted text-foreground/70 transition-colors hover:bg-primary-soft hover:text-primary [&_svg]:size-3.5">
      {children}
    </a>
  );
}

export function TenantHeader({ tenant, compact, onRatingClick }: { tenant: PublicTenant; compact?: boolean; onRatingClick?: () => void }) {
  const logo = (size: string, text: string) => (
    <div className={cn("grid shrink-0 place-items-center overflow-hidden bg-primary text-primary-foreground", size)}>
      {tenant.logo ? <img src={tenant.logo} alt={`Logo ${tenant.name}`} className="size-full object-cover" /> : <span aria-hidden className={cn("font-heading font-bold", text)}>{initials(tenant.name)}</span>}
    </div>
  );

  if (compact) {
    return (
      <header className="sticky top-0 z-20 border-b border-foreground/5 bg-background/80 backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-2.5">
          {logo("size-9 rounded-full", "text-[13px]")}
          <div className="min-w-0">
            <p className="truncate font-heading text-[15px] leading-tight font-bold"><Link href={`/agendar/${tenant.slug}`}>{tenant.name}</Link></p>
            <p className="truncate text-[11.5px] text-muted-foreground">{tenant.segment}</p>
          </div>
        </div>
      </header>
    );
  }

  const status = openStatus(tenant);
  const insta = tenant.instagram?.replace(/^@/, "").trim();
  const tiktok = tenant.tiktok?.replace(/^@/, "").trim();
  const fb = tenant.facebook?.trim();
  const phone = tenant.whatsapp || tenant.phone;
  const hasSocial = !!(phone || insta || fb || tiktok || tenant.website);
  return (
    <header>
      <div className="mx-auto max-w-2xl px-4 pt-4 sm:pt-6">
        <div className="surface p-4 sm:p-5">
          <div className="flex items-center gap-4">
            {logo("size-[76px] rounded-full shadow-md ring-4 ring-primary-soft", "text-xl")}
            <div className="min-w-0 flex-1">
              <h1 className="font-heading text-[22px] leading-tight font-extrabold tracking-[-0.01em] sm:text-[24px]">
                <Link href={`/agendar/${tenant.slug}`}>{tenant.name}</Link>
              </h1>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
                <span>{tenant.segment}</span>
                {tenant.rating.count > 0 && tenant.rating.average !== null && (
                  <>
                    <span aria-hidden>·</span>
                    <button type="button" onClick={onRatingClick} className="inline-flex items-center gap-1 font-semibold text-foreground hover:underline">
                      <Star aria-hidden className="size-3.5 fill-beak text-beak" />
                      {tenant.rating.average.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}
                      <span className="font-normal text-muted-foreground">({tenant.rating.count})</span>
                    </button>
                  </>
                )}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                <p className={cn("inline-flex items-center gap-1.5 text-[12.5px] font-medium", status.open ? "text-primary" : "text-muted-foreground")}>
                  <span className={cn("size-1.5 rounded-full", status.open ? "bg-primary" : "bg-muted-foreground/50")} />
                  {status.label}
                </p>
                {hasSocial && (
                  <div className="ml-auto flex gap-1">
                    {phone && <SocialButton href={whatsappLink(phone)} label="WhatsApp"><MessageCircle /></SocialButton>}
                    {insta && <SocialButton href={`https://instagram.com/${encodeURIComponent(insta)}`} label="Instagram"><InstagramIcon /></SocialButton>}
                    {fb && <SocialButton href={fb.startsWith("http") ? fb : `https://facebook.com/${encodeURIComponent(fb)}`} label="Facebook"><FacebookIcon /></SocialButton>}
                    {tiktok && <SocialButton href={`https://www.tiktok.com/@${encodeURIComponent(tiktok)}`} label="TikTok"><TikTokIcon /></SocialButton>}
                    {tenant.website && <SocialButton href={tenant.website} label="Site"><Globe /></SocialButton>}
                  </div>
                )}
              </div>
            </div>
          </div>

          {tenant.address && (
            <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(tenant.address)}`} target="_blank" rel="noreferrer"
              className="mt-3.5 flex min-w-0 items-center gap-1.5 border-t border-foreground/5 pt-3 text-[13px] text-muted-foreground hover:text-primary">
              <MapPin className="size-4 shrink-0 text-primary" /><span className="truncate">{tenant.address}</span>
            </a>
          )}
        </div>
      </div>
    </header>
  );
}

/** Rodapé fixo no pé da tela; o espaçador evita que ele cubra o fim do conteúdo. */
export function PublicFooter() {
  return (
    <>
      <div aria-hidden className="h-14" />
      <footer className="hide-on-kb fixed inset-x-0 bottom-0 z-10 border-t border-foreground/5 bg-background/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex h-9 max-w-2xl items-center justify-center gap-1 px-4 text-[11px] text-muted-foreground">
          Agendamento online por
          <Link href="/" className="inline-flex items-center gap-1 font-medium hover:text-foreground">
            {/* A marca mantém o verde do Tucano, mesmo dentro da cor do estabelecimento. */}
            <span style={{ "--primary": "oklch(0.5 0.11 164)" } as React.CSSProperties} className="inline-flex"><LogoMark className="size-4" /></span>
            Tucano Agende
          </Link>
          <span aria-hidden>·</span>
          <Link href="/privacidade" className="hover:text-foreground">Privacidade</Link>
        </div>
      </footer>
    </>
  );
}
