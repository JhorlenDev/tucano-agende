"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Building2, CircleDollarSign, FlaskConical, PauseCircle, TrendingUp, UserMinus, UserPlus } from "lucide-react";

import { PageHeader, Section } from "@/components/shared/page-header";
import { Stat } from "@/components/shared/stat";
import { ErrorState, ListSkeleton } from "@/components/shared/states";
import { api } from "@/lib/api";
import { money } from "@/lib/format";

type Dashboard = {
  tenants_total: number; tenants_active: number; trialing: number; active: number; past_due: number; suspended: number; cancelled: number;
  mrr: string; new_this_month: number; cancellations_this_month: number; pending_invoices: number; growth: { month: string; new: number }[];
};

export default function PlatformDashboard() {
  const q = useQuery({ queryKey: ["platform", "dashboard"], queryFn: () => api<Dashboard>("/platform/dashboard/") });
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <ListSkeleton rows={4} />;
  const d = q.data;
  const max = Math.max(1, ...d.growth.map((g) => g.new));
  return (
    <div className="grid gap-4">
      <PageHeader title="Visão geral" description="Indicadores das empresas assinantes" />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Stat label="Receita recorrente (MRR)" value={money(d.mrr)} icon={CircleDollarSign} tone="primary" hint="Assinaturas ativas e em atraso" />
        <Stat label="Empresas" value={d.tenants_total} icon={Building2} hint={`${d.tenants_active} ativas`} />
        <Stat label="Assinaturas ativas" value={d.active} icon={TrendingUp} tone="primary" />
        <Stat label="Em teste" value={d.trialing} icon={FlaskConical} />
        <Stat label="Em atraso" value={d.past_due} icon={AlertTriangle} tone={d.past_due ? "warning" : "default"} />
        <Stat label="Suspensas" value={d.suspended} icon={PauseCircle} tone={d.suspended ? "danger" : "default"} />
        <Stat label="Novas no mês" value={d.new_this_month} icon={UserPlus} />
        <Stat label="Cancelamentos no mês" value={d.cancellations_this_month} icon={UserMinus} hint={`${d.cancelled} canceladas no total`} />
      </div>
      {d.pending_invoices > 0 && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
          {d.pending_invoices} mensalidade(s) vencida(s) aguardando pagamento.
        </p>
      )}
      <Section title="Novas empresas por mês">
        {!d.growth.length ? <p className="text-[13px] text-muted-foreground">Sem dados no período.</p> : (
          <div className="flex h-40 items-end gap-2" role="img" aria-label="Gráfico de novas empresas por mês">
            {d.growth.map((g) => (
              <div key={g.month} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[11px] tabular">{g.new}</span>
                <div className="w-full max-w-10 rounded-t bg-primary" style={{ height: `${(g.new / max) * 110}px` }} />
                <span className="text-[10.5px] text-muted-foreground">{g.month.slice(5)}/{g.month.slice(2, 4)}</span>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}
