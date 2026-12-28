"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CalendarClock, Check, Download, ExternalLink, Globe, KeyRound, Lock, Pencil, Plus, ShieldCheck, Store, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Field, NativeSelect } from "@/components/shared/field";
import { ImageInput } from "@/components/shared/image-input";
import { ChipTabs, SaveBar, SwitchGroup, SwitchRow } from "@/components/shared/settings-ui";
import { Chip, NameAvatar } from "@/components/shared/visual";
import { PageHeader, Section } from "@/components/shared/page-header";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { ListSkeleton, Spinner } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { PortfolioManager, ReviewsManager } from "@/components/settings/showcase-manager";
import { Textarea } from "@/components/ui/textarea";
import { SESSION_KEY, useTenantSession } from "@/hooks/use-session";
import { cn } from "@/lib/utils";
import { api, ApiError, download, errorMessage, type Paginated } from "@/lib/api";
import { fmt, phoneMask } from "@/lib/format";
import { useProfessionals } from "@/lib/queries";
import type { BookingSettings, Tenant } from "@/lib/types";

const SEGMENTS = [["barbershop", "Barbearia"], ["salon", "Salão de beleza"], ["nails", "Nail designer / Manicure"], ["makeup", "Maquiagem"], ["brows", "Design de sobrancelhas"], ["aesthetics", "Estética"], ["other", "Outro"]];
const TIMEZONES = ["America/Sao_Paulo", "America/Manaus", "America/Cuiaba", "America/Campo_Grande", "America/Porto_Velho", "America/Rio_Branco", "America/Boa_Vista", "America/Belem", "America/Fortaleza", "America/Recife", "America/Bahia", "America/Noronha"];

function useTenantForm() {
  const { tenant } = useTenantSession();
  const qc = useQueryClient();
  const [f, setF] = useState<Tenant>(tenant!);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => setF(tenant!), [tenant]);
  const save = async (fields: (keyof Tenant)[], files?: Record<string, File | "remove" | null>) => {
    setBusy(true); setErrors({});
    try {
      const body: Record<string, unknown> = {};
      for (const k of fields) body[k] = f[k];
      await api("/tenants/current/", { method: "PATCH", body });
      const fileEntries = Object.entries(files ?? {}).filter(([, v]) => v);
      if (fileEntries.length) {
        const fd = new FormData();
        for (const [k, v] of fileEntries) fd.append(k, v === "remove" ? "" : (v as File));
        await api("/tenants/current/", { method: "PATCH", body: fd });
      }
      await qc.invalidateQueries({ queryKey: SESSION_KEY });
      toast.success("Alterações salvas");
    } catch (err) {
      if (err instanceof ApiError && err.code === "validation_error") setErrors(err.fieldErrors);
      else toast.error(errorMessage(err));
    } finally { setBusy(false); }
  };
  return { f, setF, errors, busy, save };
}

function BusinessTab() {
  const { f, setF, errors, busy, save } = useTenantForm();
  const set = (p: Partial<Tenant>) => setF({ ...f, ...p });
  return (
    <Section title="Dados do negócio">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome" htmlFor="t-name" error={errors.name}><Input id="t-name" value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Segmento"><NativeSelect value={f.segment} onChange={(e) => set({ segment: e.target.value })}>{SEGMENTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</NativeSelect></Field>
        <Field label="Telefone" htmlFor="t-phone"><Input id="t-phone" value={phoneMask(f.phone)} onChange={(e) => set({ phone: phoneMask(e.target.value) })} /></Field>
        <Field label="WhatsApp" htmlFor="t-wa"><Input id="t-wa" value={phoneMask(f.whatsapp)} onChange={(e) => set({ whatsapp: phoneMask(e.target.value) })} /></Field>
        <Field label="E-mail" htmlFor="t-email" error={errors.email}><Input id="t-email" type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} /></Field>
        <Field label="Endereço" htmlFor="t-addr" className="sm:col-span-2"><Input id="t-addr" value={f.address_line} onChange={(e) => set({ address_line: e.target.value })} /></Field>
        <div className="grid grid-cols-[1fr_64px_100px] gap-2 sm:col-span-2">
          <Field label="Cidade" htmlFor="t-city"><Input id="t-city" value={f.address_city} onChange={(e) => set({ address_city: e.target.value })} /></Field>
          <Field label="UF" htmlFor="t-uf"><Input id="t-uf" maxLength={2} value={f.address_state} onChange={(e) => set({ address_state: e.target.value.toUpperCase() })} /></Field>
          <Field label="CEP" htmlFor="t-zip"><Input id="t-zip" value={f.address_zip} onChange={(e) => set({ address_zip: e.target.value })} /></Field>
        </div>
        <Field label="Fuso horário" error={errors.timezone}><NativeSelect value={f.timezone} onChange={(e) => set({ timezone: e.target.value })}>{TIMEZONES.map((t) => <option key={t} value={t}>{t.replace("America/", "").replace("_", " ")}</option>)}</NativeSelect></Field>
      </div>
      <SaveBar>
        <Button disabled={busy} onClick={() => save(["name", "segment", "phone", "whatsapp", "email", "address_line", "address_city", "address_state", "address_zip", "timezone"])}>{busy && <Spinner />} Salvar</Button>
      </SaveBar>
    </Section>
  );
}

