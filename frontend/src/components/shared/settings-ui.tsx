"use client";

import type { LucideIcon } from "lucide-react";
import { useEffect, useRef } from "react";

import { ScrollRow } from "@/components/shared/scroll-row";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/** Abas no formato de filtros (como as categorias da página de agendamento). */
export function ChipTabs<T extends string>({ items, value, onChange, label, className }: {
  items: { value: T; label: string; icon?: LucideIcon }[]; value: T; onChange: (v: T) => void; label: string; className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  // Mantém a aba escolhida inteira à vista na fileira rolável.
  useEffect(() => {
    box.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
  }, [value]);
  return (
    <div ref={box} className={cn("-mx-4 min-w-0 md:mx-0", className)}>
      <ScrollRow role="tablist" label={label} className="gap-2 px-4 py-1 md:px-0">
        {items.map((it) => {
          const on = it.value === value;
          return (
            <button key={it.value} type="button" role="tab" aria-selected={on} onClick={() => onChange(it.value)}
              className={cn("inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-card px-3.5 text-[13px] font-medium shadow-[0_1px_2px_oklch(0.2_0.02_165/0.06)] ring-1 ring-foreground/5 transition-colors",
                on ? "bg-primary text-primary-foreground ring-primary" : "text-foreground/80 hover:text-foreground")}>
              {it.icon && <it.icon className="size-4" />}
              {it.label}
            </button>
          );
        })}
      </ScrollRow>
    </div>
  );
}

/** Grupo de opções liga/desliga num bloco só, com divisórias (estilo Ajustes do iPhone). */
export function SwitchGroup({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("divide-y divide-foreground/5 overflow-hidden rounded-2xl bg-muted/40 ring-1 ring-foreground/5", className)}>{children}</div>;
}

export function SwitchRow({ label, hint, checked, onChange, disabled }: {
  label: React.ReactNode; hint?: React.ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean;
}) {
  return (
    <label className={cn("flex cursor-pointer items-center justify-between gap-3 px-3.5 py-3", disabled && "cursor-not-allowed opacity-60")}>
      <span className="min-w-0">
        <span className="block text-[14px] leading-snug">{label}</span>
        {hint && <span className="mt-0.5 block text-[12px] text-muted-foreground">{hint}</span>}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </label>
  );
}

/** Ação de salvar que acompanha a rolagem em formulários longos (fica acima do menu no celular). */
export function SaveBar({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("sticky bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] z-10 mt-5 flex justify-end md:bottom-4 [html[data-kb]_&]:bottom-3", className)}>
      {children}
    </div>
  );
}
