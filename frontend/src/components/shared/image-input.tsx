"use client";

import { ImagePlus, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";

/** Seleção de imagem com pré-visualização. Validação final é feita no backend. */
export function ImageInput({ value, onChange, label = "Imagem", className, round }: {
  value: string | null; onChange: (file: File | null | "remove") => void; label?: string; className?: string; round?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(value);
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    // Novo valor vindo do servidor: atualiza a pré-visualização (ajuste de estado durante o render).
    setPrevValue(value);
    setPreview(value);
  }
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <button type="button" onClick={() => ref.current?.click()} aria-label={label}
        className={cn("relative grid size-16 shrink-0 place-items-center overflow-hidden border border-dashed bg-muted/50 text-muted-foreground hover:bg-muted", round ? "rounded-full" : "rounded-xl")}>
        {preview ? <img src={preview} alt="" className="size-full object-cover" /> : <ImagePlus className="size-5" />}
      </button>
      <div className="text-[12px] text-muted-foreground">
        <p>{label} · JPG, PNG ou WEBP até 3 MB</p>
        {preview && (
          <button type="button" className="mt-1 inline-flex items-center gap-1 text-destructive hover:underline" onClick={() => { setPreview(null); onChange("remove"); }}>
            <X className="size-3" /> Remover
          </button>
        )}
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          if (f.size > 3 * 1024 * 1024) { toast.error("A imagem deve ter no máximo 3 MB."); return; }
          setPreview(URL.createObjectURL(f));
          onChange(f);
          e.target.value = "";
        }} />
    </div>
  );
}
