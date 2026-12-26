"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { toast } from "sonner";

import { useTenantSession } from "@/hooks/use-session";
import { useAppointmentAction } from "@/lib/queries";
import type { Appointment, AppointmentDetail } from "@/lib/types";

import type { QuickAction } from "./appointment-card";
import { AppointmentSheet } from "./appointment-sheet";
import { FinishDialog, PaymentDialog, RescheduleDialog } from "./dialogs";

type Ctx = {
  open: (a: Appointment) => void;
  quick: (a: Appointment, action: QuickAction) => void;
  perms: { canOperate: boolean; canPay: boolean; showMoney: boolean };
};

const AgendaCtx = createContext<Ctx | null>(null);

export function useAgendaActions() {
  const ctx = useContext(AgendaCtx);
  if (!ctx) throw new Error("useAgendaActions fora do AgendaActionsProvider");
  return ctx;
}

export function AgendaActionsProvider({ children }: { children: React.ReactNode }) {
  const { can } = useTenantSession();
  const action = useAppointmentAction();
  const [openId, setOpenId] = useState<string | null>(null);
  const [finish, setFinish] = useState<Appointment | AppointmentDetail | null>(null);
  const [pay, setPay] = useState<Appointment | AppointmentDetail | null>(null);
  const [reschedule, setReschedule] = useState<AppointmentDetail | null>(null);

  const quick = useCallback((a: Appointment, q: QuickAction) => {
    if (q === "finish") return setFinish(a);
    if (q === "pay") return setPay(a);
    const map = { confirm: ["confirm", "Confirmado"], check_in: ["check-in", "Chegada registrada"], start: ["start", "Atendimento iniciado"] } as const;
    const [name, msg] = map[q];
    action.mutate({ id: a.id, action: name }, { onSuccess: () => toast.success(msg) });
  }, [action]);

  const value: Ctx = {
    open: (a) => setOpenId(a.id),
    quick,
    perms: {
      canOperate: can("agenda.operate"),
      canPay: can("finance.register_payment"),
      showMoney: can("finance.view") || can("earnings.view_own") || can("finance.register_payment"),
    },
  };

  return (
    <AgendaCtx.Provider value={value}>
      {children}
      <AppointmentSheet id={openId} onClose={() => setOpenId(null)} handlers={{ onFinish: setFinish, onPay: setPay, onReschedule: setReschedule }} />
      <FinishDialog appt={finish} open={!!finish} onOpenChange={(o) => !o && setFinish(null)}
        onDone={(a) => { if (Number(a.balance_due) > 0 && can("finance.register_payment")) setPay(a); }} />
      <PaymentDialog appt={pay} open={!!pay} onOpenChange={(o) => !o && setPay(null)} />
      <RescheduleDialog appt={reschedule} open={!!reschedule} onOpenChange={(o) => !o && setReschedule(null)} />
    </AgendaCtx.Provider>
  );
}
