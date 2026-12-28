"use client";

import { CheckCircle2, Clock, Copy, Hourglass, QrCode, ShieldCheck, XCircle } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Spinner } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";

import type { PublicAppointment } from "./types";

type Creds = { token?: string; phone?: string };

function useCountdown(due: string | null) {
  const [left, setLeft] = useState(() => (due ? new Date(due).getTime() - Date.now() : 0));
  useEffect(() => {
    if (!due) return;
    const id = setInterval(() => setLeft(new Date(due).getTime() - Date.now()), 1000);
    return () => clearInterval(id);
  }, [due]);
  return Math.max(0, left);
}

/** Pagamento do sinal via Pix (o estabelecimento confere e confirma). */
export function DepositPay({ slug, appt, creds, onUpdate }: {
  slug: string; appt: PublicAppointment; creds: Creds; onUpdate: (a: PublicAppointment) => void;
}) {
  const d = appt.deposit;
  const waiting = d?.status === "awaiting" || d?.status === "reported";
  const left = useCountdown(d?.status === "awaiting" ? d.due_at : null);
  const [qr, setQr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!d?.pix?.code) return;
    QRCode.toDataURL(d.pix.code, { margin: 1, width: 440, errorCorrectionLevel: "M" }).then(setQr).catch(() => setQr(null));
  }, [d?.pix?.code]);

  const expired = d?.status === "awaiting" && left === 0;
  // Enquanto aguarda, consulta a situação de tempos em tempos (confirmação do estabelecimento ou prazo).
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(async () => {
      try { onUpdate(await api<PublicAppointment>(`/public/${slug}/appointments/${appt.code}/`, { body: creds, method: "POST" })); } catch { /* tenta de novo */ }
    }, expired ? 5000 : 15000);
    return () => clearInterval(id);
  }, [waiting, slug, appt.code, creds, onUpdate, expired]);

  if (!d) return null;

  if (d.status === "confirmed") {
    return (
      <Notice tone="ok" icon={CheckCircle2} title={`Sinal de ${money(d.amount)} recebido`}>
        Seu horário está garantido. {Number(d.balance) > 0 ? <>Falta pagar <b>{money(d.balance)}</b> no atendimento.</> : "Tudo pago."}
      </Notice>
    );
  }
  if (d.status === "expired") {
    return <Notice tone="bad" icon={XCircle} title="Prazo do sinal encerrado">O pagamento não foi feito a tempo e o horário foi liberado. Você pode agendar de novo.</Notice>;
  }
  if (!waiting) {
    return <Notice tone="muted" icon={ShieldCheck} title={d.status_label}>Sinal de {money(d.amount)}.</Notice>;
  }

  const mm = String(Math.floor(left / 60000)).padStart(2, "0");
  const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
  const report = async () => {
    setBusy(true);
    try {
      onUpdate(await api<PublicAppointment>(`/public/${slug}/appointments/${appt.code}/deposit/report/`, { body: creds }));
      toast.success("Aviso enviado! Agora é só aguardar a confirmação.");
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(d.pix!.code); toast.success("Código Pix copiado"); } catch { toast.error("Não foi possível copiar."); }
  };

  return (
    <section className="surface min-w-0 overflow-hidden" aria-labelledby="h-deposit">
      <div className="bg-primary px-4 py-3 text-primary-foreground">
        <h2 id="h-deposit" className="font-heading text-[16px] font-bold">
          {d.status === "reported" ? "Pagamento informado" : "Pague o sinal para garantir o horário"}
        </h2>
        <p className="text-[12.5px] text-primary-foreground/85">
          Sinal de <b>{money(d.amount)}</b>{Number(d.balance) > 0 && <> · restante de {money(d.balance)} no atendimento</>}
        </p>
      </div>

      {d.status === "reported" ? (
        <div className="flex items-start gap-3 p-4 text-[13.5px]">
          <Hourglass className="mt-0.5 size-5 shrink-0 text-primary" />
          <p>Recebemos seu aviso. Assim que <b>{appt.tenant.name}</b> conferir o Pix, seu horário fica confirmado. O horário continua reservado para você.</p>
        </div>
      ) : (
        <div className="grid min-w-0 grid-cols-1 gap-4 p-4">
          <div className={cn("flex items-center justify-center gap-2 rounded-xl py-2 text-[13px] font-medium tabular",
            left > 0 ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-700")} role="timer" aria-live="off">
            <Clock className="size-4" />
            {left > 0 ? <>Reservado por mais <b>{mm}:{ss}</b></> : "Prazo encerrado, liberando o horário…"}
          </div>
          {d.pix && (
            <>
              <div className="mx-auto grid place-items-center rounded-2xl bg-white p-3 ring-1 ring-black/5">
                {qr
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={qr} alt="QR code do Pix" width={220} height={220} className="size-[220px]" />
                  : <div className="grid size-[220px] place-items-center text-muted-foreground"><QrCode className="size-10" /></div>}
              </div>
              <div className="min-w-0">
                <p className="text-[12px] font-medium text-muted-foreground">Pix copia e cola</p>
                <div className="mt-1 flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-lg bg-muted px-2.5 py-2 font-mono text-[11.5px]" data-testid="pix-code">{d.pix.code}</code>
                  <Button variant="outline" onClick={copy}><Copy /> Copiar</Button>
                </div>
                <p className="mt-1.5 text-[12px] text-muted-foreground">Recebedor: <b>{d.pix.holder}</b> · chave {d.pix.key_type.toLowerCase()}</p>
              </div>
            </>
          )}
          <Button size="lg" onClick={report} disabled={busy || left === 0}>{busy && <Spinner />} Já paguei</Button>
          <p className="text-center text-[11.5px] text-muted-foreground">
            O sinal é devolvido se você cancelar com até {d.refund_hours}h de antecedência. Em caso de falta, não é devolvido.
          </p>
        </div>
      )}
    </section>
  );
}

function Notice({ tone, icon: Icon, title, children }: {
  tone: "ok" | "bad" | "muted"; icon: typeof CheckCircle2; title: string; children: React.ReactNode;
}) {
  return (
    <div className={cn("flex items-start gap-3 rounded-2xl p-4 text-[13.5px]",
      tone === "ok" ? "bg-emerald-50 text-emerald-900" : tone === "bad" ? "bg-red-50 text-red-900" : "surface")}>
      <Icon className={cn("mt-0.5 size-5 shrink-0", tone === "ok" ? "text-emerald-600" : tone === "bad" ? "text-red-600" : "text-muted-foreground")} />
      <div><p className="font-semibold">{title}</p><p className="mt-0.5 opacity-90">{children}</p></div>
    </div>
  );
}
