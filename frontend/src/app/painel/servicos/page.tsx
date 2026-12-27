"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Clock, Pencil, Plus, Scissors, Search, Tags, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Field, NativeSelect } from "@/components/shared/field";
import { CATEGORY_ICONS, CategoryIcon } from "@/components/shared/category-icon";
import { ImageInput } from "@/components/shared/image-input";
import { PageHeader } from "@/components/shared/page-header";
import { Chip } from "@/components/shared/visual";
import { serviceIcon } from "@/components/public/service-icon";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { EmptyState, ErrorState, ListSkeleton, Spinner } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useTenantSession } from "@/hooks/use-session";
import { api, ApiError, errorMessage } from "@/lib/api";
import { minutes, money } from "@/lib/format";
import { qk, useCategories, useProfessionals, useServices } from "@/lib/queries";
import type { Category, Service } from "@/lib/types";
import { cn } from "@/lib/utils";

type Form = {
  name: string; description: string; price: string; duration_minutes: number; buffer_before_minutes: number; buffer_after_minutes: number;
  category_id: string; new_category: string; professional_ids: string[]; is_active: boolean; online_booking: boolean; sort_order: number;
};

function ServiceDialog({ open, onOpenChange, service }: { open: boolean; onOpenChange: (o: boolean) => void; service: Service | null }) {
  const qc = useQueryClient();
  const { data: categories } = useCategories();
  const { data: professionals } = useProfessionals();
  const [f, setF] = useState<Form | null>(null);
  const [image, setImage] = useState<File | null | "remove">(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setImage(null);
    setF({
      name: service?.name ?? "", description: service?.description ?? "", price: service?.price.replace(".", ",") ?? "",
      duration_minutes: service?.duration_minutes ?? 30, buffer_before_minutes: service?.buffer_before_minutes ?? 0,
      buffer_after_minutes: service?.buffer_after_minutes ?? 0, category_id: service?.category_id ?? "", new_category: "",
      professional_ids: service?.professional_ids ?? (professionals ?? []).filter((p) => p.is_active).map((p) => p.id),
      is_active: service?.is_active ?? true, online_booking: service?.online_booking ?? true, sort_order: service?.sort_order ?? 0,
    });
  }, [open, service, professionals]);
  if (!f) return null;
  const set = (patch: Partial<Form>) => setF({ ...f, ...patch });

  const save = async () => {
    setBusy(true);
    setErrors({});
    try {
      let categoryId: string | null = f.category_id || null;
      if (f.category_id === "__new" && f.new_category.trim()) {
        const cat = await api<Category>("/service-categories/", { body: { name: f.new_category.trim() } });
        categoryId = cat.id;
        qc.invalidateQueries({ queryKey: qk.categories });
      } else if (f.category_id === "__new") categoryId = null;
      const body = {
        name: f.name, description: f.description, price: f.price.replace(",", "."), duration_minutes: f.duration_minutes,
        buffer_before_minutes: f.buffer_before_minutes, buffer_after_minutes: f.buffer_after_minutes, category_id: categoryId,
        professional_ids: f.professional_ids, is_active: f.is_active, online_booking: f.online_booking, sort_order: f.sort_order,
      };
      const saved = service
        ? await api<Service>(`/services/${service.id}/`, { method: "PATCH", body })
        : await api<Service>("/services/", { body });
      if (image) {
        const fd = new FormData();
        fd.append("image", image === "remove" ? "" : image);
        await api(`/services/${saved.id}/`, { method: "PATCH", body: fd });
      }
      toast.success(service ? "Serviço atualizado" : "Serviço criado");
      await qc.invalidateQueries({ queryKey: qk.services });
      await qc.invalidateQueries({ queryKey: qk.professionals });
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === "validation_error") setErrors(err.fieldErrors);
      else toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={service ? "Editar serviço" : "Novo serviço"} wide>
      <div className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome" htmlFor="s-name" error={errors.name}><Input id="s-name" value={f.name} onChange={(e) => set({ name: e.target.value })} maxLength={120} /></Field>
          <Field label="Categoria" optional>
            <NativeSelect value={f.category_id} onChange={(e) => set({ category_id: e.target.value })}>
              <option value="">Sem categoria</option>
              {(categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value="__new">+ Nova categoria…</option>
            </NativeSelect>
          </Field>
        </div>
        {f.category_id === "__new" && <Field label="Nome da nova categoria" htmlFor="s-cat"><Input id="s-cat" value={f.new_category} onChange={(e) => set({ new_category: e.target.value })} /></Field>}
        <Field label="Descrição" htmlFor="s-desc" optional><Textarea id="s-desc" rows={2} value={f.description} onChange={(e) => set({ description: e.target.value })} maxLength={500} /></Field>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Field label="Preço (R$)" htmlFor="s-price" error={errors.price}><Input id="s-price" inputMode="decimal" value={f.price} onChange={(e) => set({ price: e.target.value.replace(/[^\d,.]/g, "") })} /></Field>
          <Field label="Duração (min)" htmlFor="s-dur" error={errors.duration_minutes}><Input id="s-dur" type="number" min={5} step={5} value={f.duration_minutes} onChange={(e) => set({ duration_minutes: Number(e.target.value) })} /></Field>
          <Field label="Intervalo antes" htmlFor="s-bb" hint="minutos"><Input id="s-bb" type="number" min={0} step={5} value={f.buffer_before_minutes} onChange={(e) => set({ buffer_before_minutes: Number(e.target.value) })} /></Field>
          <Field label="Intervalo depois" htmlFor="s-ba" hint="minutos"><Input id="s-ba" type="number" min={0} step={5} value={f.buffer_after_minutes} onChange={(e) => set({ buffer_after_minutes: Number(e.target.value) })} /></Field>
        </div>
        <Field label="Profissionais que realizam" error={errors.professional_ids}>
          <div className="grid gap-1 sm:grid-cols-2">
            {(professionals ?? []).map((p) => (
              <label key={p.id} className="flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[13px]">
                <Checkbox checked={f.professional_ids.includes(p.id)} onCheckedChange={(v) => set({ professional_ids: v ? [...f.professional_ids, p.id] : f.professional_ids.filter((x) => x !== p.id) })} />
                {p.public_name} {!p.is_active && <span className="text-[11px] text-muted-foreground">(inativo)</span>}
              </label>
            ))}
            {!professionals?.length && <p className="text-[12px] text-muted-foreground">Cadastre profissionais para vincular.</p>}
          </div>
        </Field>
        <ImageInput value={service?.image ?? null} onChange={setImage} label="Imagem do serviço" />
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-[13px]">Ativo <Switch checked={f.is_active} onCheckedChange={(v) => set({ is_active: v })} /></label>
          <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-[13px]">Disponível online <Switch checked={f.online_booking} onCheckedChange={(v) => set({ online_booking: v })} /></label>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button disabled={busy || !f.name.trim() || !f.price} onClick={save}>{busy && <Spinner />} Salvar</Button>
        </div>
      </div>
    </ResponsiveDialog>
  );
}

function CategoryRow({ cat, onSaved }: { cat?: Category; onSaved: () => void }) {
  const [name, setName] = useState(cat?.name ?? "");
  const [icon, setIcon] = useState(cat?.icon ?? "");
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const dirty = !cat || name !== cat.name || icon !== cat.icon;
  const save = async () => {
    setBusy(true);
    try {
      if (cat) await api(`/service-categories/${cat.id}/`, { method: "PATCH", body: { name: name.trim(), icon } });
      else await api("/service-categories/", { body: { name: name.trim(), icon } });
      toast.success(cat ? "Categoria atualizada" : "Categoria criada");
      if (!cat) { setName(""); setIcon(""); }
      onSaved();
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  const remove = async () => {
    try {
      await api(`/service-categories/${cat!.id}/`, { method: "DELETE" });
      toast.success("Categoria removida");
      onSaved();
    } catch (err) { toast.error(errorMessage(err)); }
  };
  return (
    <li className="py-2.5">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setPicking((p) => !p)} aria-label="Escolher ícone" aria-expanded={picking}
          className="grid size-9 shrink-0 place-items-center rounded-xl border border-input bg-card text-primary">
          {icon ? <CategoryIcon name={icon} className="size-[18px]" /> : <Plus className="size-4 text-muted-foreground" />}
        </button>
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={cat ? "" : "Nova categoria"} aria-label="Nome da categoria" />
        {dirty && <Button size="sm" disabled={busy || !name.trim()} onClick={save}>{busy && <Spinner />}{cat ? "Salvar" : "Adicionar"}</Button>}
        {cat && !dirty && <Button size="icon-sm" variant="ghost" aria-label={`Remover ${cat.name}`} onClick={remove}><Trash2 /></Button>}
      </div>
      {picking && (
        <div className="mt-2 flex flex-wrap gap-1">
          {Object.entries(CATEGORY_ICONS).map(([key, { icon: Icon, label }]) => (
            <button key={key} type="button" onClick={() => { setIcon(key); setPicking(false); }} aria-label={label} title={label}
              className={cn("grid size-9 place-items-center rounded-lg text-foreground/75 hover:bg-muted", icon === key && "bg-primary-soft text-primary")}>
              <Icon className="size-[18px]" />
            </button>
          ))}
          {icon && <button type="button" onClick={() => { setIcon(""); setPicking(false); }} className="h-9 rounded-lg px-2 text-[12px] text-muted-foreground hover:bg-muted">Sem ícone</button>}
        </div>
      )}
    </li>
  );
}

function CategoriesDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const { data: categories } = useCategories();
  const refresh = () => { qc.invalidateQueries({ queryKey: qk.categories }); qc.invalidateQueries({ queryKey: qk.services }); };
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title="Categorias" description="Organizam os serviços em filtros na sua página (ex.: Cabelo, Tratamentos).">
      <ul className="divide-y divide-foreground/5">
        {(categories ?? []).map((c) => <CategoryRow key={`${c.id}-${c.name}-${c.icon}`} cat={c} onSaved={refresh} />)}
        <CategoryRow onSaved={refresh} />
      </ul>
    </ResponsiveDialog>
  );
}

