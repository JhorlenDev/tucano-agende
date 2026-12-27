"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Field } from "@/components/shared/field";
import { PasswordInput } from "@/components/shared/password-input";
import { Spinner } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SESSION_KEY } from "@/hooks/use-session";
import { api, errorMessage } from "@/lib/api";
import type { Session } from "@/lib/types";

const schema = z.object({
  email: z.email("Informe um e-mail válido"),
  password: z.string().min(1, "Informe sua senha"),
});

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      await api("/auth/login/", { body: values });
      const session = await api<Session>("/auth/me/");
      qc.setQueryData(SESSION_KEY, session);
      const next = params.get("next");
      if (next && next.startsWith("/") && !next.startsWith("//")) router.replace(next);
      else if (session.active) router.replace("/painel");
      else if (session.user.is_platform_admin) router.replace("/plataforma");
      else router.replace("/onboarding");
    } catch (err) {
      setError(errorMessage(err));
    }
  });

  return (
    <form onSubmit={onSubmit} className="grid gap-4 [&_input:not([type=checkbox])]:h-11" noValidate>
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Que bom te ver</h1>
        <p className="mt-1 text-[14px] text-muted-foreground">Entre para acessar a agenda do seu negócio.</p>
      </div>
      {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-[13px] text-destructive">{error}</p>}
      <Field label="E-mail" htmlFor="email" error={formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" inputMode="email" {...register("email")} aria-invalid={!!formState.errors.email} />
      </Field>
      <Field label="Senha" htmlFor="password" error={formState.errors.password?.message}>
        <PasswordInput id="password" autoComplete="current-password" {...register("password")} aria-invalid={!!formState.errors.password} />
      </Field>
      <Button type="submit" size="lg" className="mt-1 h-11 rounded-xl text-[15px]" disabled={formState.isSubmitting}>
        {formState.isSubmitting && <Spinner />} Entrar
      </Button>
      <p className="border-t pt-4 text-center text-[13px] text-muted-foreground">
        Ainda não tem conta? <Link href="/criar-conta" className="font-medium text-primary hover:underline">Criar conta grátis</Link>
      </p>
    </form>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
