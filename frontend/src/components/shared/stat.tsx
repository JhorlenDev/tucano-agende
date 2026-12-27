import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/** Grade de indicadores, um cartão por número (use <Stat> dentro). */
export function StatGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-2 gap-2.5 sm:grid-cols-4", className)}>{children}</div>;
}

export function Stat({ label, value, icon: Icon, tone = "default", hint, className }: {
  label: string; value: React.ReactNode; icon?: LucideIcon; tone?: "default" | "primary" | "warning" | "danger" | "muted";
  hint?: React.ReactNode; className?: string;
}) {
  const toneCls = {
    default: "text-foreground",
    primary: "text-primary",
    warning: "text-amber-600",
    danger: "text-red-600",
    muted: "text-muted-foreground",
  }[tone];
  const tileCls = {
    default: "bg-sky-50 text-sky-600",
    primary: "bg-primary-soft text-primary",
    warning: "bg-amber-50 text-amber-600",
    danger: "bg-red-50 text-red-600",
    muted: "bg-muted text-muted-foreground",
  }[tone];
  return (
    <div className={cn("surface min-w-0 p-3.5", className)}>
      <div className="flex items-center gap-2 text-[12px] font-medium text-muted-foreground">
        {Icon && <span aria-hidden className={cn("grid size-7 shrink-0 place-items-center rounded-lg", tileCls)}><Icon className="size-3.5" strokeWidth={2.2} /></span>}
        <span className="truncate">{label}</span>
      </div>
      <div className={cn("mt-2 truncate text-[19px] font-bold leading-tight tabular", toneCls)}>{value}</div>
      {hint && <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}
