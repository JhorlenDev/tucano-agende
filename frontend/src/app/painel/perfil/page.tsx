"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Field } from "@/components/shared/field";
import { PasswordInput } from "@/components/shared/password-input";
import { PageHeader, Section } from "@/components/shared/page-header";
import { Spinner } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SESSION_KEY, useTenantSession } from "@/hooks/use-session";
import { api, errorMessage } from "@/lib/api";
import { phoneMask } from "@/lib/format";

export default function ProfilePage() {
  const { session } = useTenantSession();
  const qc = useQueryClient();
  const router = useRouter();
  const [name, setName] = useState(session.user.full_name);
  const [phone, setPhone] = useState(phoneMask(session.user.phone));
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  return (
    <div className="grid max-w-xl gap-4">
      <PageHeader title="Meu perfil" description={session.user.email} />
      <Section title="Dados pessoais">
        <div className="grid gap-3">
          <Field label="Nome" htmlFor="pf-name"><Input id="pf-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Telefone" htmlFor="pf-phone"><Input id="pf-phone" value={phone} onChange={(e) => setPhone(phoneMask(e.target.value))} /></Field>
          <Button className="justify-self-end" disabled={busy === "p"} onClick={async () => {
            setBusy("p");
            try { await api("/auth/me/", { method: "PATCH", body: { full_name: name, phone } }); await qc.invalidateQueries({ queryKey: SESSION_KEY }); toast.success("Perfil atualizado"); }
            catch (err) { toast.error(errorMessage(err)); } finally { setBusy(null); }
          }}>{busy === "p" && <Spinner />} Salvar</Button>
        </div>
      </Section>
      <Section title="Alterar senha" description="Você precisará entrar novamente depois.">
        <div className="grid gap-3">
          <Field label="Senha atual" htmlFor="pf-cur"><PasswordInput id="pf-cur" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></Field>
          <Field label="Nova senha" htmlFor="pf-new" hint="Mínimo de 8 caracteres"><PasswordInput id="pf-new" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
          <Button className="justify-self-end" disabled={busy === "s" || !current || next.length < 8} onClick={async () => {
            setBusy("s");
            try { await api("/auth/change-password/", { body: { current_password: current, new_password: next } }); toast.success("Senha alterada. Entre novamente."); qc.clear(); router.replace("/entrar"); }
            catch (err) { toast.error(errorMessage(err)); } finally { setBusy(null); }
          }}>{busy === "s" && <Spinner />} Alterar senha</Button>
        </div>
      </Section>
    </div>
  );
}
