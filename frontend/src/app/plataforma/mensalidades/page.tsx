"use client";

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useState } from "react";

import { InvoiceRow } from "@/components/platform/invoice-row";
import { NativeSelect } from "@/components/shared/field";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, type Paginated } from "@/lib/api";
import type { Invoice } from "@/lib/types";


export default function InvoicesPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState("pending");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["platform", "invoices", "all", status, search, page],
    queryFn: () => api<Paginated<Invoice>>("/platform/invoices/", { query: { status, search, page } }),
    placeholderData: keepPreviousData,
  });
  return (
    <div>
      <PageHeader title="Mensalidades" description="Cobranças das assinaturas. Pagamentos são registrados manualmente até a integração com um gateway." />
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Empresa" className="pl-8" aria-label="Buscar por empresa" />
        </div>
        <NativeSelect value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="w-36" aria-label="Status">
          <option value="pending">Pendentes</option><option value="paid">Pagas</option><option value="void">Canceladas</option><option value="">Todas</option>
        </NativeSelect>
      </div>
      {q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !q.data ? <ListSkeleton rows={5} /> : !q.data.results.length ? (
        <EmptyState title="Nenhuma mensalidade" description="Lance mensalidades pela ficha da empresa." />
      ) : (
        <>
          <ul className="divide-y rounded-xl border bg-card px-3 text-[12.5px]">
            {q.data.results.map((i) => <InvoiceRow key={i.id} invoice={i} showTenant onChange={() => qc.invalidateQueries({ queryKey: ["platform"] })} />)}
          </ul>
          {(q.data.next || q.data.previous) && (
            <div className="mt-3 flex justify-end gap-2">
              <Button variant="outline" size="sm" disabled={!q.data.previous} onClick={() => setPage(page - 1)}>Anterior</Button>
              <Button variant="outline" size="sm" disabled={!q.data.next} onClick={() => setPage(page + 1)}>Próxima</Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