export default function ServicesPage() {
  const { can, readOnly } = useTenantSession();
  const { data, isLoading, error, refetch } = useServices();
  const { data: professionals } = useProfessionals();
  const [q, setQ] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [open, setOpen] = useState(false);
  const [catsOpen, setCatsOpen] = useState(false);
  const { data: categories } = useCategories();
  const iconOf = (name: string) => categories?.find((c) => c.name === name)?.icon;
  const manage = can("services.manage") && !readOnly;

  const groups = useMemo(() => {
    const list = (data ?? []).filter((s) => (showInactive || s.is_active) && s.name.toLowerCase().includes(q.toLowerCase()));
    const map = new Map<string, Service[]>();
    for (const s of list) map.set(s.category_name ?? "Outros", [...(map.get(s.category_name ?? "Outros") ?? []), s]);
    return [...map.entries()];
  }, [data, q, showInactive]);
  const profName = (id: string) => professionals?.find((p) => p.id === id)?.public_name;

  return (
    <div>
      <PageHeader title="Serviços" description="Catálogo exibido na sua página de agendamento."
        actions={manage && (
          <>
            <Button variant="outline" onClick={() => setCatsOpen(true)}><Tags /> Categorias</Button>
            <Button onClick={() => { setEditing(null); setOpen(true); }}><Plus /> Novo serviço</Button>
          </>
        )} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Buscar serviço" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar serviço" />
        </div>
        <label className="flex items-center gap-2 text-[13px] text-muted-foreground"><Switch checked={showInactive} onCheckedChange={setShowInactive} /> Mostrar inativos</label>
      </div>
      {error ? <ErrorState error={error} onRetry={() => refetch()} /> : isLoading ? <ListSkeleton /> : !groups.length ? (
        <EmptyState icon={Scissors} title="Nenhum serviço" description="Cadastre os serviços que você oferece."
          action={manage && <Button size="sm" onClick={() => { setEditing(null); setOpen(true); }}><Plus /> Novo serviço</Button>} />
      ) : (
        <div className="grid gap-4">
          {groups.map(([cat, items]) => (
            <section key={cat}>
              <h2 className="mb-2 flex items-center gap-1.5 px-1 font-heading text-[15px] font-bold"><CategoryIcon name={iconOf(cat)} className="size-4 text-primary" />{cat}</h2>
              <ul className="grid gap-2.5">
                {items.map((s) => {
                  const Icon = serviceIcon(s.name, s.category_name);
                  const pros = s.professional_ids.map(profName).filter(Boolean);
                  const body = (
                    <>
                      {s.image ? <img src={s.image} alt="" className="size-14 shrink-0 rounded-2xl object-cover" /> : (
                        <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary"><Icon className="size-6" strokeWidth={1.75} /></span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-semibold">{s.name}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-1.5">
                          <Chip tone="primary">{money(s.price)}</Chip>
                          <Chip icon={Clock}>{minutes(s.duration_minutes)}{s.buffer_after_minutes > 0 && ` +${s.buffer_after_minutes}`}</Chip>
                          {!s.is_active && <Chip tone="zinc">inativo</Chip>}
                          {s.is_active && !s.online_booking && <Chip tone="amber">só no painel</Chip>}
                        </p>
                        <p className="mt-1 truncate text-[12px] text-muted-foreground">{pros.join(", ") || "Sem profissional"}</p>
                      </div>
                    </>
                  );
                  return (
                    <li key={s.id} className={cn(!s.is_active && "opacity-60")}>
                      {manage ? (
                        <button type="button" aria-label={`Editar ${s.name}`} onClick={() => { setEditing(s); setOpen(true); }}
                          className="surface flex w-full items-center gap-3.5 p-3 text-left transition-transform active:scale-[0.99]">
                          {body}
                          <Pencil aria-hidden className="size-4 shrink-0 text-muted-foreground/70" />
                        </button>
                      ) : <div className="surface flex items-center gap-3.5 p-3">{body}</div>}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
      <ServiceDialog open={open} onOpenChange={setOpen} service={editing} />
      <CategoriesDialog open={catsOpen} onOpenChange={setCatsOpen} />
    </div>
  );
}
