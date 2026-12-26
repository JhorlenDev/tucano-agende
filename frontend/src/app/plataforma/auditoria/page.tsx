"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useState } from "react";

import { PageHeader } from "@/components/shared/page-header";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, type Paginated } from "@/lib/api";
import { fmt } from "@/lib/format";
import type { AuditLog } from "@/lib/types";

export default function AuditPage() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["platform", "audit", search, page],
    queryFn: () => api<Paginated<AuditLog>>("/platform/audit/", { query: { search, page } }),
    placeholderData: keepPreviousData,
  });
  return (
    <div>
      <PageHeader title="Auditoria" description="Ações sensíveis registradas em toda a plataforma." />
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Ação, empresa ou e-mail" className="pl-8" aria-label="Buscar na auditoria" />
      </div>
      {q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !q.data ? <ListSkeleton rows={6} /> : !q.data.results.length ? <EmptyState title="Nenhum registro" /> : (
        <>
          <ul className="divide-y rounded-xl border bg-card text-[12.5px]">
            {q.data.results.map((a) => (
              <li key={a.id}>
                <button type="button" className="flex w-full items-start gap-3 px-3 py-2 text-left hover:bg-muted/50" onClick={() => setOpen(open === a.id ? null : a.id)} aria-expanded={open === a.id}>
                  <span className="w-28 shrink-0 text-muted-foreground tabular">{fmt(a.created_at, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
                  <span className="min-w-0 flex-1">
                    <span className="font-mono text-[12px]">{a.action}</span>
                    <span className="block truncate text-muted-foreground">{a.actor_email ?? "sistema"}{a.tenant_name && ` · ${a.tenant_name}`}</span>
                    {a.justification && <span className="block text-amber-800">Justificativa: {a.justification}</span>}
                  </span>
                </button>
                {open === a.id && (
                  <pre className="mx-3 mb-2 overflow-x-auto rounded-lg bg-muted p-2 text-[11px]">{JSON.stringify({ entidade: `${a.entity_type} ${a.entity_id}`, ip: a.ip_address, dados: a.data }, null, 2)}</pre>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="outline" size="sm" disabled={!q.data.previous} onClick={() => setPage(page - 1)}>Anterior</Button>
            <Button variant="outline" size="sm" disabled={!q.data.next} onClick={() => setPage(page + 1)}>Próxima</Button>
          </div>
        </>
      )}
    </div>
  );
}
