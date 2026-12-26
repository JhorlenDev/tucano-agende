"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, MessageCircle } from "lucide-react";

import { PageHeader, Section } from "@/components/shared/page-header";
import { ErrorState, ListSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { useTenantSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { dateOf, money, whatsappShare } from "@/lib/format";
import type { Invoice, Plan, Subscription } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_CLS: Record<string, string> = {
  trialing: "bg-sky-50 text-sky-700", active: "bg-primary-soft text-primary-soft-foreground", past_due: "bg-amber-50 text-amber-800",
  suspended: "bg-red-50 text-red-700", cancelled: "bg-zinc-100 text-zinc-700",
};

export default function SubscriptionPage() {
  const { tenant } = useTenantSession();
  const q = useQuery({ queryKey: ["subscription"], queryFn: () => api<{ subscription: Subscription | null; invoices: Invoice[]; plans: Plan[] }>("/subscriptions/current/") });
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <ListSkeleton rows={4} />;
  const { subscription: sub, invoices, plans } = q.data;
  const contact = (plan?: string) => whatsappShare(`Olá, Tucano Dev! Sou de ${tenant!.name} (${tenant!.slug}) e quero ${plan ? `mudar para o plano ${plan}` : "falar sobre minha assinatura"}.`);

  return (
    <div className="grid gap-4">
      <PageHeader title="Assinatura" />
      {sub && (
        <Section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[12px] text-muted-foreground">Plano atual</p>
              <p className="text-lg font-semibold">{sub.plan.name} <span className="text-sm font-normal text-muted-foreground">· {money(sub.monthly_price)}/mês</span></p>
              <p className="mt-1 text-[12.5px] text-muted-foreground">
                {sub.effective_status === "trialing" ? `Teste grátis até ${sub.trial_ends_at ? dateOf(sub.trial_ends_at) : "—"}` : sub.current_period_end ? `Próximo vencimento: ${dateOf(sub.current_period_end)}` : ""}
                {sub.grace_days > 0 && ` · tolerância de ${sub.grace_days} dias`}
              </p>
            </div>
            <span className={cn("rounded-md px-2 py-1 text-[12px] font-medium", STATUS_CLS[sub.effective_status])}>{sub.status_label}</span>
          </div>
          <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-[12.5px] text-muted-foreground">
            As mensalidades são gerenciadas pela equipe Tucano Dev. Para pagar, mudar de plano ou cancelar, fale conosco.
          </p>
          <Button variant="outline" size="sm" className="mt-3" render={<a href={contact()} target="_blank" rel="noreferrer" />}><MessageCircle /> Falar com a Tucano Dev</Button>
        </Section>
      )}

      <div className="grid gap-3 md:grid-cols-3">
        {plans.map((p) => {
          const current = sub?.plan.id === p.id;
          return (
            <div key={p.id} className={cn("flex flex-col rounded-xl border bg-card p-4", current && "border-primary ring-1 ring-primary/30")}>
              <p className="text-sm font-semibold">{p.name}</p>
              <p className="mt-1 text-xl font-semibold tabular">{money(p.price_monthly)}<span className="text-xs font-normal text-muted-foreground">/mês</span></p>
              <p className="mt-1 text-[12px] text-muted-foreground">{p.description}</p>
              <ul className="mt-3 grid gap-1 text-[12.5px]">
                <li className="flex gap-1.5"><Check className="size-3.5 text-primary" /> Até {p.max_professionals || "∞"} profissional(is)</li>
                <li className="flex gap-1.5"><Check className="size-3.5 text-primary" /> Página exclusiva, agenda, clientes e financeiro</li>
                {p.feature_labels.map((f) => <li key={f} className="flex gap-1.5"><Check className="size-3.5 text-primary" /> {f}</li>)}
              </ul>
              <div className="mt-auto pt-4">
                {current ? <span className="text-[12px] font-medium text-primary">Seu plano</span> : (
                  <Button variant="outline" size="sm" className="w-full" render={<a href={contact(p.name)} target="_blank" rel="noreferrer" />}>Solicitar mudança</Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Section title="Histórico de cobranças">
        {!invoices.length ? <p className="text-[13px] text-muted-foreground">Nenhuma cobrança registrada.</p> : (
          <ul className="divide-y text-[13px]">
            {invoices.map((i) => (
              <li key={i.id} className="flex items-center justify-between py-2">
                <span>{dateOf(`${i.reference_month}T12:00:00`).slice(3)} · vence {dateOf(`${i.due_date}T12:00:00`)}</span>
                <span className="flex items-center gap-2"><span className="tabular">{money(i.amount)}</span><span className="text-[11.5px] text-muted-foreground">{i.status_label}</span></span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
