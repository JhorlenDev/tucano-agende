"use client";

import { CalendarClock, ChevronRight, Search, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useState } from "react";

import { CustomerFormDialog } from "@/components/shared/customer-form";
import { PageHeader } from "@/components/shared/page-header";
import { Chip, NameAvatar } from "@/components/shared/visual";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTenantSession } from "@/hooks/use-session";
import { dateOf, money, phoneMask } from "@/lib/format";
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
          <ul className={`grid gap-2 ${isFetching ? "opacity-70" : ""}`}>
            {data.results.map((c) => (
              <li key={c.id}>
                <Link href={`/painel/clientes/${c.id}`} className="surface flex items-center gap-3 p-3 transition-transform active:scale-[0.99]">
                  <NameAvatar name={c.name} className="size-11 text-[14px]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{c.name}</p>
                    <p className="truncate text-[12.5px] text-muted-foreground">
                      {phoneMask(c.phone)}{c.last_visit && <> · última {dateOf(c.last_visit, tz).slice(0, 5)}</>}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Chip>{c.visits ?? 0} {(c.visits ?? 0) === 1 ? "visita" : "visitas"}</Chip>
                      {c.next_visit && <Chip tone="primary" icon={CalendarClock}>próxima {dateOf(c.next_visit, tz).slice(0, 5)}</Chip>}
                    </p>
                  </div>
                  {showMoney && <span className="hidden text-[14px] font-semibold tabular sm:block">{money(c.total_spent ?? 0)}</span>}
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" />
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
