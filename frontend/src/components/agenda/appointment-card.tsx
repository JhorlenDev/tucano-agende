"use client";

import { CheckCircle2, CircleDollarSign, Globe, LogIn, Play, Square, Timer } from "lucide-react";

import { PaymentBadge, STATUS_DOT, STATUS_LABEL } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { money, timeOf } from "@/lib/format";
import type { Appointment } from "@/lib/types";
import { cn } from "@/lib/utils";

import { Elapsed } from "./elapsed";

export type QuickAction = "confirm" | "check_in" | "start" | "finish" | "pay";

export function primaryAction(a: Appointment): QuickAction | null {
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

/** Lista compacta: linhas separadas por divisórias num único bloco. */
export function AppointmentList({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("divide-y overflow-hidden rounded-xl border bg-card", className)}>{children}</div>;
}

export function AppointmentCard({ appt, tz, onOpen, onQuick, showProfessional = true, canOperate = true, canPay = true, showMoney = true }: {
  appt: Appointment;
  tz: string;
  onOpen: (a: Appointment) => void;
  onQuick?: (a: Appointment, action: QuickAction) => void;
  showProfessional?: boolean;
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

  return (
    <div className={cn("flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-muted/40", appt.status === "in_progress" && "bg-primary-soft/40", muted && "opacity-55")}>
      <button type="button" onClick={() => onOpen(appt)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Abrir agendamento de ${appt.customer.name}`}>
        <div className="w-10 shrink-0 leading-tight">
          <p className="text-[13px] font-semibold tabular">{timeOf(appt.start_at, tz)}</p>
          <p className="text-[11px] text-muted-foreground tabular">{timeOf(appt.end_at, tz)}</p>
        </div>
        <span className={cn("h-8 w-[3px] shrink-0 rounded-full", STATUS_DOT[appt.status])} aria-hidden />
        <div className="min-w-0 flex-1 leading-tight">
          <div className="flex items-baseline justify-between gap-2">
            <p className="flex min-w-0 items-center gap-1 text-[13.5px] font-medium">
              <span className="truncate">{appt.customer.name}</span>
              {appt.source === "online" && <Globe className="size-3 shrink-0 text-muted-foreground" aria-label="Agendado online" />}
            </p>
            {showMoney && <span className="shrink-0 text-[12.5px] font-medium tabular">{money(appt.total)}</span>}
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-2 text-[12px] text-muted-foreground">
            <p className="truncate">
              {appt.services.join(" + ")}
              {showProfessional && <> · {appt.professional.name}</>}
            </p>
            <span className="flex shrink-0 items-center gap-1.5">
              {appt.status === "in_progress" && appt.started_at ? (
                <span className="inline-flex items-center gap-1 font-medium text-primary"><Timer className="size-3" /><Elapsed since={appt.started_at} /></span>
              ) : <StatusText status={appt.status} />}
              {showPay && <PaymentBadge status={appt.payment_status} />}
            </span>
          </div>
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

function StatusText({ status }: { status: Appointment["status"] }) {
  return <span className="text-[11.5px]">{STATUS_LABEL[status]}</span>;
}
