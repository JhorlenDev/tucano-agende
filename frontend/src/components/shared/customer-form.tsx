"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError, errorMessage } from "@/lib/api";
import { phoneMask } from "@/lib/format";
import type { Customer } from "@/lib/types";

import { Field } from "./field";
import { ResponsiveDialog } from "./responsive-dialog";
import { Spinner } from "./states";

const schema = z.object({
  name: z.string().trim().min(2, "Informe o nome"),
  phone: z.string().refine((v) => v.replace(/\D/g, "").length >= 10, "Telefone com DDD"),
  email: z.union([z.email("E-mail inválido"), z.literal("")]),
  birthday: z.string().optional(),
  notes: z.string().max(2000).optional(),
});
type Values = z.infer<typeof schema>;

export function CustomerFormDialog({ open, onOpenChange, customer, onSaved }: {
  open: boolean; onOpenChange: (o: boolean) => void; customer?: Customer | null; onSaved?: (c: Customer) => void;
}) {
  const qc = useQueryClient();
  const form = useForm<Values>({ resolver: zodResolver(schema) });
  useEffect(() => {
    if (open) form.reset({ name: customer?.name ?? "", phone: phoneMask(customer?.phone ?? ""), email: customer?.email ?? "", birthday: customer?.birthday ?? "", notes: customer?.notes ?? "" });
  }, [open, customer, form]);

  const submit = form.handleSubmit(async (values) => {
    try {
      const body = { ...values, birthday: values.birthday || null };
      const saved = customer
        ? await api<Customer>(`/customers/${customer.id}/`, { method: "PATCH", body })
        : await api<Customer>("/customers/", { body });
      toast.success(customer ? "Cliente atualizado" : "Cliente cadastrado");
      await qc.invalidateQueries({ queryKey: ["customers"] });
      await qc.invalidateQueries({ queryKey: ["customer"] });
      onSaved?.(saved);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === "validation_error") {
        for (const [k, v] of Object.entries(err.fieldErrors)) form.setError(k as keyof Values, { message: v });
      } else toast.error(errorMessage(err));
    }
  });
  const e = form.formState.errors;

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={customer ? "Editar cliente" : "Novo cliente"}>
      <form onSubmit={submit} className="grid gap-3" noValidate>
        <Field label="Nome" htmlFor="c-name" error={e.name?.message}><Input id="c-name" {...form.register("name")} aria-invalid={!!e.name} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Telefone" htmlFor="c-phone" error={e.phone?.message}>
            <Controller control={form.control} name="phone" render={({ field }) => (
              <Input id="c-phone" inputMode="tel" value={field.value ?? ""} onChange={(ev) => field.onChange(phoneMask(ev.target.value))} aria-invalid={!!e.phone} />
            )} />
          </Field>
          <Field label="Aniversário" htmlFor="c-bday" optional><Input id="c-bday" type="date" {...form.register("birthday")} /></Field>
        </div>
        <Field label="E-mail" htmlFor="c-email" error={e.email?.message} optional><Input id="c-email" type="email" {...form.register("email")} /></Field>
        <Field label="Observações" htmlFor="c-notes" optional><Textarea id="c-notes" rows={3} {...form.register("notes")} placeholder="Preferências, alergias, etc." /></Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting && <Spinner />} Salvar</Button>
        </div>
      </form>
    </ResponsiveDialog>
  );
}
