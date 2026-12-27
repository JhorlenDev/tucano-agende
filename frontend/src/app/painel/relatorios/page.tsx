"use client";

import { useQuery } from "@tanstack/react-query";
import { FileDown, FileSpreadsheet, Lock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { NativeSelect } from "@/components/shared/field";
import { PageHeader } from "@/components/shared/page-header";
import { PeriodPicker, usePeriod } from "@/components/shared/period";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { useTenantSession } from "@/hooks/use-session";
import { api, download, errorMessage } from "@/lib/api";
import { useProfessionals } from "@/lib/queries";
import { ScrollRow } from "@/components/shared/scroll-row";
import { cn } from "@/lib/utils";

const REPORTS: { key: string; label: string; finance?: boolean }[] = [
  { key: "appointments", label: "Atendimentos por período" },
  { key: "top-services", label: "Serviços mais realizados" },
  { key: "revenue-by-professional", label: "Receita por profissional", finance: true },
  { key: "revenue-by-service", label: "Receita por serviço", finance: true },
  { key: "peak-hours", label: "Horários mais procurados" },
  { key: "occupancy", label: "Taxa de ocupação" },
  { key: "no-shows", label: "Ausências" },
  { key: "cancellations", label: "Cancelamentos" },
  { key: "recurring-customers", label: "Clientes recorrentes" },
  { key: "commissions", label: "Comissões", finance: true },
  { key: "payments", label: "Formas de pagamento", finance: true },
];

type Report = { title: string; columns: string[]; rows: (string | number)[][]; period: string; summary?: Record<string, number> };

export default function ReportsPage() {
  const { tz, can, feature } = useTenantSession();
  const { period, setPeriod, presets } = usePeriod(tz, "30d");
  const [report, setReport] = useState("appointments");
  const [prof, setProf] = useState("");
  const { data: professionals } = useProfessionals();
  const enabled = feature("reports");
  const available = REPORTS.filter((r) => !r.finance || can("finance.view"));
  const query = { date_from: period.from, date_to: period.to, professional: prof || undefined };
  const data = useQuery({ queryKey: ["report", report, query], queryFn: () => api<Report>(`/reports/${report}/`, { query }), enabled });

  if (!enabled) {
    return (
      <div>
        <PageHeader title="Relatórios" />
        <EmptyState icon={Lock} title="Relatórios não incluídos no seu plano" description="Faça upgrade para o plano Profissional ou Empresarial para acessar relatórios completos e exportações."
          action={can("subscription.manage") && <Button size="sm" render={<Link href="/painel/assinatura" />}>Ver planos</Button>} />
      </div>
    );
  }

  const exportAs = async (fmt: "csv" | "pdf") => {
    try { await download(`/reports/${report}/`, { ...query, export: fmt }, `${report}.${fmt}`); }
    catch (err) { toast.error(errorMessage(err)); }
  };

  return (
    <div className="grid gap-4">
      <PageHeader title="Relatórios" actions={feature("exports") && (
        <>
          <Button variant="outline" size="sm" onClick={() => exportAs("csv")}><FileSpreadsheet /> CSV</Button>
          <Button variant="outline" size="sm" onClick={() => exportAs("pdf")}><FileDown /> PDF</Button>
        </>
      )} />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[220px_1fr]">
        <div className="lg:hidden">
          <div className="-mx-4 min-w-0">
            <ScrollRow label="Relatórios" className="gap-2 px-4 py-1">
              {available.map((r) => (
                <button key={r.key} type="button" onClick={() => setReport(r.key)} aria-current={report === r.key ? "page" : undefined}
                  className={cn("inline-flex h-9 shrink-0 items-center rounded-full bg-card px-3.5 text-[13px] font-medium whitespace-nowrap shadow-[0_1px_2px_oklch(0.2_0.02_165/0.06)] ring-1 ring-foreground/5 transition-colors",
                    report === r.key ? "bg-primary text-primary-foreground ring-primary" : "text-foreground/80")}>
                  {r.label}
                </button>
              ))}
            </ScrollRow>
          </div>
        </div>
        <nav aria-label="Relatórios" className="hidden flex-col gap-1 lg:flex">
          {available.map((r) => (
            <button key={r.key} onClick={() => setReport(r.key)} aria-current={report === r.key ? "page" : undefined}
              className={cn("rounded-xl px-3 py-2 text-left text-[13.5px] hover:bg-muted", report === r.key && "bg-card font-semibold shadow-[0_1px_2px_oklch(0.2_0.02_165/0.06)] ring-1 ring-foreground/5")}>
              {r.label}
            </button>
          ))}
        </nav>
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <PeriodPicker period={period} onChange={setPeriod} presets={presets} />
            {can("agenda.view_all") && (
              <NativeSelect value={prof} onChange={(e) => setProf(e.target.value)} className="w-auto" aria-label="Profissional">
                <option value="">Todos os profissionais</option>
                {(professionals ?? []).map((p) => <option key={p.id} value={p.id}>{p.public_name}</option>)}
              </NativeSelect>
            )}
          </div>
          {data.error ? <ErrorState error={data.error} onRetry={() => data.refetch()} /> : !data.data ? <ListSkeleton /> : (
            <div className="overflow-hidden surface">
              <div className="border-b px-3 py-2">
                <p className="text-sm font-semibold">{data.data.title}</p>
                <p className="text-[11.5px] text-muted-foreground">{data.data.period} · {data.data.rows.length} linha(s)</p>
              </div>
              {!data.data.rows.length ? <p className="px-3 py-8 text-center text-[13px] text-muted-foreground">Sem dados no período.</p> : (
                <div className="max-h-[60vh] overflow-auto">
                  <table className="w-full text-[12.5px]">
                    <thead className="sticky top-0 bg-muted/80 backdrop-blur">
                      <tr>{data.data.columns.map((c, i) => <th key={c} className={cn("px-3 py-1.5 text-left font-medium whitespace-nowrap text-muted-foreground", i > 0 && "text-right")}>{c}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y">
                      {data.data.rows.map((row, i) => (
                        <tr key={i} className="hover:bg-muted/40">
                          {row.map((cell, j) => <td key={j} className={cn("px-3 py-1.5 whitespace-nowrap", j > 0 && "text-right tabular")}>{String(cell)}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