function PublicPageTab() {
  const { feature } = useTenantSession();
  const { f, setF, errors, busy, save } = useTenantForm();
  const [logo, setLogo] = useState<File | "remove" | null>(null);
  const branding = feature("custom_branding");
  const set = (p: Partial<Tenant>) => setF({ ...f, ...p });
  const { readOnly } = useTenantSession();
  const fields: (keyof Tenant)[] = ["slug", "description", "public_page_enabled", "instagram", "facebook", "tiktok", "website",
    ...(branding ? (["primary_color"] as (keyof Tenant)[]) : [])];
  return (
    <div className="grid gap-3">
    <Section title="Página pública" description="A página exclusiva onde seus clientes agendam." actions={
      <Button variant="outline" size="sm" render={<a href={f.public_url} target="_blank" rel="noreferrer" />}><ExternalLink /> Abrir</Button>
    }>
      <div className="grid gap-4">
        <Field label="Endereço da página" htmlFor="t-slug" error={errors.slug} hint="Mudar o link invalida o endereço antigo já compartilhado.">
          <div className="flex items-center rounded-xl border border-input bg-card focus-within:ring-3 focus-within:ring-ring/50">
            <span className="pl-3 text-[12px] text-muted-foreground">/agendar/</span>
            <input id="t-slug" className="h-9 min-w-0 flex-1 bg-transparent pr-2 text-base outline-none md:text-sm" value={f.slug} onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} />
          </div>
        </Field>
        <Field label="Descrição" htmlFor="t-desc"><Textarea id="t-desc" rows={3} maxLength={600} value={f.description} onChange={(e) => set({ description: e.target.value })} /></Field>
        <ImageInput value={f.logo} onChange={setLogo} label="Logotipo" round />
        <div className={branding ? "" : "pointer-events-none opacity-50"}>
          <ColorPalette value={f.primary_color} onChange={(c) => set({ primary_color: c })} />
        </div>
        {!branding && <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground"><Lock className="size-3.5" /> Cor personalizada a partir do plano Profissional.</p>}
        <div>
          <p className="mb-2 text-[13px] font-medium">Redes sociais</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Instagram" htmlFor="t-ig" error={errors.instagram}><Input id="t-ig" value={f.instagram} placeholder="@seunegocio" onChange={(e) => set({ instagram: e.target.value })} /></Field>
            <Field label="TikTok" htmlFor="t-tt" error={errors.tiktok}><Input id="t-tt" value={f.tiktok} placeholder="@seunegocio" onChange={(e) => set({ tiktok: e.target.value })} /></Field>
            <Field label="Facebook" htmlFor="t-fb" error={errors.facebook}><Input id="t-fb" value={f.facebook} placeholder="nome da página ou link" onChange={(e) => set({ facebook: e.target.value })} /></Field>
            <Field label="Site" htmlFor="t-site" error={errors.website}><Input id="t-site" type="url" value={f.website} placeholder="https://" onChange={(e) => set({ website: e.target.value })} /></Field>
          </div>
        </div>
        <SwitchGroup><SwitchRow label="Página pública ativa" hint="Desligada, ninguém consegue agendar pelo link." checked={f.public_page_enabled} onChange={(v) => set({ public_page_enabled: v })} /></SwitchGroup>
        <SaveBar className="mt-1">
          <Button disabled={busy} onClick={() => save(fields, { logo })}>{busy && <Spinner />} Salvar</Button>
        </SaveBar>
      </div>
    </Section>
    <PortfolioManager readOnly={readOnly} />
    <ReviewsManager readOnly={readOnly} />
    </div>
  );
}

