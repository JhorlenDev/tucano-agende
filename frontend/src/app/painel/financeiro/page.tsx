"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownCircle, ArrowUpCircle, Banknote, CheckCircle2, Clock, CreditCard, Percent, Plus, QrCode, Receipt, Tag, Trash2, Undo2, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm";
import { Field, NativeSelect } from "@/components/shared/field";
import { PageHeader, Section } from "@/components/shared/page-header";
import { PeriodPicker, usePeriod } from "@/components/shared/period";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { EmptyState, ErrorState, ListSkeleton, Spinner } from "@/components/shared/states";
import { IconTile, type Tone } from "@/components/shared/visual";
import { Stat, StatGrid } from "@/components/shared/stat";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTenantSession } from "@/hooks/use-session";
import { api, errorMessage, type Paginated } from "@/lib/api";
import { dateOf, fmt, isoDate, money } from "@/lib/format";

type Summary = {
  period: { from: string; to: string };
  expected_revenue: string; received_revenue: string; pending_payments: string; discounts: string; surcharges: string;
  commissions: string; expenses: string; net: string | null; completed_appointments: number;
  by_method: { method: string; label: string; amount: string }[];
  cash_flow: { date: string; in: string; out: string; balance: string }[];
  professional?: string;
};
type PaymentRow = {
  id: string; method_label: string; amount: string; status: "confirmed" | "refunded"; paid_at: string; appointment_code: string | null;
  customer_name: string | null; professional_name: string | null; received_by_name: string | null; refund_reason: string;
};
type Expense = { id: string; description: string; category: string; category_label: string; amount: string; date: string; is_paid: boolean };

const CATEGORIES = [
  ["rent", "Aluguel"], ["supplies", "Produtos e materiais"], ["utilities", "Contas (água, luz, internet)"], ["salary", "Salários e comissões"],
  ["marketing", "Marketing"], ["taxes", "Impostos"], ["other", "Outros"],
];

function SummaryStats({ s, full }: { s: Summary; full: boolean }) {
  return (
    <StatGrid>
      <Stat label="Receita prevista" value={money(s.expected_revenue)} icon={Wallet} />
      <Stat label="Receita recebida" value={money(s.received_revenue)} icon={ArrowDownCircle} tone="primary" />
      <Stat label="A receber" value={money(s.pending_payments)} icon={Clock} tone={Number(s.pending_payments) > 0 ? "warning" : "muted"} />
      <Stat label={full ? "Comissões" : "Minha comissão"} value={money(s.commissions)} icon={Percent} />
      {full && <Stat label="Despesas" value={money(s.expenses)} icon={ArrowUpCircle} tone="danger" />}
      {full && <Stat label="Resultado" value={money(s.net)} icon={Receipt} tone={Number(s.net) >= 0 ? "primary" : "danger"} hint="após despesas e comissões" />}
      <Stat label="Descontos" value={money(s.discounts)} icon={Tag} tone="muted" />
      <Stat label="Finalizados" value={s.completed_appointments} icon={CheckCircle2} />
    </StatGrid>
  );
}

