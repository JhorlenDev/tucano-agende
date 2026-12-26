"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, ImagePlus, Star, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Section } from "@/components/shared/page-header";
import { EmptyState, ErrorState, ListSkeleton, Spinner } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

type Photo = { id: string; image: string; caption: string; professional_name: string | null };
type Review = {
  id: string; rating: number; comment: string; is_published: boolean; customer_name: string; appointment_code: string;
  professional_name: string; services: string[]; created_at: string;
};
const MAX_PHOTOS = 30;

export function PortfolioManager({ readOnly }: { readOnly?: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["portfolio"], queryFn: () => api<Photo[]>("/portfolio/") });
  const fileRef = useRef<HTMLInputElement>(null);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["portfolio"] });

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("image", file);
        if (caption.trim()) fd.append("caption", caption.trim());
        await api("/portfolio/", { body: fd });
      }
      setCaption("");
      toast.success(files.length > 1 ? "Fotos adicionadas" : "Foto adicionada");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
      refresh();
    }
  };

  const remove = async (p: Photo) => {
    try {
      await api(`/portfolio/${p.id}/`, { method: "DELETE" });
      toast.success("Foto removida");
      refresh();
    } catch (err) { toast.error(errorMessage(err)); }
  };

  const count = q.data?.length ?? 0;
  return (
    <Section title="Portfólio" description={`Fotos dos seus trabalhos na página pública (até ${MAX_PHOTOS}).`}>
      {!readOnly && (
        <div className="mb-4 flex flex-wrap gap-2">
          <Input value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={140} placeholder="Legenda (opcional)"
            aria-label="Legenda da foto" className="min-w-0 flex-1 basis-48" />
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => upload(e.target.files)} />
          <Button disabled={busy || count >= MAX_PHOTOS} onClick={() => fileRef.current?.click()}>
            {busy ? <Spinner /> : <ImagePlus />} Adicionar fotos
          </Button>
        </div>
      )}
      {q.isLoading ? <ListSkeleton rows={2} /> : q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !count ? (
        <EmptyState icon={ImagePlus} title="Nenhuma foto ainda" description="A aba Portfólio aparece na sua página quando houver fotos." />
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {q.data!.map((p) => (
            <li key={p.id} className="group relative aspect-square overflow-hidden rounded-xl bg-muted">
              <img src={p.image} alt={p.caption} className="size-full object-cover" />
              {p.caption && <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/60 to-transparent px-2 pt-5 pb-1.5 text-[11px] text-white">{p.caption}</span>}
              {!readOnly && (
                <Button size="icon-sm" variant="secondary" aria-label="Remover foto" onClick={() => remove(p)}
                  className="absolute top-1.5 right-1.5 bg-white/90 text-destructive shadow hover:bg-white"><Trash2 /></Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function ReviewsManager({ readOnly }: { readOnly?: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["reviews"], queryFn: () => api<{ results: Review[]; count: number }>("/reviews/") });
  const toggle = async (r: Review) => {
    try {
      await api(`/reviews/${r.id}/`, { method: "PATCH", body: { is_published: !r.is_published } });
      toast.success(r.is_published ? "Avaliação ocultada da página" : "Avaliação publicada");
      qc.invalidateQueries({ queryKey: ["reviews"] });
    } catch (err) { toast.error(errorMessage(err)); }
  };
  return (
    <Section title="Avaliações" description="Feitas pelos clientes depois de um atendimento finalizado. Você pode ocultar, mas não editar.">
      {q.isLoading ? <ListSkeleton rows={3} /> : q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !q.data?.results.length ? (
        <EmptyState icon={Star} title="Nenhuma avaliação ainda" description="O cliente pode avaliar pela página do agendamento depois de finalizado." />
      ) : (
        <ul className="-mx-4 divide-y divide-foreground/5">
          {q.data.results.map((r) => (
            <li key={r.id} className={cn("flex items-start gap-3 px-4 py-3", !r.is_published && "opacity-55")}>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 text-[13.5px]">
                  <span className="font-semibold">{r.customer_name}</span>
                  <span className="inline-flex items-center gap-0.5 text-beak-foreground" aria-label={`${r.rating} de 5 estrelas`}>
                    {Array.from({ length: r.rating }, (_, i) => <Star key={i} aria-hidden className="size-3 fill-beak text-beak" />)}
                  </span>
                  {!r.is_published && <span className="rounded bg-muted px-1.5 text-[10.5px]">oculta</span>}
                </p>
                <p className="truncate text-[11.5px] text-muted-foreground">{r.services.join(" + ")} · {r.professional_name} · #{r.appointment_code}</p>
                {r.comment && <p className="mt-1 text-[13px] text-foreground/85">{r.comment}</p>}
              </div>
              {!readOnly && (
                <Button size="sm" variant="ghost" onClick={() => toggle(r)}>
                  {r.is_published ? <><EyeOff /> Ocultar</> : <><Eye /> Publicar</>}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
