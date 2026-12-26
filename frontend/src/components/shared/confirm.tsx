"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

import { ResponsiveDialog } from "./responsive-dialog";
import { Spinner } from "./states";

/** Confirmação com motivo opcional/obrigatório. */
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel = "Confirmar", destructive,
  reason, reasonRequired, reasonPlaceholder, onConfirm }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; confirmLabel?: string;
  destructive?: boolean; reason?: boolean; reasonRequired?: boolean; reasonPlaceholder?: string;
  onConfirm: (reason: string) => Promise<unknown> | void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <ResponsiveDialog open={open} onOpenChange={(o) => { if (!o) setText(""); onOpenChange(o); }} title={title} description={description}>
      <div className="grid gap-3">
        {reason && (
          <Textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={300}
            placeholder={reasonPlaceholder ?? "Motivo (opcional)"} aria-label="Motivo" />
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Voltar</Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={busy || (reasonRequired && text.trim().length < 3)}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm(text.trim());
                setText("");
                onOpenChange(false);
              } catch {
                /* o chamador exibe o erro; o diálogo permanece aberto */
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy && <Spinner />} {confirmLabel}
          </Button>
        </div>
      </div>
    </ResponsiveDialog>
  );
}