export default function FinancePage() {
  const { can, tz, readOnly } = useTenantSession();
  const qc = useQueryClient();
  const full = can("finance.view");
  const { period, setPeriod, presets } = usePeriod(tz);
  const query = { date_from: period.from, date_to: period.to };
  const summary = useQuery({
    queryKey: ["finance", "summary", full, period],
    queryFn: () => api<Summary>(full ? "/finance/summary/" : "/finance/my-earnings/", { query }),
  });
  const payments = useQuery({
    queryKey: ["finance", "payments", period], enabled: full,
    queryFn: () => api<Paginated<PaymentRow>>("/finance/payments/", { query: { ...query, page_size: 100, ordering: "-paid_at" } }),
  });
  const expenses = useQuery({
    queryKey: ["finance", "expenses", period], enabled: full,
    queryFn: () => api<Paginated<Expense>>("/finance/expenses/", { query: { ...query, page_size: 100 } }),
  });
  const [refund, setRefund] = useState<PaymentRow | null>(null);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [exp, setExp] = useState({ description: "", category: "supplies", amount: "", date: isoDate(new Date(), tz), is_paid: true });
  const [busy, setBusy] = useState(false);
  const invalidate = () => qc.invalidateQueries({ queryKey: ["finance"] });

  return (
    <div className="grid gap-4">
      <PageHeader title={full ? "Financeiro" : "Meus ganhos"} description={summary.data?.professional} />
      <PeriodPicker period={period} onChange={setPeriod} presets={presets} />
      {summary.error ? <ErrorState error={summary.error} onRetry={() => summary.refetch()} /> : !summary.data ? <ListSkeleton rows={2} /> : <SummaryStats s={summary.data} full={full} />}

      {summary.data && (
        <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
          <Section title="Por forma de pagamento">
            <ul className="grid gap-3 text-[13.5px]">
              {(() => {
                const total = summary.data.by_method.reduce((a, m) => a + Number(m.amount), 0) || 1;
                return summary.data.by_method.map((m) => {
                  const look = METHOD_LOOK[m.method] ?? METHOD_LOOK.other;
                  const pct = (Number(m.amount) / total) * 100;
                  return (
                    <li key={m.method} className="flex items-center gap-3">
                      <IconTile icon={look.icon} tone={look.tone} className="size-9" iconClassName="size-[18px]" />
                      <div className="min-w-0 flex-1">
                        <div className="flex justify-between gap-2"><span className="font-medium">{m.label}</span><span className="font-semibold tabular">{money(m.amount)}</span></div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-primary/70" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </li>
                  );
                });
              })()}
            </ul>
          </Section>
          <Section title="Fluxo de caixa" description="Entradas e saídas por dia">
            {!summary.data.cash_flow.length ? <p className="text-[13px] text-muted-foreground">Sem movimentações no período.</p> : (
              <div className="max-h-64 overflow-y-auto">
                <table className="w-full text-[12.5px]">
                  <thead className="sticky top-0 bg-card text-left text-[11px] text-muted-foreground">
                    <tr><th className="py-1 font-medium">Dia</th><th className="py-1 text-right font-medium">Entradas</th>{full && <th className="py-1 text-right font-medium">Saídas</th>}<th className="py-1 text-right font-medium">Saldo</th></tr>
                  </thead>
                  <tbody className="divide-y">
                    {summary.data.cash_flow.map((d) => (
                      <tr key={d.date}>
                        <td className="py-1.5">{dateOf(`${d.date}T12:00:00`)}</td>
                        <td className="py-1.5 text-right tabular text-primary">{money(d.in)}</td>
                        {full && <td className="py-1.5 text-right tabular text-red-600">{Number(d.out) ? `−${money(d.out)}` : "—"}</td>}
                        <td className="py-1.5 text-right font-medium tabular">{money(d.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        </div>
      )}

      {full && (
        <Tabs defaultValue="payments">
          <TabsList className="h-8">
            <TabsTrigger value="payments">Recebimentos</TabsTrigger>
            <TabsTrigger value="expenses">Despesas</TabsTrigger>
          </TabsList>
          <TabsContent value="payments">
            {payments.isLoading ? <ListSkeleton /> : !payments.data?.results.length ? <EmptyState icon={Receipt} title="Nenhum recebimento no período" /> : (
              <ul className="divide-y overflow-hidden surface">
                {payments.data.results.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p.customer_name ?? "Avulso"} <span className="font-normal text-muted-foreground">· {p.method_label}</span></p>
                      <p className="truncate text-[11.5px] text-muted-foreground">
                        {fmt(p.paid_at, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }, tz)} · {p.professional_name}
                        {p.appointment_code && ` · #${p.appointment_code}`}{p.status === "refunded" && ` · estornado: ${p.refund_reason}`}
                      </p>
                    </div>
                    <span className={p.status === "refunded" ? "tabular text-red-600 line-through" : "font-semibold tabular"}>{money(p.amount)}</span>
                    {p.status === "confirmed" && can("finance.manage") && !readOnly && (
                      <Button variant="ghost" size="icon-xs" aria-label="Estornar" onClick={() => setRefund(p)}><Undo2 /></Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
          <TabsContent value="expenses">
            {can("finance.manage") && !readOnly && <Button size="sm" className="mb-2" onClick={() => setExpenseOpen(true)}><Plus /> Nova despesa</Button>}
            {expenses.isLoading ? <ListSkeleton /> : !expenses.data?.results.length ? <EmptyState title="Nenhuma despesa no período" /> : (
              <ul className="divide-y overflow-hidden surface">
                {expenses.data.results.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{e.description}</p>
                      <p className="text-[11.5px] text-muted-foreground">{dateOf(`${e.date}T12:00:00`)} · {e.category_label}{!e.is_paid && " · a pagar"}</p>
                    </div>
                    <span className="font-semibold tabular text-red-600">−{money(e.amount)}</span>
                    {can("finance.manage") && !readOnly && (
                      <Button variant="ghost" size="icon-xs" aria-label="Excluir despesa" onClick={async () => {
                        try { await api(`/finance/expenses/${e.id}/`, { method: "DELETE" }); invalidate(); toast.success("Despesa excluída"); } catch (err) { toast.error(errorMessage(err)); }
                      }}><Trash2 /></Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
        </Tabs>
      )}

      <ConfirmDialog open={!!refund} onOpenChange={(o) => !o && setRefund(null)} title="Estornar pagamento?" description={refund ? `${money(refund.amount)} · ${refund.customer_name ?? ""}` : ""}
        destructive confirmLabel="Estornar" reason reasonRequired reasonPlaceholder="Motivo do estorno (obrigatório)"
        onConfirm={async (reason) => {
          try { await api(`/finance/payments/${refund!.id}/refund/`, { body: { reason } }); toast.success("Pagamento estornado"); invalidate(); qc.invalidateQueries({ queryKey: ["appointments"] }); }
          catch (err) { toast.error(errorMessage(err)); throw err; }
        }} />

      <ResponsiveDialog open={expenseOpen} onOpenChange={setExpenseOpen} title="Nova despesa">
        <div className="grid gap-3">
          <Field label="Descrição" htmlFor="e-desc"><Input id="e-desc" value={exp.description} onChange={(e) => setExp({ ...exp, description: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Valor (R$)" htmlFor="e-amount"><Input id="e-amount" inputMode="decimal" value={exp.amount} onChange={(e) => setExp({ ...exp, amount: e.target.value.replace(/[^\d,.]/g, "") })} /></Field>
            <Field label="Data" htmlFor="e-date"><Input id="e-date" type="date" value={exp.date} onChange={(e) => setExp({ ...exp, date: e.target.value })} /></Field>
          </div>
          <Field label="Categoria">
            <NativeSelect value={exp.category} onChange={(e) => setExp({ ...exp, category: e.target.value })}>
              {CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </NativeSelect>
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setExpenseOpen(false)}>Cancelar</Button>
            <Button disabled={busy || !exp.description || !exp.amount} onClick={async () => {
              setBusy(true);
              try {
                await api("/finance/expenses/", { body: { ...exp, amount: exp.amount.replace(",", ".") } });
                toast.success("Despesa registrada"); setExpenseOpen(false); setExp({ ...exp, description: "", amount: "" }); invalidate();
              } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
            }}>{busy && <Spinner />} Salvar</Button>
          </div>
        </div>
      </ResponsiveDialog>
    </div>
  );
}

const METHOD_LOOK: Record<string, { icon: LucideIcon; tone: Tone }> = {
  pix: { icon: QrCode, tone: "primary" },
  cash: { icon: Banknote, tone: "amber" },
  credit_card: { icon: CreditCard, tone: "violet" },
  debit_card: { icon: CreditCard, tone: "sky" },
  other: { icon: Wallet, tone: "zinc" },
};
