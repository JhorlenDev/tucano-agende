import type { AppointmentStatus, PaymentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const APPT: Record<AppointmentStatus, { label: string; cls: string }> = {
  pending: { label: "Pendente", cls: "bg-amber-50 text-amber-700 ring-amber-600/20" },
  confirmed: { label: "Confirmado", cls: "bg-sky-50 text-sky-700 ring-sky-600/20" },
  waiting: { label: "Aguardando", cls: "bg-violet-50 text-violet-700 ring-violet-600/20" },
  in_progress: { label: "Em atendimento", cls: "bg-primary-soft text-primary-soft-foreground ring-primary/25" },
  completed: { label: "Finalizado", cls: "bg-zinc-100 text-zinc-700 ring-zinc-500/20" },
  no_show: { label: "Ausente", cls: "bg-orange-50 text-orange-700 ring-orange-600/20" },
  cancelled: { label: "Cancelado", cls: "bg-red-50 text-red-700 ring-red-600/15 line-through decoration-red-300" },
};

const PAY: Record<PaymentStatus, { label: string; cls: string }> = {
  pending: { label: "A receber", cls: "bg-amber-50 text-amber-700" },
  partial: { label: "Parcial", cls: "bg-orange-50 text-orange-700" },
  paid: { label: "Pago", cls: "bg-primary-soft text-primary-soft-foreground" },
  refunded: { label: "Estornado", cls: "bg-red-50 text-red-700" },
};

export const STATUS_DOT: Record<AppointmentStatus, string> = {
  pending: "bg-amber-500",
  confirmed: "bg-sky-500",
  waiting: "bg-violet-500",
  in_progress: "bg-primary",
  completed: "bg-zinc-400",
  no_show: "bg-orange-500",
  cancelled: "bg-red-400",
};

export function StatusBadge({ status, className }: { status: AppointmentStatus; className?: string }) {
  const s = APPT[status];
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset", s.cls, className)}>
      {s.label}
    </span>
  );
}

export function PaymentBadge({ status, className }: { status: PaymentStatus; className?: string }) {
  const s = PAY[status];
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium", s.cls, className)}>{s.label}</span>;
}

export const STATUS_LABEL = Object.fromEntries(Object.entries(APPT).map(([k, v]) => [k, v.label])) as Record<AppointmentStatus, string>;
