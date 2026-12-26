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
    return <p className="rounded-lg bg-muted px-3 py-3 text-center text-[13px] text-muted-foreground">Nenhum horário livre nesta data.</p>;
  }
  return (
    <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6" role="listbox" aria-label="Horários disponíveis">
      {data.slots.map((s) => (
        <button
          key={s.start}
          type="button"
          role="option"
          aria-selected={value === s.start}
          onClick={() => onChange(s.start, s.professional_ids)}
          className={cn(
            "h-8 rounded-lg border text-[13px] font-medium tabular transition-colors hover:border-primary hover:text-primary",
            value === s.start && "border-primary bg-primary text-primary-foreground hover:text-primary-foreground",
          )}
        >
          {s.time}
        </button>
      ))}
    </div>
  );
}
