import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/** Grade de indicadores, um cartão por número (use <Stat> dentro). */
export function StatGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("surface grid grid-cols-2 gap-px overflow-hidden bg-foreground/[0.05] sm:grid-cols-4", className)}>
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
    <div className={cn("min-w-0 bg-card px-4 py-3.5", className)}>
      <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
        {Icon && <Icon className="size-3.5 shrink-0 opacity-70" />}
        <span className="truncate">{label}</span>
      </div>
      <div className={cn("mt-1 truncate text-[18px] font-semibold leading-tight tabular", toneCls)}>{value}</div>
      {hint && <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}
