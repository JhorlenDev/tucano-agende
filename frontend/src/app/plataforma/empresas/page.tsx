"use client";

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Eye, PauseCircle, PlayCircle, Plus, RefreshCw, Search } from "lucide-react";
import { Fragment, useState } from "react";
import { toast } from "sonner";

import { InvoiceRow } from "@/components/platform/invoice-row";
import { SubBadge } from "@/components/platform/shell";
import { ConfirmDialog } from "@/components/shared/confirm";
import { Field, NativeSelect } from "@/components/shared/field";
import { PageHeader, Section } from "@/components/shared/page-header";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { EmptyState, ErrorState, ListSkeleton, Spinner } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { api, errorMessage, type Paginated } from "@/lib/api";
import { dateOf, isoDate, money } from "@/lib/format";
import type { Invoice, Plan, Subscription } from "@/lib/types";

type PlatformTenant = {
  id: string; name: string; slug: string; segment_label: string; operation_mode: string; phone: string; whatsapp: string; email: string;
  address_city: string; address_state: string; is_active: boolean; public_page_enabled: boolean; created_at: string;
  subscription: Subscription | null; owner_email: string | null; professionals: number;
};

export default function TenantsPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["platform", "tenants", search, status, page],
    queryFn: () => api<Paginated<PlatformTenant>>("/platform/tenants/", { query: { search, subscription_status: status, page } }),
    placeholderData: keepPreviousData,
  });
  return (
    <div>
      <PageHeader title="Empresas" description={q.data ? `${q.data.count} empresa(s)` : undefined} />
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Nome, link, e-mail ou telefone" className="pl-8" aria-label="Buscar empresa" />
        </div>
        <NativeSelect value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="w-40" aria-label="Status da assinatura">
          <option value="">Todos os status</option>
          <option value="trialing">Em teste</option><option value="active">Ativa</option><option value="past_due">Em atraso</option>
          <option value="suspended">Suspensa</option><option value="cancelled">Cancelada</option>
        </NativeSelect>
      </div>
      {q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !q.data ? <ListSkeleton rows={6} /> : !q.data.results.length ? (
        <EmptyState title="Nenhuma empresa encontrada" />
      ) : (
        <>
          <ul className="divide-y rounded-xl border bg-card">
            {q.data.results.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => setSelected(t.id)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted/50">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-medium">{t.name} {!t.is_active && <span className="rounded bg-red-50 px-1 text-[10.5px] text-red-700">desativada</span>}</p>
                    <p className="truncate text-[12px] text-muted-foreground">/{t.slug} · {t.segment_label} · {t.owner_email ?? "sem proprietário"}</p>
                  </div>
                  <div className="hidden text-right text-[12px] sm:block">
                    <p>{t.subscription?.plan.name ?? "—"}</p>
                    <p className="text-muted-foreground">{t.professionals} prof.</p>
                  </div>
                  <SubBadge status={t.subscription?.effective_status} />
                </button>
              </li>
            ))}
          </ul>
          {(q.data.next || q.data.previous) && (
            <div className="mt-3 flex justify-end gap-2">
              <Button variant="outline" size="sm" disabled={!q.data.previous} onClick={() => setPage(page - 1)}>Anterior</Button>
              <Button variant="outline" size="sm" disabled={!q.data.next} onClick={() => setPage(page + 1)}>Próxima</Button>
            </div>
          )}
        </>
      )}
      {selected && <TenantDetail id={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function TenantDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["platform", "tenant", id], queryFn: () => api<PlatformTenant>(`/platform/tenants/${id}/`) });
  const plans = useQuery({ queryKey: ["platform", "plans"], queryFn: () => api<Plan[]>("/platform/plans/") });
  const invoices = useQuery({
    queryKey: ["platform", "invoices", q.data?.subscription?.id],
    queryFn: () => api<Paginated<Invoice>>("/platform/invoices/", { query: { subscription: q.data!.subscription!.id } }),
    enabled: !!q.data?.subscription,
  });
  const [action, setAction] = useState<null | "suspend" | "reactivate" | "cancel">(null);
  const [edit, setEdit] = useState<{ plan_id: string; grace_days: number; price_override: string; notes: string } | null>(null);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["platform"] });
  };
  const t = q.data;
  const sub = t?.subscription;

  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t?.name ?? "Empresa"} description={t ? `/${t.slug}` : undefined} wide>
      {!t ? <ListSkeleton rows={4} /> : (
        <div className="grid gap-4">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12.5px]">
            <dt className="text-muted-foreground">Proprietário</dt><dd className="truncate">{t.owner_email ?? "—"}</dd>
            <dt className="text-muted-foreground">Contato</dt><dd>{t.whatsapp || t.phone || "—"}</dd>
            <dt className="text-muted-foreground">Cidade</dt><dd>{[t.address_city, t.address_state].filter(Boolean).join("/") || "—"}</dd>
            <dt className="text-muted-foreground">Profissionais ativos</dt><dd>{t.professionals}</dd>
            <dt className="text-muted-foreground">Cadastro</dt><dd>{dateOf(t.created_at)}</dd>
          </dl>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-[13px]">Empresa ativa
              <Switch checked={t.is_active} onCheckedChange={async (v) => {
                try { await api(`/platform/tenants/${t.id}/`, { method: "PATCH", body: { is_active: v } }); refresh(); toast.success(v ? "Empresa ativada" : "Empresa desativada"); }
                catch (err) { toast.error(errorMessage(err)); }
              }} />
            </label>
            <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-[13px]">Página pública
              <Switch checked={t.public_page_enabled} onCheckedChange={async (v) => {
                try { await api(`/platform/tenants/${t.id}/`, { method: "PATCH", body: { public_page_enabled: v } }); refresh(); }
                catch (err) { toast.error(errorMessage(err)); }
              }} />
            </label>
          </div>

          {sub && (
            <Section title="Assinatura" actions={<SubBadge status={sub.effective_status} />}>
              <div className="grid gap-1 text-[12.5px]">
                <p><strong>{sub.plan.name}</strong> · {money(sub.monthly_price)}/mês{sub.price_override && " (preço especial)"}</p>
                {sub.trial_ends_at && sub.effective_status === "trialing" && <p className="text-muted-foreground">Teste até {dateOf(sub.trial_ends_at)}</p>}
                {sub.current_period_end && <p className="text-muted-foreground">Período até {dateOf(sub.current_period_end)} · tolerância {sub.grace_days} dias</p>}
                {sub.notes && <p className="text-muted-foreground">Obs.: {sub.notes}</p>}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setEdit({ plan_id: sub.plan.id, grace_days: sub.grace_days, price_override: sub.price_override ?? "", notes: sub.notes })}>Alterar plano/condições</Button>
                {sub.effective_status !== "suspended" && sub.effective_status !== "cancelled" && <Button size="sm" variant="outline" onClick={() => setAction("suspend")}><PauseCircle /> Suspender</Button>}
                <Button size="sm" variant="outline" onClick={() => setAction("reactivate")}><PlayCircle /> Reativar (+1 mês)</Button>
                {sub.effective_status !== "cancelled" && <Button size="sm" variant="outline" className="text-destructive" onClick={() => setAction("cancel")}><Ban /> Cancelar</Button>}
                <Button size="sm" variant="ghost" aria-label="Recalcular status" onClick={async () => {
                  try { await api(`/platform/subscriptions/${sub.id}/refresh/`, { method: "POST" }); refresh(); } catch (err) { toast.error(errorMessage(err)); }
                }}><RefreshCw /></Button>
              </div>
            </Section>
          )}

          {sub && (
            <Section title="Mensalidades" actions={<Button size="sm" variant="outline" onClick={() => setInvoiceOpen(true)}><Plus /> Lançar</Button>}>
              {!invoices.data?.results.length ? <p className="text-[12.5px] text-muted-foreground">Nenhuma mensalidade lançada.</p> : (
                <ul className="divide-y text-[12.5px]">
                  {invoices.data.results.map((i) => <InvoiceRow key={i.id} invoice={i} onChange={refresh} />)}
                </ul>
              )}
            </Section>
          )}

          <Button variant="ghost" size="sm" className="justify-self-start text-muted-foreground" onClick={() => setSupportOpen(true)}>
            <Eye /> Acesso de suporte a dados operacionais
          </Button>

          <ConfirmDialog open={!!action} onOpenChange={(o) => !o && setAction(null)} reason reasonRequired={action !== "reactivate"}
            title={{ suspend: "Suspender assinatura?", reactivate: "Reativar assinatura?", cancel: "Cancelar assinatura?" }[action ?? "suspend"]}
            description={{
              suspend: "O painel fica somente leitura e a página pública deixa de aceitar agendamentos. Nenhum dado é excluído.",
              reactivate: "Renova a assinatura por mais um mês a partir de hoje (ou do fim do período atual).",
              cancel: "A empresa perde o acesso de escrita. Os dados são mantidos.",
            }[action ?? "suspend"]}
            destructive={action !== "reactivate"} confirmLabel="Confirmar" reasonPlaceholder="Motivo (registrado na auditoria)"
            onConfirm={async (reason) => {
              await api(`/platform/subscriptions/${sub!.id}/${action}/`, { body: { reason } });
              toast.success("Assinatura atualizada"); refresh();
            }} />

          <ResponsiveDialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title="Plano e condições">
            {edit && (
              <div className="grid gap-3">
                <Field label="Plano"><NativeSelect value={edit.plan_id} onChange={(e) => setEdit({ ...edit, plan_id: e.target.value })}>
                  {plans.data?.map((p) => <option key={p.id} value={p.id}>{p.name} — {money(p.price_monthly)}</option>)}
                </NativeSelect></Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Tolerância (dias)" htmlFor="s-grace"><Input id="s-grace" type="number" min={0} max={60} value={edit.grace_days} onChange={(e) => setEdit({ ...edit, grace_days: Number(e.target.value) })} /></Field>
                  <Field label="Preço especial" htmlFor="s-price" optional><Input id="s-price" inputMode="decimal" value={edit.price_override} placeholder="—" onChange={(e) => setEdit({ ...edit, price_override: e.target.value.replace(",", ".") })} /></Field>
                </div>
                <Field label="Observações internas" htmlFor="s-notes" optional><Textarea id="s-notes" rows={2} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></Field>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button>
                  <Button disabled={busy} onClick={async () => {
                    setBusy(true);
                    try {
                      await api(`/platform/subscriptions/${sub!.id}/`, { method: "PATCH", body: { ...edit, price_override: edit.price_override || null } });
                      toast.success("Assinatura atualizada"); setEdit(null); refresh();
                    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
                  }}>{busy && <Spinner />} Salvar</Button>
                </div>
              </div>
            )}
          </ResponsiveDialog>

          {sub && <NewInvoiceDialog open={invoiceOpen} onOpenChange={setInvoiceOpen} sub={sub} onDone={refresh} />}
          <SupportAccessDialog open={supportOpen} onOpenChange={setSupportOpen} tenantId={t.id} />
        </div>
      )}
    </ResponsiveDialog>
  );
}

