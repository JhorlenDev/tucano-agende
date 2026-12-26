"use client";

import { useQuery } from "@tanstack/react-query";
import { Clock, ImageIcon, Mail, MapPin, MessageCircle, Star } from "lucide-react";
import { useState } from "react";

import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { ErrorState, ListSkeleton } from "@/components/shared/states";
import { api } from "@/lib/api";
import { isoDate, weekdayOf, whatsappLink } from "@/lib/format";
import { cn } from "@/lib/utils";

import { Stars } from "./brand";
import type { PublicPhoto, PublicReviews, PublicTenant } from "./types";

export type PublicTab = "services" | "portfolio" | "reviews" | "about";

export function PublicTabs({ tenant, value, onChange }: { tenant: PublicTenant; value: PublicTab; onChange: (t: PublicTab) => void }) {
  const tabs: [PublicTab, string, number | null][] = [
    ["services", "Serviços", null],
    ...(tenant.portfolio_count > 0 ? [["portfolio", "Portfólio", tenant.portfolio_count] as [PublicTab, string, number]] : []),
    ["reviews", "Avaliações", tenant.rating.count || null],
    ["about", "Sobre", null],
  ];
  return (
    <div role="tablist" aria-label="Seções da página" className="flex gap-1 overflow-x-auto rounded-full bg-muted p-1 scrollbar-none">
      {tabs.map(([id, label, n]) => (
        <button key={id} type="button" role="tab" aria-selected={value === id} onClick={() => onChange(id)}
          className={cn(
            "flex h-9 flex-1 shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-medium whitespace-nowrap text-muted-foreground transition-colors",
            value === id && "bg-card text-foreground shadow-[0_1px_3px_oklch(0.2_0.02_165/0.12)]",
          )}>
          {label}
          {n !== null && <span className="text-[11.5px] font-semibold text-muted-foreground tabular">{n}</span>}
        </button>
      ))}
    </div>
  );
}

export function PortfolioTab({ slug }: { slug: string }) {
  const q = useQuery({ queryKey: ["public", slug, "portfolio"], queryFn: () => api<PublicPhoto[]>(`/public/${slug}/portfolio/`) });
  const [open, setOpen] = useState<PublicPhoto | null>(null);
  if (q.isLoading) return <ListSkeleton rows={3} />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.length) return <Empty icon={ImageIcon} text="Nenhuma foto no portfólio ainda." />;
  return (
    <>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {q.data.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => setOpen(p)} aria-label={p.caption || "Ver foto"}
              className="group relative block aspect-square w-full overflow-hidden rounded-2xl bg-muted">
              <img src={p.image} alt={p.caption} loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-105" />
              {p.caption && (
                <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/60 to-transparent px-2.5 pt-6 pb-2 text-left text-[12px] font-medium text-white">
                  {p.caption}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <ResponsiveDialog open={!!open} onOpenChange={(o) => !o && setOpen(null)} title={open?.caption || "Portfólio"}
        description={open?.professional ? `Por ${open.professional}` : undefined} wide>
        {open && <img src={open.image} alt={open.caption} className="max-h-[70dvh] w-full rounded-2xl object-contain" />}
      </ResponsiveDialog>
    </>
  );
}

function ago(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days < 1) return "hoje";
  if (days === 1) return "ontem";
  if (days < 30) return `há ${days} dias`;
  const months = Math.floor(days / 30);
  return months === 1 ? "há 1 mês" : `há ${months} meses`;
}

