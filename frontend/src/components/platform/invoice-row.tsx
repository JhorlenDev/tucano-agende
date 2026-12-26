"use client";

import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm";
import { Field, NativeSelect } from "@/components/shared/field";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { Spinner } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";
import { dateOf, isoDate, money } from "@/lib/format";
import type { Invoice } from "@/lib/types";

export function InvoiceRow({ invoice: i, onChange, showTenant }: { invoice: Invoice; onChange: () => void; showTenant?: boolean }) {
  const [pay, setPay] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const [method, setMethod] = useState("pix");
  const [busy, setBusy] = useState(false);
  const overdue = i.status === "pending" && i.due_date < isoDate(new Date());
  return (
    <li className="flex flex-wrap items-center gap-2 py-2">
      <div className="min-w-0 flex-1">
        {showTenant && <p className="truncate font-medium">{i.tenant_name}</p>}
        <p>Ref. {i.reference_month.slice(5, 7)}/{i.reference_month.slice(0, 4)} · vence {dateOf(`${i.due_date}T12:00:00`)}</p>
      </div>
      <span className="tabular">{money(i.amount)}</span>
      <span className={overdue ? "text-amber-700" : "text-muted-foreground"}>{overdue ? "Vencida" : i.status_label}</span>
      {i.status === "pending" && (
        <>
          <Button size="xs" onClick={() => setPay(true)}>Registrar pagamento</Button>
          <Button size="xs" variant="ghost" onClick={() => setVoiding(true)}>Cancelar</Button>
        </>
      )}
      <ResponsiveDialog open={pay} onOpenChange={setPay} title="Registrar pagamento" description={`${money(i.amount)} — pagamento recebido fora da plataforma. A assinatura é renovada.`}>
        <div className="grid gap-3">
          <Field label="Forma de pagamento"><NativeSelect value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="pix">Pix</option><option value="boleto">Boleto</option><option value="transfer">Transferência</option><option value="card">Cartão</option><option value="cash">Dinheiro</option>
          </NativeSelect></Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setPay(false)}>Cancelar</Button>
            <Button disabled={busy} onClick={async () => {
              setBusy(true);
              try { await api(`/platform/invoices/${i.id}/pay/`, { body: { payment_method: method } }); toast.success("Pagamento registrado"); setPay(false); onChange(); }
              catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
            }}>{busy && <Spinner />} Confirmar</Button>
          </div>
        </div>
      </ResponsiveDialog>
      <ConfirmDialog open={voiding} onOpenChange={setVoiding} title="Cancelar mensalidade?" destructive confirmLabel="Cancelar mensalidade"
        onConfirm={async () => { await api(`/platform/invoices/${i.id}/void/`, { method: "POST" }); onChange(); }} />
    </li>
  );
}