function BookingTab() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["booking-settings"], queryFn: () => api<BookingSettings>("/tenants/current/booking-settings/") });
  const [f, setF] = useState<BookingSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  useEffect(() => { if (q.data) setF(q.data); }, [q.data]);
  if (!f) return <ListSkeleton rows={3} />;
  const set = (p: Partial<BookingSettings>) => { setF({ ...f, ...p }); setErrs({}); };
  const num = (k: keyof BookingSettings) => (e: React.ChangeEvent<HTMLInputElement>) => set({ [k]: Number(e.target.value) } as Partial<BookingSettings>);
  return (
    <Section title="Regras de agendamento">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Intervalo entre horários"><NativeSelect value={f.slot_interval_minutes} onChange={(e) => set({ slot_interval_minutes: Number(e.target.value) })}>{[5, 10, 15, 20, 30, 60].map((m) => <option key={m} value={m}>{m} minutos</option>)}</NativeSelect></Field>
        <Field label="Antecedência mínima (minutos)" htmlFor="b-adv"><Input id="b-adv" type="number" min={0} value={f.min_advance_minutes} onChange={num("min_advance_minutes")} /></Field>
        <Field label="Agendar com até (dias)" htmlFor="b-max"><Input id="b-max" type="number" min={1} max={365} value={f.max_days_ahead} onChange={num("max_days_ahead")} /></Field>
        <Field label="Tolerância de atraso (minutos)" htmlFor="b-tol" hint="Depois disso é possível marcar ausência."><Input id="b-tol" type="number" min={0} value={f.late_tolerance_minutes} onChange={num("late_tolerance_minutes")} /></Field>
        <Field label="Cliente pode alterar até (horas antes)" htmlFor="b-can"><Input id="b-can" type="number" min={0} value={f.cancellation_min_hours} onChange={num("cancellation_min_hours")} /></Field>
        <Field label="Aviso na página pública" htmlFor="b-notice" optional><Input id="b-notice" value={f.booking_notice} maxLength={300} onChange={(e) => set({ booking_notice: e.target.value })} /></Field>
      </div>
      <p className="mt-5 mb-2 px-1 text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">Pela internet</p>
      <SwitchGroup>
        {([
          ["allow_customer_cancel", "Cliente pode cancelar", "Respeitando o prazo acima."],
          ["allow_customer_reschedule", "Cliente pode remarcar", "Respeitando o prazo acima."],
          ["allow_any_professional", "Permitir “qualquer profissional”", "O sistema escolhe quem estiver livre."],
          ["require_manual_confirmation", "Confirmar agendamentos manualmente", "Novos agendamentos chegam como pendentes."],
        ] as [keyof BookingSettings, string, string][]).map(([k, l, h]) => (
          <SwitchRow key={k} label={l} hint={h} checked={!!f[k]} onChange={(v) => set({ [k]: v } as Partial<BookingSettings>)} />
        ))}
      </SwitchGroup>
      <DepositSettings f={f} set={set} errs={errs} />
      <SaveBar>
        <Button disabled={busy} onClick={async () => {
          setBusy(true);
          try { await api("/tenants/current/booking-settings/", { method: "PATCH", body: f }); qc.invalidateQueries({ queryKey: ["booking-settings"] }); toast.success("Regras salvas"); }
          catch (err) {
            if (err instanceof ApiError && err.details && typeof err.details === "object") {
              setErrs(Object.fromEntries(Object.entries(err.details as Record<string, string | string[]>).map(([k, v]) => [k, Array.isArray(v) ? v[0] : String(v)])));
            }
            toast.error(errorMessage(err));
          } finally { setBusy(false); }
        }}>{busy && <Spinner />} Salvar</Button>
      </SaveBar>
    </Section>
  );
}

