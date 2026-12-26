"use client";

import { ListSkeleton } from "@/components/shared/states";
import type { AvailabilityResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

export function SlotPicker({ data, loading, value, onChange }: {
  data?: AvailabilityResponse; loading?: boolean; value: string | null; onChange: (start: string, professionalIds: string[]) => void;
}) {
  if (loading) return <ListSkeleton rows={2} />;
  if (!data) return null;
  if (!data.slots.length) {
    return <p className="rounded-2xl bg-card px-3 py-5 text-center text-[13px] text-muted-foreground ring-1 ring-foreground/5">Nenhum horário livre nesta data.</p>;
  }
  return (
    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6" role="listbox" aria-label="Horários disponíveis">
      {data.slots.map((s) => (
        <button
          key={s.start}
          type="button"
          role="option"
          aria-selected={value === s.start}
          onClick={() => onChange(s.start, s.professional_ids)}
          className={cn(
            "h-10 rounded-xl bg-card text-[13.5px] font-semibold tabular shadow-[0_1px_2px_oklch(0.2_0.02_165/0.06)] ring-1 ring-foreground/5 transition-colors hover:text-primary hover:ring-primary/40",
            value === s.start && "bg-primary text-primary-foreground shadow-md ring-primary hover:text-primary-foreground",
          )}
        >
          {s.time}
        </button>
      ))}
    </div>
  );
}
