"use client";

import { CheckCircle2, CircleDollarSign, Globe, LogIn, Play, Square, Timer } from "lucide-react";

import { STATUS_DOT, STATUS_LABEL } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { money, timeOf } from "@/lib/format";
import type { Appointment } from "@/lib/types";
import { cn } from "@/lib/utils";

import { Elapsed } from "./elapsed";

export type QuickAction = "confirm" | "check_in" | "start" | "finish" | "pay";

export function primaryAction(a: Appointment): QuickAction | null {
  // Com sinal pendente, abre o agendamento para conferir (não confirma com um toque).
  if (a.status === "pending" && (a.deposit_status === "awaiting" || a.deposit_status === "reported")) return null;
  if (a.status === "pending") return "confirm";
  if (a.status === "confirmed") return "check_in";
  if (a.status === "waiting") return "start";
  if (a.status === "in_progress") return "finish";
  if (a.status === "completed" && Number(a.balance_due) > 0) return "pay";
  return null;
}

const QUICK: Record<QuickAction, { label: string; icon: typeof Play }> = {
  confirm: { label: "Confirmar", icon: CheckCircle2 },
  check_in: { label: "Chegou", icon: LogIn },
  start: { label: "Iniciar", icon: Play },
  finish: { label: "Finalizar", icon: Square },
  pay: { label: "Receber", icon: CircleDollarSign },
};

const DEPOSIT_CHIP: Partial<Record<Appointment["deposit_status"], { label: string; cls: string }>> = {
  awaiting: { label: "aguardando sinal", cls: "bg-amber-100 text-amber-800" },
  reported: { label: "conferir sinal", cls: "bg-amber-400 text-amber-950" },
  refund_pending: { label: "devolver sinal?", cls: "bg-red-100 text-red-700" },
};

/** Lista de agendamentos: um cartão por atendimento. */
export function AppointmentList({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("grid gap-2", className)}>{children}</div>;
}

export function AppointmentCard({ appt, tz, onOpen, onQuick, showProfessional = true, showCustomer = true, canOperate = true, canPay = true, showMoney = true }: {
  appt: Appointment;
  tz: string;
  onOpen: (a: Appointment) => void;
  onQuick?: (a: Appointment, action: QuickAction) => void;
  showProfessional?: boolean;
  /** false: título vira o serviço (ex.: histórico dentro da ficha do cliente). */
  showCustomer?: boolean;
  canOperate?: boolean;
  canPay?: boolean;
  showMoney?: boolean;
}) {
  const action = primaryAction(appt);
  const allowed = action && (action === "pay" ? canPay : canOperate);
  const Quick = action ? QUICK[action] : null;
  const muted = appt.status === "cancelled" || appt.status === "no_show";
  // Situação do pagamento só importa depois do atendimento (ou se já houve pagamento).
  const showPay = showMoney && !muted && (appt.status === "completed" || appt.payment_status !== "pending");

  const PAY_TEXT = { pending: "a receber", partial: "pagamento parcial", paid: "pago", refunded: "estornado" } as const;
  return (
    <div className={cn("surface flex items-center gap-3 px-3.5 py-3", muted && "opacity-55")}>
      <button type="button" onClick={() => onOpen(appt)} className="flex min-w-0 flex-1 items-center gap-3.5 text-left" aria-label={`Abrir agendamento de ${appt.customer.name}`}>
        <div className="w-11 shrink-0 leading-tight">
          <p className="text-[15px] font-semibold tabular">{timeOf(appt.start_at, tz)}</p>
          <p className="text-[11.5px] text-muted-foreground tabular">{timeOf(appt.end_at, tz)}</p>
        </div>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="flex items-baseline justify-between gap-2">
            <p className="flex min-w-0 items-center gap-1 text-[14.5px] font-semibold">
              <span className="truncate">{showCustomer ? appt.customer.name : appt.services.join(" + ")}</span>
              {appt.source === "online" && <Globe className="size-3 shrink-0 text-muted-foreground" aria-label="Agendado online" />}
            </p>
            {showMoney && <span className="shrink-0 text-[13.5px] font-medium tabular">{money(appt.total)}</span>}
          </div>
          <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground">
            {showCustomer ? appt.services.join(" + ") : `com ${appt.professional.name}`}
            {showCustomer && showProfessional && <> · {appt.professional.name}</>}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-[12px]">
            <span className={cn("size-1.5 shrink-0 rounded-full", STATUS_DOT[appt.status])} aria-hidden />
            {appt.status === "in_progress" && appt.started_at ? (
              <span className="inline-flex items-center gap-1 font-medium text-primary"><Timer className="size-3" />Em atendimento · <Elapsed since={appt.started_at} /></span>
            ) : <span className={cn("font-medium text-foreground/70", appt.status === "cancelled" && "line-through")}>{STATUS_LABEL[appt.status]}</span>}
            {DEPOSIT_CHIP[appt.deposit_status] && (
              <span className={cn("rounded-full px-1.5 py-px text-[11px] font-semibold", DEPOSIT_CHIP[appt.deposit_status]!.cls)}>
                {DEPOSIT_CHIP[appt.deposit_status]!.label}
              </span>
            )}
            {showPay && (
              <span className={cn("font-medium", appt.payment_status === "paid" ? "text-emerald-600" : appt.payment_status === "refunded" ? "text-red-600" : "text-amber-600")}>· {PAY_TEXT[appt.payment_status]}</span>
            )}
          </p>
        </div>
      </button>
      {allowed && Quick && onQuick && (
        <Button size="sm" variant={action === "finish" || action === "start" ? "default" : "outline"} onClick={() => onQuick(appt, action!)}
          className="shrink-0" aria-label={Quick.label}>
          <Quick.icon /> <span className="hidden sm:inline">{Quick.label}</span>
        </Button>
      )}
    </div>
  );
}
