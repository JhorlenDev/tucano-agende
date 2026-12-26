"use client";

import { CheckCircle2, CircleDollarSign, LogIn, Play, Square, Timer } from "lucide-react";

import { PaymentBadge, STATUS_DOT, StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { minutes, money, timeOf } from "@/lib/format";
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

  return (
    <div
      className={cn(
        "group flex items-stretch gap-3 rounded-xl border bg-card px-3 py-2.5 transition-colors hover:border-foreground/15",
        appt.status === "in_progress" && "border-primary/40 bg-primary-soft/40",
        muted && "opacity-60",
      )}
    >
      <button type="button" onClick={() => onOpen(appt)} className="flex min-w-0 flex-1 items-stretch gap-3 text-left" aria-label={`Abrir agendamento de ${appt.customer.name}`}>
        <div className="flex w-11 shrink-0 flex-col items-start">
          <span className="text-[13px] font-semibold tabular">{timeOf(appt.start_at, tz)}</span>
          <span className="text-[11px] text-muted-foreground tabular">{timeOf(appt.end_at, tz)}</span>
        </div>
        <span className={cn("w-0.5 shrink-0 rounded-full", STATUS_DOT[appt.status])} aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-[13.5px] font-medium">{appt.customer.name}</p>
            {appt.source === "online" && <span className="rounded bg-muted px-1 text-[10px] text-muted-foreground" title="Agendado pela página pública">online</span>}
          </div>
          <p className="truncate text-[12px] text-muted-foreground">
            {appt.services.join(" + ")} · {minutes(appt.duration_minutes)}
            {showProfessional && <> · {appt.professional.name}</>}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <StatusBadge status={appt.status} />
            {appt.status === "in_progress" && appt.started_at && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-primary"><Timer className="size-3" /><Elapsed since={appt.started_at} /></span>
            )}
            {showMoney && (
              <>
                <span className="text-[12px] font-medium tabular">{money(appt.total)}</span>
                {appt.status !== "cancelled" && <PaymentBadge status={appt.payment_status} />}
              </>
            )}
          </div>
        </div>
      </button>
      {allowed && Quick && onQuick && (
        <div className="flex items-center">
          <Button size="sm" variant={action === "finish" || action === "start" ? "default" : "outline"} onClick={() => onQuick(appt, action!)}>
            <Quick.icon /> <span className="hidden sm:inline">{Quick.label}</span>
            <span className="sr-only sm:hidden">{Quick.label}</span>
          </Button>
        </div>
      )}
    </div>
  );
}
