"use client";

import { ChevronRight, Search, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useState } from "react";

import { CustomerFormDialog } from "@/components/shared/customer-form";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTenantSession } from "@/hooks/use-session";
import { dateOf, initials, money, phoneMask } from "@/lib/format";
import { useCustomers } from "@/lib/queries";

export default function CustomersPage() {
  const { can, tz, readOnly } = useTenantSession();
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const deferred = useDeferredValue(q);
  const { data, isLoading, error, refetch, isFetching } = useCustomers(deferred, page);
  const [createOpen, setCreateOpen] = useState(false);
  const showMoney = can("finance.view");

  return (
    <div>
      <PageHeader title="Clientes" description={data ? `${data.count} cliente(s)` : undefined}
        actions={can("customers.manage") && !readOnly && <Button onClick={() => setCreateOpen(true)}><UserPlus /> Novo cliente</Button>} />
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Buscar por nome ou telefone" className="pl-8" aria-label="Buscar clientes" />
      </div>
      {error ? <ErrorState error={error} onRetry={() => refetch()} /> : isLoading ? <ListSkeleton rows={6} /> : !data?.results.length ? (
        <EmptyState icon={Users} title={q ? "Nenhum cliente encontrado" : "Nenhum cliente ainda"} description={q ? "Tente outro nome ou telefone." : "Os clientes aparecem aqui ao agendar pela sua página ou pelo painel."} />
      ) : (
        <>
          <ul className={`divide-y rounded-xl border bg-card ${isFetching ? "opacity-70" : ""}`}>
            {data.results.map((c) => (
              <li key={c.id}>
                <Link href={`/painel/clientes/${c.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-muted/50">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground">{initials(c.name)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-medium">{c.name}</p>
                    <p className="truncate text-[12px] text-muted-foreground">
                      {phoneMask(c.phone)} · {c.visits ?? 0} atendimento(s)
                      {c.last_visit && <> · último {dateOf(c.last_visit, tz)}</>}
                    </p>
                  </div>
                  <div className="hidden text-right sm:block">
                    {showMoney && <p className="text-[13px] font-medium tabular">{money(c.total_spent ?? 0)}</p>}
                    {c.next_visit && <p className="text-[11px] text-primary">próximo {dateOf(c.next_visit, tz)}</p>}
                  </div>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
          {(data.next || data.previous) && (
            <div className="mt-3 flex justify-between">
              <Button variant="outline" size="sm" disabled={!data.previous} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
              <Button variant="outline" size="sm" disabled={!data.next} onClick={() => setPage((p) => p + 1)}>Próxima</Button>
            </div>
          )}
        </>
      )}
      <CustomerFormDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}
