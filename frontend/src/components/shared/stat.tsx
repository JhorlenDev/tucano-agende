import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/** Bloco de indicadores com divisórias finas (use <Stat> dentro). */
export function StatGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-border shadow-[0_1px_2px_oklch(0.2_0.02_165/0.05)] ring-1 ring-foreground/[0.035] sm:grid-cols-4", className)}>
      {children}
    </div>
  );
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
  return (
    <div className={cn("min-w-0 bg-card px-3.5 py-3", className)}>
      <div className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
        {Icon && <Icon className="size-3.5 shrink-0" />}
        <span className="truncate">{label}</span>
      </div>
      <div className={cn("mt-1 truncate text-[17px] font-semibold leading-tight tabular", toneCls)}>{value}</div>
      {hint && <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}
