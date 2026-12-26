import { cn } from "@/lib/utils";

/** Marca Tucano Agende (símbolo provisório: tucano estilizado + relógio). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <rect width="32" height="32" rx="9" className="fill-primary" />
      <circle cx="13" cy="15" r="7.5" fill="white" />
      <path d="M13 10.5v4.7l3 1.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="text-primary" fill="none" />
      <path d="M19.5 11.5c3.2-.6 6.6.4 8 3.2-2.6.9-5.4 1-8 .6" fill="#f59e0b" />
    </svg>
  );
}

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      {!compact && (
        <span className="leading-none">
          <span className="block text-[15px] font-semibold tracking-tight">Tucano Agende</span>
          <span className="block text-[10px] text-muted-foreground">por Tucano Dev</span>
        </span>
      )}
    </span>
  );
}
