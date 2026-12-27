"use client";

import { useQueryClient } from "@tanstack/react-query";
import { KeyRound, Pencil, Plus, UserCog } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Field, NativeSelect } from "@/components/shared/field";
import { ImageInput } from "@/components/shared/image-input";
import { PageHeader } from "@/components/shared/page-header";
import { Chip, NameAvatar } from "@/components/shared/visual";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { EmptyState, ErrorState, ListSkeleton, Spinner } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useTenantSession } from "@/hooks/use-session";
import { api, ApiError, errorMessage } from "@/lib/api";
import { money, phoneMask } from "@/lib/format";
import { qk, useProfessionals, useServices } from "@/lib/queries";
import type { Professional } from "@/lib/types";
import { cn } from "@/lib/utils";

type Form = Omit<Professional, "id" | "public_name" | "photo" | "has_login" | "bio" | "sort_order">;

function ProfessionalDialog({ open, onOpenChange, pro }: { open: boolean; onOpenChange: (o: boolean) => void; pro: Professional | null }) {
  const qc = useQueryClient();
  const { feature } = useTenantSession();
  const { data: services } = useServices();
  const [f, setF] = useState<Form | null>(null);
  const [photo, setPhoto] = useState<File | null | "remove">(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setErrors({}); setPhoto(null);
    setF({
      name: pro?.name ?? "", display_name: pro?.display_name ?? "", phone: phoneMask(pro?.phone ?? ""), email: pro?.email ?? "",
      specialties: pro?.specialties ?? "", commission_type: pro?.commission_type ?? "none", commission_value: pro?.commission_value ?? "0",
      is_active: pro?.is_active ?? true, accepts_online_booking: pro?.accepts_online_booking ?? true,
      service_ids: pro?.service_ids ?? (services ?? []).filter((s) => s.is_active).map((s) => s.id),
    });
  }, [open, pro, services]);
  if (!f) return null;
  const set = (p: Partial<Form>) => setF({ ...f, ...p });
  const commissions = feature("commissions");

  const save = async () => {
    setBusy(true); setErrors({});
    try {
      const body = { ...f, commission_value: String(f.commission_value).replace(",", ".") };
      if (!commissions) { delete (body as Partial<Form>).commission_type; delete (body as Partial<Form>).commission_value; }
      const saved = pro
        ? await api<Professional>(`/professionals/${pro.id}/`, { method: "PATCH", body })
        : await api<Professional>("/professionals/", { body });
      if (photo) {
        const fd = new FormData();
        fd.append("photo", photo === "remove" ? "" : photo);
        await api(`/professionals/${saved.id}/`, { method: "PATCH", body: fd });
      }
      toast.success(pro ? "Profissional atualizado" : "Profissional cadastrado");
      await qc.invalidateQueries({ queryKey: qk.professionals });
      await qc.invalidateQueries({ queryKey: qk.services });
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === "validation_error") setErrors(err.fieldErrors);
      else toast.error(errorMessage(err));
    } finally { setBusy(false); }
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={pro ? "Editar profissional" : "Novo profissional"} wide>
      <div className="grid gap-3">
        <ImageInput value={pro?.photo ?? null} onChange={setPhoto} label="Foto" round />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome completo" htmlFor="p-name" error={errors.name}><Input id="p-name" value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
          <Field label="Nome de exibição" htmlFor="p-dn" optional hint="Como aparece para os clientes"><Input id="p-dn" value={f.display_name} onChange={(e) => set({ display_name: e.target.value })} maxLength={60} /></Field>
          <Field label="Telefone" htmlFor="p-phone" optional><Input id="p-phone" inputMode="tel" value={f.phone} onChange={(e) => set({ phone: phoneMask(e.target.value) })} /></Field>
          <Field label="E-mail" htmlFor="p-email" optional error={errors.email}><Input id="p-email" type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} /></Field>
        </div>
        <Field label="Especialidades" htmlFor="p-spec" optional><Input id="p-spec" value={f.specialties} onChange={(e) => set({ specialties: e.target.value })} maxLength={200} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Comissão" hint={commissions ? undefined : "Disponível a partir do plano Profissional"}>
            <NativeSelect value={f.commission_type} disabled={!commissions} onChange={(e) => set({ commission_type: e.target.value as Form["commission_type"] })}>
              <option value="none">Sem comissão</option><option value="percent">Percentual (%)</option><option value="fixed">Valor fixo (R$)</option>
            </NativeSelect>
          </Field>
          {f.commission_type !== "none" && (
            <Field label={f.commission_type === "percent" ? "Percentual" : "Valor por atendimento"} htmlFor="p-cv" error={errors.commission_value}>
              <Input id="p-cv" inputMode="decimal" value={f.commission_value} onChange={(e) => set({ commission_value: e.target.value.replace(/[^\d,.]/g, "") })} />
            </Field>
          )}
        </div>
        <Field label="Serviços realizados">
          <div className="grid gap-1 sm:grid-cols-2">
            {(services ?? []).filter((s) => s.is_active).map((s) => (
              <label key={s.id} className="flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[13px]">
                <Checkbox checked={f.service_ids.includes(s.id)} onCheckedChange={(v) => set({ service_ids: v ? [...f.service_ids, s.id] : f.service_ids.filter((x) => x !== s.id) })} />
                {s.name}
              </label>
            ))}
          </div>
        </Field>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-[13px]">Ativo <Switch checked={f.is_active} onCheckedChange={(v) => set({ is_active: v })} /></label>
          <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-[13px]">Aceita agendamento online <Switch checked={f.accepts_online_booking} onCheckedChange={(v) => set({ accepts_online_booking: v })} /></label>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button disabled={busy || f.name.trim().length < 2} onClick={save}>{busy && <Spinner />} Salvar</Button>
        </div>
      </div>
    </ResponsiveDialog>
  );
}

