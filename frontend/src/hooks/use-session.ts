"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback } from "react";

import { api, ApiError } from "@/lib/api";
import type { Session } from "@/lib/types";

export const SESSION_KEY = ["session"] as const;

export function useSession() {
  return useQuery({
    queryKey: SESSION_KEY,
    queryFn: async () => {
      try {
        return await api<Session>("/auth/me/");
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) return null;
        throw err;
      }
    },
    staleTime: 60_000,
  });
}

/** Sessão garantida dentro do painel (o layout só renderiza filhos com tenant ativo). */
export function useTenantSession() {
  const { data } = useSession();
  const active = data?.active;
  const can = useCallback((perm: string) => !!active?.permissions.includes(perm), [active]);
  const feature = useCallback((key: string) => !!active?.subscription?.features[key], [active]);
  return {
    session: data!,
    active: active!,
    tenant: active?.tenant,
    tz: active?.tenant.timezone ?? "America/Sao_Paulo",
    role: active?.role,
    can,
    feature,
    readOnly: !!active?.subscription?.read_only,
  };
}

export function useLogout() {
  const qc = useQueryClient();
  const router = useRouter();
  return async () => {
    await api("/auth/logout/", { method: "POST" }).catch(() => undefined);
    window.localStorage.removeItem("ta.tenant");
    qc.clear();
    router.replace("/entrar");
  };
}
