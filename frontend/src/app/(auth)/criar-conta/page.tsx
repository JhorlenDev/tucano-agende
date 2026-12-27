"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

import { Field } from "@/components/shared/field";
import { PasswordInput } from "@/components/shared/password-input";
import { Spinner } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SESSION_KEY } from "@/hooks/use-session";
import { api, ApiError, errorMessage } from "@/lib/api";
import { phoneMask } from "@/lib/format";

const schema = z.object({
  full_name: z.string().trim().min(3, "Informe seu nome completo"),
  email: z.email("Informe um e-mail válido"),
  phone: z.string().optional(),
  password: z.string().min(8, "Mínimo de 8 caracteres").regex(/\D/, "Use letras ou símbolos além de números"),
  accept_terms: z.boolean().refine((v) => v, "É necessário aceitar os termos"),
});
type Values = z.infer<typeof schema>;

export default function RegisterPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState, setError: setFieldError, control } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { accept_terms: false },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      await api("/auth/register/", { body: values });
      await qc.invalidateQueries({ queryKey: SESSION_KEY });
      router.replace("/onboarding");
    } catch (err) {
      if (err instanceof ApiError && err.code === "validation_error") {
        for (const [k, v] of Object.entries(err.fieldErrors)) {
          if (k in schema.shape) setFieldError(k as keyof Values, { message: v });
          else setError(v);
        }
      } else setError(errorMessage(err));
    }
  });

  return (
    <form onSubmit={onSubmit} className="grid gap-4 [&_input:not([type=checkbox])]:h-11" noValidate>
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Crie sua conta</h1>
        <p className="mt-1 text-[14px] text-muted-foreground">14 dias grátis, sem cartão de crédito.</p>
      </div>
      {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-[13px] text-destructive">{error}</p>}
      <Field label="Seu nome" htmlFor="full_name" error={formState.errors.full_name?.message}>
        <Input id="full_name" autoComplete="name" {...register("full_name")} aria-invalid={!!formState.errors.full_name} />
      </Field>
      <Field label="E-mail" htmlFor="email" error={formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" inputMode="email" {...register("email")} aria-invalid={!!formState.errors.email} />
      </Field>
      <Field label="Celular / WhatsApp" htmlFor="phone" optional>
        <Controller control={control} name="phone" render={({ field }) => (
          <Input id="phone" inputMode="tel" autoComplete="tel" placeholder="(11) 99999-9999" value={field.value ?? ""}
            onChange={(e) => field.onChange(phoneMask(e.target.value))} />
        )} />
      </Field>
      <Field label="Senha" htmlFor="password" error={formState.errors.password?.message} hint="Mínimo de 8 caracteres.">
        <PasswordInput id="password" autoComplete="new-password" {...register("password")} aria-invalid={!!formState.errors.password} />
      </Field>
      <Controller control={control} name="accept_terms" render={({ field, fieldState }) => (
        <div>
          <label className="flex items-start gap-2 text-[13px] text-muted-foreground">
            <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(!!v)} className="mt-0.5" aria-invalid={!!fieldState.error} />
            <span>Li e aceito os <Link href="/termos" target="_blank" className="text-primary underline">termos de uso</Link> e a{" "}
              <Link href="/privacidade" target="_blank" className="text-primary underline">política de privacidade</Link>.</span>
          </label>
          {fieldState.error && <p role="alert" className="mt-1 text-xs text-destructive">{fieldState.error.message}</p>}
        </div>
      )} />
      <Button type="submit" size="lg" className="mt-1 h-11 rounded-xl text-[15px]" disabled={formState.isSubmitting}>
        {formState.isSubmitting && <Spinner />} Criar conta
      </Button>
      <p className="border-t pt-4 text-center text-[13px] text-muted-foreground">
        Já tem conta? <Link href="/entrar" className="font-medium text-primary hover:underline">Entrar</Link>
      </p>
    </form>
  );
}