const PIX_TYPES: { value: BookingSettings["pix_key_type"]; label: string; placeholder: string; mode: "text" | "numeric" | "email" | "tel" }[] = [
  { value: "cpf", label: "CPF", placeholder: "000.000.000-00", mode: "numeric" },
  { value: "cnpj", label: "CNPJ", placeholder: "00.000.000/0000-00", mode: "numeric" },
  { value: "phone", label: "Celular", placeholder: "(11) 99999-9999", mode: "tel" },
  { value: "email", label: "E-mail", placeholder: "voce@email.com", mode: "email" },
  { value: "random", label: "Aleatória", placeholder: "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx", mode: "text" },
];

/** Sinal via Pix no agendamento online: o cliente paga direto na chave do estabelecimento, que confere. */
function DepositSettings({ f, set, errs }: { f: BookingSettings; set: (p: Partial<BookingSettings>) => void; errs: Record<string, string> }) {
  const type = PIX_TYPES.find((t) => t.value === f.pix_key_type);
  return (
    <>
      <p className="mt-5 mb-2 px-1 text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">Sinal via Pix</p>
      <SwitchGroup>
        <SwitchRow label="Cobrar sinal no agendamento online" hint="O horário fica reservado até você conferir o Pix. Agendamentos feitos pelo painel não cobram sinal."
          checked={f.deposit_enabled} onChange={(v) => set({ deposit_enabled: v })} />
      </SwitchGroup>
      {f.deposit_enabled && (
        <div className="surface mt-2 grid gap-4 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Valor do sinal">
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Porcentagem do sinal">
                {[20, 30, 50, 100].map((p) => (
                  <button key={p} type="button" role="radio" aria-checked={f.deposit_percent === p} onClick={() => set({ deposit_percent: p })}
                    className={cn("h-9 rounded-full px-3.5 text-[13px] font-medium transition-colors",
                      f.deposit_percent === p ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground")}>
                    {p === 100 ? "Valor total" : `${p}%`}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Prazo para pagar">
              <NativeSelect value={f.deposit_hold_minutes} onChange={(e) => set({ deposit_hold_minutes: Number(e.target.value) })}>
                {[10, 15, 20, 30, 60].map((m) => <option key={m} value={m}>{m} minutos</option>)}
              </NativeSelect>
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tipo da chave Pix" error={errs.pix_key_type}>
              <NativeSelect value={f.pix_key_type} onChange={(e) => set({ pix_key_type: e.target.value as BookingSettings["pix_key_type"] })}>
                <option value="">Escolha…</option>
                {PIX_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Chave Pix" htmlFor="pix-key" error={errs.pix_key}>
              <Input id="pix-key" value={f.pix_key} maxLength={77} placeholder={type?.placeholder} inputMode={type?.mode}
                autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => set({ pix_key: e.target.value })} aria-invalid={!!errs.pix_key} />
            </Field>
            <Field label="Nome do titular" htmlFor="pix-name" hint="Aparece para o cliente na hora de pagar." error={errs.pix_holder_name}>
              <Input id="pix-name" value={f.pix_holder_name} maxLength={60} onChange={(e) => set({ pix_holder_name: e.target.value })} aria-invalid={!!errs.pix_holder_name} />
            </Field>
            <Field label="Cidade do titular" htmlFor="pix-city" error={errs.pix_city}>
              <Input id="pix-city" value={f.pix_city} maxLength={40} onChange={(e) => set({ pix_city: e.target.value })} aria-invalid={!!errs.pix_city} />
            </Field>
          </div>
          <ul className="grid gap-1.5 rounded-xl bg-muted/60 p-3 text-[12.5px] text-muted-foreground">
            <li>• O cliente vê o QR code e o Pix copia e cola com o valor do sinal. O dinheiro cai direto na sua conta.</li>
            <li>• Sem pagamento em {f.deposit_hold_minutes} minutos, o horário é liberado sozinho.</li>
            <li>• Quando o cliente avisar que pagou, confira no seu banco e toque em <b>Confirmar sinal</b> no agendamento.</li>
            <li>• Cancelou com até {f.cancellation_min_hours}h de antecedência: você decide devolver. Faltou: o sinal fica com você.</li>
          </ul>
        </div>
      )}
    </>
  );
}

type NotifSettings = { enabled: boolean; reminder_offsets_minutes: number[]; notify_professional_new_booking: boolean; send_confirmation: boolean; send_cancellation: boolean; send_reschedule: boolean; plan_enabled: boolean; provider: string };
type Notif = { id: string; event_label: string; recipient: string; status: string; status_label: string; provider: string; attempts: number; created_at: string };

function NotificationsTab() {
  const { tz } = useTenantSession();
  const q = useQuery({ queryKey: ["notif-settings"], queryFn: () => api<NotifSettings>("/notifications/settings/") });
  const list = useQuery({ queryKey: ["notifications"], queryFn: () => api<Paginated<Notif>>("/notifications/", { query: { page_size: 20 } }) });
  const [f, setF] = useState<NotifSettings | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (q.data) setF(q.data); }, [q.data]);
  if (!f) return <ListSkeleton rows={3} />;
  const toggleOffset = (m: number) => setF({ ...f, reminder_offsets_minutes: f.reminder_offsets_minutes.includes(m) ? f.reminder_offsets_minutes.filter((x) => x !== m) : [...f.reminder_offsets_minutes, m] });
  return (
    <div className="grid gap-4">
      {!f.plan_enabled && <p className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-[12.5px] text-muted-foreground"><Lock className="size-3.5" /> Notificações automáticas estão disponíveis a partir do plano Profissional.</p>}
      {f.provider === "simulation" && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">
          Modo de <strong>simulação</strong>: nenhuma mensagem é enviada de verdade. A integração com a API oficial do WhatsApp Business será ativada quando as credenciais forem configuradas.
        </p>
      )}
      <Section title="Mensagens automáticas (WhatsApp)">
        <SwitchGroup>
          <SwitchRow label="Notificações ativas" hint="Liga ou desliga todos os envios." checked={f.enabled} onChange={(v) => setF({ ...f, enabled: v })} />
        </SwitchGroup>
        <p className="mt-5 mb-2 px-1 text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">Para o cliente</p>
        <SwitchGroup>
          {([["send_confirmation", "Confirmação de agendamento"], ["send_cancellation", "Aviso de cancelamento"], ["send_reschedule", "Aviso de remarcação"]] as [keyof NotifSettings, string][]).map(([k, l]) => (
            <SwitchRow key={k} label={l} checked={!!f[k]} disabled={!f.enabled} onChange={(v) => setF({ ...f, [k]: v })} />
          ))}
        </SwitchGroup>
        <p className="mt-5 mb-2 px-1 text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">Lembretes</p>
        <div className="flex flex-wrap gap-2">
          {[[2880, "2 dias antes"], [1440, "24 horas antes"], [120, "2 horas antes"], [60, "1 hora antes"]].map(([m, l]) => {
            const on = f.reminder_offsets_minutes.includes(m as number);
            return (
              <button key={m} type="button" aria-pressed={on} disabled={!f.enabled} onClick={() => toggleOffset(m as number)}
                className={cn("inline-flex h-9 items-center gap-1.5 rounded-full bg-card px-3.5 text-[13px] font-medium ring-1 ring-foreground/10 transition-colors disabled:opacity-50", on && "bg-primary-soft text-primary-soft-foreground ring-primary/30")}>
                {on && <Check className="size-3.5" strokeWidth={3} />}{l}
              </button>
            );
          })}
        </div>
        <p className="mt-5 mb-2 px-1 text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">Para a equipe</p>
        <SwitchGroup>
          <SwitchRow label="Avisar profissional sobre novo agendamento" checked={f.notify_professional_new_booking} disabled={!f.enabled} onChange={(v) => setF({ ...f, notify_professional_new_booking: v })} />
        </SwitchGroup>
        <SaveBar>
          <Button disabled={busy} onClick={async () => {
            setBusy(true);
            try { const { plan_enabled: _p, provider: _pr, ...body } = f; await api("/notifications/settings/", { method: "PATCH", body }); toast.success("Notificações salvas"); }
            catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
          }}>{busy && <Spinner />} Salvar</Button>
        </SaveBar>
      </Section>
      <Section title="Últimos envios">
        {!list.data?.results.length ? <p className="text-[13px] text-muted-foreground">Nenhuma notificação registrada.</p> : (
          <ul className="divide-y text-[12.5px]">
            {list.data.results.map((n) => (
              <li key={n.id} className="flex items-center justify-between gap-2 py-1.5">
                <span className="min-w-0 truncate">{n.event_label} · {n.recipient}</span>
                <span className="shrink-0 text-muted-foreground">{n.status_label}{n.provider === "simulation" && " (simulação)"} · {fmt(n.created_at, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }, tz)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

type Member = { id: string; role: "owner" | "professional" | "receptionist"; permissions: Record<string, boolean>; is_active: boolean; email: string; full_name: string; effective_permissions: string[]; professional_id: string | null };
type Catalog = { permissions: { code: string; label: string }[]; defaults: Record<string, string[]> };

function TeamTab() {
  const { feature } = useTenantSession();
  const qc = useQueryClient();
  const { data: professionals } = useProfessionals();
  const team = useQuery({ queryKey: ["team"], queryFn: () => api<Paginated<Member>>("/team/") });
  const catalog = useQuery({ queryKey: ["perm-catalog"], queryFn: () => api<Catalog>("/tenants/permissions/") });
  const [invite, setInvite] = useState(false);
  const [form, setForm] = useState({ full_name: "", email: "", phone: "", role: "professional", professional_id: "", create_professional: true });
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [editing, setEditing] = useState<Member | null>(null);
  const [busy, setBusy] = useState(false);
  const roleLabel = { owner: "Proprietário", professional: "Profissional", receptionist: "Recepção" };
  const unlinked = (professionals ?? []).filter((p) => !p.has_login);

  return (
    <Section title="Equipe e acessos" actions={<Button size="sm" onClick={() => { setInvite(true); setTempPassword(null); }}><Plus /> Adicionar</Button>}>
      {team.isLoading ? <ListSkeleton rows={2} /> : (
        <ul className="divide-y divide-foreground/5 overflow-hidden rounded-2xl bg-muted/40 ring-1 ring-foreground/5">
          {team.data?.results.map((m) => (
            <li key={m.id} className={cn("flex items-center gap-3 px-3 py-2.5", !m.is_active && "opacity-60")}>
              <NameAvatar name={m.full_name} className="size-10" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold">{m.full_name}</p>
                <p className="truncate text-[12px] text-muted-foreground">{m.email}</p>
              </div>
              <Chip tone={m.role === "owner" ? "primary" : m.role === "professional" ? "violet" : "sky"}>{m.is_active ? roleLabel[m.role] : "inativo"}</Chip>
              {m.role !== "owner" && <Button variant="ghost" size="icon-sm" aria-label={`Editar ${m.full_name}`} onClick={() => setEditing(m)}><Pencil /></Button>}
            </li>
          ))}
        </ul>
      )}

      <ResponsiveDialog open={invite} onOpenChange={setInvite} title="Adicionar à equipe" description="O membro acessa o painel com o próprio e-mail.">
        {tempPassword ? (
          <div className="grid gap-3">
            <p className="flex items-center gap-2 text-[13px]"><KeyRound className="size-4 text-primary" /> Acesso criado. Envie a senha provisória com segurança:</p>
            <code className="rounded-lg bg-muted px-3 py-2 font-mono text-sm">{tempPassword}</code>
            <p className="text-[12px] text-muted-foreground">Ela não será exibida novamente. Oriente o membro a alterá-la em “Meu perfil”.</p>
            <Button onClick={() => setInvite(false)}>Concluir</Button>
          </div>
        ) : (
          <div className="grid gap-3">
            <Field label="Nome" htmlFor="m-name"><Input id="m-name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></Field>
            <Field label="E-mail" htmlFor="m-email"><Input id="m-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Papel">
              <NativeSelect value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                <option value="professional">Profissional</option>
                <option value="receptionist" disabled={!feature("receptionist")}>Recepcionista{!feature("receptionist") ? " (plano Profissional)" : ""}</option>
              </NativeSelect>
            </Field>
            {form.role === "professional" && (
              <Field label="Agenda vinculada">
                <NativeSelect value={form.professional_id || (form.create_professional ? "__new" : "")} onChange={(e) => setForm({ ...form, professional_id: e.target.value === "__new" ? "" : e.target.value, create_professional: e.target.value === "__new" })}>
                  <option value="__new">Criar novo profissional</option>
                  {unlinked.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </NativeSelect>
              </Field>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setInvite(false)}>Cancelar</Button>
              <Button disabled={busy || !form.full_name || !form.email} onClick={async () => {
                setBusy(true);
                try {
                  const r = await api<{ temporary_password: string | null }>("/team/", { body: { ...form, professional_id: form.professional_id || null } });
                  qc.invalidateQueries({ queryKey: ["team"] }); qc.invalidateQueries({ queryKey: ["professionals"] });
                  if (r.temporary_password) setTempPassword(r.temporary_password); else { toast.success("Membro adicionado"); setInvite(false); }
                } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
              }}>{busy && <Spinner />} Adicionar</Button>
            </div>
          </div>
        )}
      </ResponsiveDialog>

      <ResponsiveDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title={editing?.full_name ?? ""} description="Papel, status e permissões" wide>
        {editing && (
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Papel">
                <NativeSelect value={editing.role} onChange={(e) => setEditing({ ...editing, role: e.target.value as Member["role"], permissions: {} })}>
                  <option value="professional">Profissional</option><option value="receptionist" disabled={!feature("receptionist")}>Recepcionista</option>
                </NativeSelect>
              </Field>
              <label className="flex items-center justify-between self-end rounded-lg border px-3 py-1.5 text-[13px]">Acesso ativo <Switch checked={editing.is_active} onCheckedChange={(v) => setEditing({ ...editing, is_active: v })} /></label>
            </div>
            <div>
              <p className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium"><ShieldCheck className="size-4" /> Permissões {!feature("advanced_permissions") && <span className="text-[11px] font-normal text-muted-foreground">(personalização no plano Empresarial)</span>}</p>
              <div className="grid gap-1 sm:grid-cols-2">
                {catalog.data?.permissions.filter((p) => !["team.manage", "subscription.manage"].includes(p.code)).map((p) => {
                  const def = catalog.data!.defaults[editing.role]?.includes(p.code);
                  const value = editing.permissions[p.code] ?? def;
                  return (
                    <label key={p.code} className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[12.5px]">
                      <Checkbox checked={value} disabled={!feature("advanced_permissions")}
                        onCheckedChange={(v) => setEditing({ ...editing, permissions: { ...editing.permissions, [p.code]: !!v } })} />
                      <span className="flex-1">{p.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEditing(null)}>Cancelar</Button>
              <Button disabled={busy} onClick={async () => {
                setBusy(true);
                try {
                  await api(`/team/${editing.id}/`, { method: "PATCH", body: { role: editing.role, is_active: editing.is_active, ...(feature("advanced_permissions") ? { permissions: editing.permissions } : {}) } });
                  toast.success("Membro atualizado"); qc.invalidateQueries({ queryKey: ["team"] }); setEditing(null);
                } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
              }}>{busy && <Spinner />} Salvar</Button>
            </div>
          </div>
        )}
      </ResponsiveDialog>
    </Section>
  );
}

function DataTab() {
  return (
    <Section title="Dados e privacidade (LGPD)">
      <div className="grid gap-3 text-[13px]">
        <p className="text-muted-foreground">Exporte todos os dados do seu estabelecimento (clientes, agendamentos, pagamentos, despesas) em formato JSON. A exportação fica registrada na auditoria.</p>
        <Button variant="outline" className="justify-self-start" onClick={async () => {
          try { await download("/tenants/current/export/", undefined, "dados.json"); } catch (err) { toast.error(errorMessage(err)); }
        }}><Download /> Exportar dados</Button>
        <p className="text-muted-foreground">Clientes podem ser anonimizados individualmente na ficha do cliente. Dados nunca são excluídos automaticamente por inadimplência.</p>
      </div>
    </Section>
  );
}

export default function SettingsPage() {
  const { can } = useTenantSession();
  const settings = can("settings.manage");
  const team = can("team.manage");
  const [tab, setTab] = useState<"business" | "page" | "booking" | "notifications" | "team" | "data">(settings ? "business" : "team");
  return (
    <div>
      <PageHeader title="Configurações" />
      <ChipTabs label="Seções das configurações" value={tab} onChange={setTab} className="mb-4" items={[
        ...(settings ? [
          { value: "business" as const, label: "Negócio", icon: Store },
          { value: "page" as const, label: "Página", icon: Globe },
          { value: "booking" as const, label: "Agenda", icon: CalendarClock },
          { value: "notifications" as const, label: "Avisos", icon: Bell },
        ] : []),
        ...(team ? [
          { value: "team" as const, label: "Equipe", icon: Users },
          { value: "data" as const, label: "Dados", icon: ShieldCheck },
        ] : []),
      ]} />
      <div role="tabpanel">
        {settings && tab === "business" && <BusinessTab />}
        {settings && tab === "page" && <PublicPageTab />}
        {settings && tab === "booking" && <BookingTab />}
        {settings && tab === "notifications" && <NotificationsTab />}
        {team && tab === "team" && <TeamTab />}
        {team && tab === "data" && <DataTab />}
      </div>
    </div>
  );
}

/** Paleta de tons suaves, todos com bom contraste para texto branco. */
const BRAND_COLORS: [string, string][] = [
  ["Verde", "#2f7d62"], ["Petróleo", "#1f6f78"], ["Azul", "#3b5b98"], ["Índigo", "#4f4aa8"], ["Violeta", "#7c3aed"],
  ["Rosa", "#b04a78"], ["Vinho", "#8a3b57"], ["Terracota", "#b0553d"], ["Caramelo", "#9a6328"], ["Grafite", "#3f4652"],
];

/** Mesmo critério do servidor: contraste com o branco abaixo de 3:1 fica ilegível. */
function tooLight(hex: string): boolean {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) < 3;
}

function ColorPalette({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const current = value.toLowerCase();
  const custom = !BRAND_COLORS.some(([, c]) => c === current);
  return (
    <div>
      <p className="mb-2 text-[13px] font-medium">Cor da página</p>
      <div role="radiogroup" aria-label="Cor da página" className="flex flex-wrap gap-2.5">
        {BRAND_COLORS.map(([name, c]) => {
          const on = c === current;
          return (
            <button key={c} type="button" role="radio" aria-checked={on} aria-label={name} title={name} onClick={() => onChange(c)}
              style={{ backgroundColor: c }}
              className={cn("grid size-9 place-items-center rounded-full text-white ring-offset-2 ring-offset-card transition-transform hover:scale-105", on && "ring-2 ring-foreground/70")}>
              {on && <Check className="size-4" strokeWidth={3} />}
            </button>
          );
        })}
        <label title="Outra cor" className={cn("relative grid size-9 cursor-pointer place-items-center overflow-hidden rounded-full border border-dashed border-foreground/25 text-muted-foreground ring-offset-2 ring-offset-card hover:border-foreground/50", custom && "border-solid ring-2 ring-foreground/70")}
          style={custom ? { backgroundColor: value } : undefined}>
          {custom ? <Check className="size-4 text-white" strokeWidth={3} /> : <Plus className="size-4" />}
          <input type="color" aria-label="Outra cor" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
        </label>
      </div>
      {tooLight(value) ? (
        <p role="alert" className="mt-1.5 text-[12px] text-destructive">Cor muito clara: textos e botões ficariam ilegíveis. Escolha um tom mais escuro.</p>
      ) : (
        <p className="mt-1.5 text-[12px] text-muted-foreground">
          {custom ? "Cor personalizada." : BRAND_COLORS.find(([, c]) => c === current)?.[0]} Usada nos botões e destaques da sua página.
        </p>
      )}
    </div>
  );
}
