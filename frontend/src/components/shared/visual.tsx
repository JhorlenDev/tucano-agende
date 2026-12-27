import type { LucideIcon } from "lucide-react";

import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Peças visuais compartilhadas entre a página pública e o painel. */

/** Cores estáveis por nome para o avatar sem foto. */
export function avatarColors(name: string): React.CSSProperties {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return { background: `oklch(0.93 0.05 ${h})`, color: `oklch(0.38 0.09 ${h})` };
}

export function NameAvatar({ name, src, className }: { name: string; src?: string | null; className?: string }) {
  return src ? (
    <img src={src} alt="" className={cn("size-10 shrink-0 rounded-full object-cover", className)} />
  ) : (
    <span aria-hidden style={avatarColors(name)} className={cn("grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-bold", className)}>
      {initials(name)}
    </span>
  );
}

export type Tone = "primary" | "amber" | "sky" | "violet" | "rose" | "orange" | "zinc" | "red";

export const TONE: Record<Tone, string> = {
  primary: "bg-primary-soft text-primary",
  amber: "bg-amber-50 text-amber-600",
  sky: "bg-sky-50 text-sky-600",
  violet: "bg-violet-50 text-violet-600",
  rose: "bg-rose-50 text-rose-600",
  orange: "bg-orange-50 text-orange-600",
  zinc: "bg-zinc-100 text-zinc-600",
  red: "bg-red-50 text-red-600",
};

/** Quadradinho colorido com ícone (estilo iOS). */
export function IconTile({ icon: Icon, tone = "primary", className, iconClassName }: {
  icon: LucideIcon; tone?: Tone; className?: string; iconClassName?: string;
}) {
  return (
    <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-xl", TONE[tone], className)}>
      <Icon className={cn("size-5", iconClassName)} strokeWidth={1.9} />
    </span>
  );
}

/** Etiqueta arredondada para preço, duração, quantidade etc. */
export function Chip({ children, tone = "muted", icon: Icon, className }: {
  children: React.ReactNode; tone?: "muted" | "primary" | Tone; icon?: LucideIcon; className?: string;
}) {
  const cls = tone === "muted" ? "bg-muted text-muted-foreground" : tone === "primary" ? "bg-primary-soft text-primary-soft-foreground" : TONE[tone];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-medium tabular", cls, className)}>
      {Icon && <Icon className="size-3" />}
      {children}
    </span>
  );
}