export default function ProfessionalsPage() {
  const { can, readOnly, active } = useTenantSession();
  const { data, isLoading, error, refetch } = useProfessionals();
  const { data: services } = useServices();
  const [editing, setEditing] = useState<Professional | null>(null);
  const [open, setOpen] = useState(false);
  const manage = can("professionals.manage") && !readOnly;
  const limit = active.subscription?.max_professionals ?? 0;
  const activeCount = (data ?? []).filter((p) => p.is_active).length;

  return (
    <div>
      <PageHeader title="Profissionais" description={limit ? `${activeCount} de ${limit} profissional(is) ativo(s) no seu plano` : undefined}
        actions={manage && <Button onClick={() => { setEditing(null); setOpen(true); }}><Plus /> Novo profissional</Button>} />
      {error ? <ErrorState error={error} onRetry={() => refetch()} /> : isLoading ? <ListSkeleton /> : !data?.length ? (
        <EmptyState icon={UserCog} title="Nenhum profissional" description="Cadastre quem atende no seu negócio." />
      ) : (
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {data.map((p) => {
            const names = p.service_ids.map((id) => services?.find((s) => s.id === id)?.name).filter(Boolean) as string[];
            const body = (
              <>
                <NameAvatar name={p.name} src={p.photo} className="size-14 text-[17px]" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-[15px] font-semibold">
                    <span className="truncate">{p.name}</span>
                    {p.has_login && <KeyRound className="size-3.5 shrink-0 text-muted-foreground" aria-label="Possui acesso ao painel" />}
                  </p>
                  {p.specialties && <p className="truncate text-[12.5px] text-muted-foreground">{p.specialties}</p>}
                  <p className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {!p.is_active && <Chip tone="zinc">inativo</Chip>}
                    {p.commission_type !== "none" && <Chip tone="primary">comissão {p.commission_type === "percent" ? `${Number(p.commission_value)}%` : money(p.commission_value)}</Chip>}
                    <Chip>{names.length} {names.length === 1 ? "serviço" : "serviços"}</Chip>
                  </p>
                  {names.length > 0 && <p className="mt-1 truncate text-[11.5px] text-muted-foreground">{names.join(" · ")}</p>}
                </div>
              </>
            );
            return (
              <li key={p.id} className={cn(!p.is_active && "opacity-60")}>
                {manage ? (
                  <button type="button" aria-label={`Editar ${p.name}`} onClick={() => { setEditing(p); setOpen(true); }}
                    className="surface flex h-full w-full items-center gap-3.5 p-3 text-left transition-transform active:scale-[0.99]">
                    {body}
                    <Pencil aria-hidden className="size-4 shrink-0 text-muted-foreground/70" />
                  </button>
                ) : <div className="surface flex h-full items-center gap-3.5 p-3">{body}</div>}
              </li>
            );
          })}
        </ul>
      )}
      <ProfessionalDialog open={open} onOpenChange={setOpen} pro={editing} />
    </div>
  );
}
