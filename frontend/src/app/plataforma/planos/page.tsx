"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Field } from "@/components/shared/field";
import { PageHeader } from "@/components/shared/page-header";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { ErrorState, ListSkeleton, Spinner } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError, errorMessage } from "@/lib/api";
import { money } from "@/lib/format";
import type { Plan } from "@/lib/types";

const FEATURES: [string, string][] = [
  ["reports", "Relatórios"], ["commissions", "Comissões"], ["notifications", "Notificações automáticas"],
  ["custom_branding", "Personalização ampliada (cores e capa)"], ["advanced_permissions", "Permissões avançadas"],
  ["receptionist", "Perfil de recepcionista"], ["exports", "Exportação CSV/PDF"],
];

type PlanForm = Omit<Plan, "id" | "feature_labels"> & { id?: string };
const EMPTY: PlanForm = { name: "", slug: "", description: "", price_monthly: "0.00", max_professionals: 1, max_users: 2, features: {}, trial_days: 14, is_active: true, is_default: false, sort_order: 0 };

export default function PlansPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["platform", "plans"], queryFn: () => api<Plan[]>("/platform/plans/") });
  const [form, setForm] = useState<PlanForm | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!form) return;
    setBusy(true); setErrors({});
    try {
      const { id, ...body } = form;
      await api(id ? `/platform/plans/${id}/` : "/platform/plans/", { method: id ? "PATCH" : "POST", body });
      toast.success("Plano salvo"); setForm(null); qc.invalidateQueries({ queryKey: ["platform", "plans"] });
    } catch (err) {
      if (err instanceof ApiError && err.code === "validation_error") setErrors(err.fieldErrors);
      else toast.error(errorMessage(err));
    } finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="Planos" description="Alterações de preço valem para as próximas mensalidades." actions={<Button size="sm" onClick={() => setForm({ ...EMPTY })}><Plus /> Novo plano</Button>} />
      {q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !q.data ? <ListSkeleton rows={3} /> : (
        <div className="grid gap-3 md:grid-cols-3">
          {q.data.map((p) => (
            <div key={p.id} className="rounded-xl border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{p.name} {p.is_default && <span className="rounded bg-primary-soft px-1 text-[10.5px] text-primary-soft-foreground">padrão</span>} {!p.is_active && <span className="rounded bg-muted px-1 text-[10.5px]">inativo</span>}</p>
                  <p className="text-lg font-semibold tabular">{money(p.price_monthly)}<span className="text-xs font-normal text-muted-foreground">/mês</span></p>
                </div>
                <Button variant="ghost" size="icon-sm" aria-label={`Editar ${p.name}`} onClick={() => { const { feature_labels: _f, ...rest } = p; setForm(rest); }}><Pencil /></Button>
              </div>
              <p className="mt-1 text-[12px] text-muted-foreground">{p.description}</p>
              <p className="mt-2 text-[12px]">Até {p.max_professionals || "∞"} profissionais · {p.max_users || "∞"} usuários · {p.trial_days} dias de teste</p>
              <ul className="mt-2 flex flex-wrap gap-1">{p.feature_labels.map((f) => <li key={f} className="rounded bg-muted px-1.5 py-0.5 text-[11px]">{f}</li>)}</ul>
            </div>
          ))}
        </div>
      )}
      <ResponsiveDialog open={!!form} onOpenChange={(o) => !o && setForm(null)} title={form?.id ? "Editar plano" : "Novo plano"} wide>
        {form && (
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Nome" htmlFor="p-name" error={errors.name}><Input id="p-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
              <Field label="Identificador" htmlFor="p-slug" error={errors.slug}><Input id="p-slug" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} /></Field>
            </div>
            <Field label="Descrição" htmlFor="p-desc"><Textarea id="p-desc" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Field label="Preço mensal" htmlFor="p-price" error={errors.price_monthly}><Input id="p-price" inputMode="decimal" value={form.price_monthly} onChange={(e) => setForm({ ...form, price_monthly: e.target.value.replace(",", ".") })} /></Field>
              <Field label="Profissionais" htmlFor="p-prof" hint="0 = ilimitado"><Input id="p-prof" type="number" min={0} value={form.max_professionals} onChange={(e) => setForm({ ...form, max_professionals: Number(e.target.value) })} /></Field>
              <Field label="Usuários" htmlFor="p-users" hint="0 = ilimitado"><Input id="p-users" type="number" min={0} value={form.max_users} onChange={(e) => setForm({ ...form, max_users: Number(e.target.value) })} /></Field>
              <Field label="Dias de teste" htmlFor="p-trial"><Input id="p-trial" type="number" min={0} value={form.trial_days} onChange={(e) => setForm({ ...form, trial_days: Number(e.target.value) })} /></Field>
            </div>
            <div>
              <p className="mb-1.5 text-[13px] font-medium">Recursos</p>
              <div className="grid gap-1 sm:grid-cols-2">
                {FEATURES.map(([k, l]) => (
                  <label key={k} className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[12.5px]">
                    <Checkbox checked={!!form.features[k]} onCheckedChange={(v) => setForm({ ...form, features: { ...form.features, [k]: !!v } })} /> {l}
                  </label>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-[13px]">Ativo <Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} /></label>
              <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-[13px]">Padrão no cadastro <Switch checked={form.is_default} onCheckedChange={(v) => setForm({ ...form, is_default: v })} /></label>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setForm(null)}>Cancelar</Button>
              <Button disabled={busy} onClick={save}>{busy && <Spinner />} Salvar</Button>
            </div>
          </div>
        )}
      </ResponsiveDialog>
    </div>
  );
}
