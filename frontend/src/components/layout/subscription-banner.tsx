"use client";

import { AlertTriangle, Clock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { useTenantSession } from "@/hooks/use-session";
import { dateOf } from "@/lib/format";

export function SubscriptionBanner() {
  const { active } = useTenantSession();
  const sub = active.subscription;
  const [now] = useState(() => Date.now());
  if (!sub) return null;
  const canManage = active.permissions.includes("subscription.manage");
  const link = canManage ? <Link href="/painel/assinatura" className="font-medium underline underline-offset-2">Ver assinatura</Link> : null;

  if (sub.status === "suspended" || sub.status === "cancelled") {
    return (
      <div role="alert" className="flex items-center gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-[12.5px] text-red-800">
        <AlertTriangle className="size-4 shrink-0" />
        <span>Assinatura {sub.status === "suspended" ? "suspensa" : "cancelada"}: o painel está em modo somente leitura e a página pública não recebe novos agendamentos. Seus dados estão preservados. {link}</span>
      </div>
    );
  }
  if (sub.status === "past_due") {
    return (
      <div role="status" className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-[12.5px] text-amber-900">
        <AlertTriangle className="size-4 shrink-0" />
        <span>Mensalidade vencida. Regularize até {sub.grace_ends_at ? dateOf(sub.grace_ends_at) : "o fim da tolerância"} para evitar a suspensão. {link}</span>
      </div>
    );
  }
  if (sub.status === "trialing" && sub.due_at) {
    const days = Math.max(0, Math.ceil((new Date(sub.due_at).getTime() - now) / 86_400_000));
    return (
      <div className="flex items-center gap-2 border-b bg-primary-soft px-4 py-1.5 text-[12.5px] text-primary-soft-foreground">
        <Clock className="size-3.5 shrink-0" />
        <span>Período de teste: {days} dia(s) restante(s) no plano {sub.plan}. {link}</span>
      </div>
    );
  }
  return null;
}
