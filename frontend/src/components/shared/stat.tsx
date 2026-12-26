import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export function Stat({ label, value, icon: Icon, tone = "default", hint, className }: {
  label: string; value: React.ReactNode; icon?: LucideIcon; tone?: "default" | "primary" | "warning" | "danger" | "muted";
  hint?: string; className?: string;
}) {
  const toneCls = {
    default: "text-foreground",
    primary: "text-primary",
    warning: "text-amber-600",
    danger: "text-red-600",
    muted: "text-muted-foreground",
  }[tone];
  return (
    <div className={cn("rounded-xl border bg-card px-3 py-2.5", className)}>
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
        {Icon && <Icon className="size-3.5" />}
        <span className="truncate">{label}</span>
      </div>
      <div className={cn("mt-0.5 text-lg font-semibold tabular", toneCls)}>{value}</div>
      {hint && <div className="text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}