function NewInvoiceDialog({ open, onOpenChange, sub, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; sub: Subscription; onDone: () => void }) {
  const month = isoDate(new Date()).slice(0, 7);
  const [f, setF] = useState({ reference_month: month, amount: sub.monthly_price, due_date: `${month}-10` });
  const [busy, setBusy] = useState(false);
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title="Lançar mensalidade">
      <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Mês de referência" htmlFor="i-month"><Input id="i-month" type="month" value={f.reference_month} onChange={(e) => setF({ ...f, reference_month: e.target.value })} /></Field>
          <Field label="Valor" htmlFor="i-amount"><Input id="i-amount" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(",", ".") })} /></Field>
        </div>
        <Field label="Vencimento" htmlFor="i-due"><Input id="i-due" type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              await api("/platform/invoices/", { body: { subscription: sub.id, reference_month: `${f.reference_month}-01`, amount: f.amount, due_date: f.due_date } });
              toast.success("Mensalidade lançada"); onOpenChange(false); onDone();
            } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
          }}>{busy && <Spinner />} Lançar</Button>
        </div>
      </div>
    </ResponsiveDialog>
  );
}

type Operational = { appointments_total: number; appointments_last_30d: number; by_status: { status: string; n: number }[]; customers_total: number };

function SupportAccessDialog({ open, onOpenChange, tenantId }: { open: boolean; onOpenChange: (o: boolean) => void; tenantId: string }) {
  const [justification, setJustification] = useState("");
  const [data, setData] = useState<Operational | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <ResponsiveDialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) { setData(null); setJustification(""); } }}
      title="Acesso de suporte" description="Mostra apenas números agregados. O acesso e a justificativa ficam registrados na auditoria.">
      {data ? (
        <dl className="grid grid-cols-2 gap-y-1.5 text-[13px]">
          <dt className="text-muted-foreground">Agendamentos (total)</dt><dd className="tabular">{data.appointments_total}</dd>
          <dt className="text-muted-foreground">Últimos 30 dias</dt><dd className="tabular">{data.appointments_last_30d}</dd>
          <dt className="text-muted-foreground">Clientes</dt><dd className="tabular">{data.customers_total}</dd>
          {data.by_status.map((s) => <Fragment key={s.status}><dt className="text-muted-foreground">· {s.status}</dt><dd className="tabular">{s.n}</dd></Fragment>)}
        </dl>
      ) : (
        <div className="grid gap-3">
          <Field label="Justificativa" htmlFor="sup-j" hint="Mínimo de 10 caracteres. Ex.: chamado #123 — cliente relata agenda vazia.">
            <Textarea id="sup-j" rows={3} maxLength={300} value={justification} onChange={(e) => setJustification(e.target.value)} />
          </Field>
          <Button disabled={busy || justification.trim().length < 10} onClick={async () => {
            setBusy(true);
            try { setData(await api<Operational>(`/platform/tenants/${tenantId}/operational/`, { query: { justification } })); }
            catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
          }}>{busy && <Spinner />} Acessar</Button>
        </div>
      )}
    </ResponsiveDialog>
  );
}
