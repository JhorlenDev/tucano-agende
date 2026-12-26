import "server-only";

import type { PublicTenant } from "@/components/public/types";

const BACKEND = process.env.BACKEND_INTERNAL_URL ?? "http://localhost:8010";

/** Busca dados públicos no servidor (metadados de compartilhamento). Falhas retornam null. */
export async function fetchPublicTenant(slug: string): Promise<PublicTenant | null> {
  if (!/^[a-z0-9-]{3,60}$/.test(slug)) return null;
  try {
    const res = await fetch(`${BACKEND}/api/v1/public/${slug}/`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(3000) });
    return res.ok ? ((await res.json()) as PublicTenant) : null;
  } catch {
    return null;
  }
}

export type PublicPlan = {
  id: string; name: string; slug: string; description: string; price_monthly: string; max_professionals: number;
  feature_labels: string[]; trial_days: number;
};

export async function fetchPlans(): Promise<PublicPlan[] | null> {
  try {
    const res = await fetch(`${BACKEND}/api/v1/plans/`, { next: { revalidate: 600 }, signal: AbortSignal.timeout(3000) });
    return res.ok ? ((await res.json()) as PublicPlan[]) : null;
  } catch {
    return null;
  }
}