export function ReviewsTab({ slug }: { slug: string }) {
  const [all, setAll] = useState(false);
  const q = useQuery({ queryKey: ["public", slug, "reviews"], queryFn: () => api<PublicReviews>(`/public/${slug}/reviews/`) });
  if (q.isLoading) return <ListSkeleton rows={3} />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data!;
  if (!d.count || d.average === null) {
    return <Empty icon={Star} text="Ainda sem avaliações. Elas aparecem aqui depois dos atendimentos." />;
  }
  const max = Math.max(...Object.values(d.distribution), 1);
  return (
    <div className="space-y-3">
      <div className="surface flex items-center gap-5 p-5">
        <div className="text-center">
          <p className="font-heading text-[40px] leading-none font-extrabold tabular">{d.average.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}</p>
          <Stars value={d.average} className="mt-1.5" />
          <p className="mt-1 text-[12px] text-muted-foreground">{d.count} {d.count === 1 ? "avaliação" : "avaliações"}</p>
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          {(["5", "4", "3", "2", "1"] as const).map((k) => (
            <div key={k} className="flex items-center gap-2 text-[11.5px] text-muted-foreground">
              <span className="w-2 tabular">{k}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-beak" style={{ width: `${(d.distribution[k] / max) * 100}%` }} />
              </span>
            </div>
          ))}
        </div>
      </div>
      <ul className="space-y-2">
        {(all ? d.results : d.results.slice(0, 5)).map((r) => (
          <li key={r.id} className="surface p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-[12px] font-bold text-primary-soft-foreground">
                  {r.author.slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold">{r.author}</p>
                  <p className="truncate text-[11.5px] text-muted-foreground">{r.services.join(" + ")} · {r.professional}</p>
                </div>
              </div>
              <span className="shrink-0 text-[11.5px] text-muted-foreground">{ago(r.created_at)}</span>
            </div>
            <Stars value={r.rating} className="mt-2.5" />
            {r.comment && <p className="mt-1.5 text-[13.5px] leading-relaxed text-foreground/85">{r.comment}</p>}
          </li>
        ))}
      </ul>
      {!all && d.results.length > 5 && (
        <button type="button" onClick={() => setAll(true)}
          className="h-11 w-full rounded-full bg-card text-[13.5px] font-semibold shadow-[0_1px_2px_oklch(0.2_0.02_165/0.06)] ring-1 ring-foreground/5 hover:text-primary">
          Ver mais avaliações
        </button>
      )}
    </div>
  );
}

const WEEKDAYS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

export function AboutTab({ tenant }: { tenant: PublicTenant }) {
  const todayWd = weekdayOf(isoDate(new Date(), tenant.timezone));
  const phone = tenant.whatsapp || tenant.phone;
  return (
    <div className="space-y-3">
      {tenant.description && (
        <section className="surface p-4">
          <h2 className="font-heading text-[15px] font-bold">Sobre</h2>
          <p className="mt-1.5 text-[14px] leading-relaxed text-foreground/80">{tenant.description}</p>
        </section>
      )}
      <section className="surface p-4">
        <h2 className="flex items-center gap-2 font-heading text-[15px] font-bold"><Clock className="size-4 text-primary" /> Horário de funcionamento</h2>
        <dl className="mt-2 divide-y divide-foreground/5 text-[13.5px]">
          {WEEKDAYS.map((label, wd) => {
            const ranges = tenant.business_hours.filter((h) => h.weekday === wd).sort((a, b) => a.start_time.localeCompare(b.start_time));
            return (
              <div key={wd} className={cn("flex justify-between py-2", wd === todayWd && "font-semibold text-primary")}>
                <dt>{label}{wd === todayWd && " (hoje)"}</dt>
                <dd className={cn("tabular", !ranges.length && "text-muted-foreground")}>
                  {ranges.length ? ranges.map((h) => `${h.start_time.slice(0, 5)}–${h.end_time.slice(0, 5)}`).join(" · ") : "Fechado"}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>
      {(tenant.address || phone || tenant.email) && (
        <section className="surface divide-y divide-foreground/5 overflow-hidden">
          {tenant.address && (
            <ContactRow icon={MapPin} label="Endereço" value={tenant.address}
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(tenant.address)}`} />
          )}
          {phone && <ContactRow icon={MessageCircle} label="WhatsApp" value="Enviar mensagem" href={whatsappLink(phone)} />}
          {tenant.email && <ContactRow icon={Mail} label="E-mail" value={tenant.email} href={`mailto:${tenant.email}`} />}
        </section>
      )}
    </div>
  );
}

function ContactRow({ icon: Icon, label, value, href }: { icon: typeof MapPin; label: string; value: string; href: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><Icon className="size-4" /></span>
      <span className="min-w-0">
        <span className="block text-[11.5px] text-muted-foreground">{label}</span>
        <span className="block truncate text-[14px] font-medium">{value}</span>
      </span>
    </a>
  );
}

function Empty({ icon: Icon, text }: { icon: typeof Star; text: string }) {
  return (
    <div className="surface flex flex-col items-center px-6 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground"><Icon className="size-6" /></span>
      <p className="mt-3 max-w-xs text-[13.5px] text-muted-foreground">{text}</p>
    </div>
  );
}
