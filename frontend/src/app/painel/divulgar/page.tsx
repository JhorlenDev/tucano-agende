"use client";

import { CalendarClock, Copy, Download, ExternalLink, Link2, Scissors, Share2, Smartphone, Square } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { ChipTabs } from "@/components/shared/settings-ui";
import { Spinner } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { useTenantSession } from "@/hooks/use-session";
import { cn } from "@/lib/utils";

type Kind = "link" | "horarios" | "servicos";
type Format = "story" | "post";

const KINDS: { value: Kind; label: string; icon: typeof Link2 }[] = [
  { value: "link", label: "Agende aqui", icon: Link2 },
  { value: "horarios", label: "Horários livres", icon: CalendarClock },
  { value: "servicos", label: "Serviços e preços", icon: Scissors },
];

const CAPTION: Record<Kind, (name: string, url: string) => string> = {
  link: (n, u) => `Agora dá para agendar seu horário na ${n} pelo celular, a qualquer hora! 📅\n\nEscolha o serviço, o profissional e o horário:\n${u}`,
  horarios: (n, u) => `Ainda tem horário livre esta semana na ${n}! ⏰\n\nGaranta o seu pelo link:\n${u}`,
  servicos: (n, u) => `Confira nossos serviços e preços na ${n} ✂️\n\nAgende direto pelo link:\n${u}`,
};

export default function DivulgarPage() {
  const { tenant } = useTenantSession();
  const [kind, setKind] = useState<Kind>("link");
  const [format, setFormat] = useState<Format>("story");
  const [origin, setOrigin] = useState("");
  const [loaded, setLoaded] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [nonce] = useState(() => Date.now());

  // O link usa o endereço por onde o painel foi aberto (o mesmo que o cliente vai usar).
  useEffect(() => setOrigin(window.location.origin), []);

  const slug = tenant?.slug ?? "";
  const url = origin && slug ? `${origin}/agendar/${slug}` : "";
  const src = slug ? `/agendar/${slug}/arte?tipo=${kind}&formato=${format}&v=${nonce}` : "";
  const caption = useMemo(() => (url && tenant ? CAPTION[kind](tenant.name, url) : ""), [kind, url, tenant]);
  const fileName = `${slug}-${kind}-${format}.png`;

  const copy = async (text: string, msg: string) => {
    try { await navigator.clipboard.writeText(text); toast.success(msg); } catch { toast.error("Não foi possível copiar."); }
  };

  const shareImage = async () => {
    setBusy(true);
    try {
      const blob = await fetch(src).then((r) => { if (!r.ok) throw new Error(); return r.blob(); });
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: caption });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = fileName;
        a.click();
        URL.revokeObjectURL(a.href);
        await navigator.clipboard?.writeText(caption).catch(() => {});
        toast.success("Imagem baixada e texto copiado. É só postar!");
      }
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") toast.error("Não foi possível gerar a imagem agora.");
    } finally {
      setBusy(false);
    }
  };

  const shareLink = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: tenant?.name, text: caption.replace(url, "").trim(), url }); } catch { /* cancelado */ }
    } else copy(url, "Link copiado");
  };

  return (
    <div className="grid grid-cols-1 gap-5">
      <PageHeader title="Divulgar" description="Artes prontas para o Instagram e o WhatsApp, com seu logo, link e QR code." />

      <section className="surface p-4">
        <p className="text-[12px] font-medium text-muted-foreground">Seu link de agendamento</p>
        <p className="mt-1 truncate font-mono text-[13.5px] font-medium" title={url}>{url || "…"}</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Button variant="outline" size="sm" onClick={() => copy(url, "Link copiado")} disabled={!url}><Copy /> Copiar</Button>
          <Button variant="outline" size="sm" onClick={shareLink} disabled={!url}><Share2 /> Enviar</Button>
          <Button variant="outline" size="sm" render={<a href={url || "#"} target="_blank" rel="noreferrer" />}><ExternalLink /> Abrir</Button>
        </div>
        <p className="mt-3 text-[12px] text-muted-foreground">
          Ao colar o link no WhatsApp ou no Instagram, aparece um cartão com o nome e o logo do seu negócio.
        </p>
      </section>

      <section className="grid gap-3">
        <h2 className="px-1 font-heading text-[18px] font-bold tracking-[-0.01em]">Arte para postar</h2>
        <ChipTabs label="Modelo da arte" items={KINDS} value={kind} onChange={(v) => { setKind(v); setLoaded(null); }} />
        <div className="flex gap-2" role="radiogroup" aria-label="Formato">
          {([["story", "Story", Smartphone], ["post", "Post", Square]] as const).map(([v, label, Icon]) => (
            <button key={v} type="button" role="radio" aria-checked={format === v} onClick={() => { setFormat(v); setLoaded(null); }}
              className={cn("inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl text-[13px] font-medium transition-colors sm:flex-none sm:px-5",
                format === v ? "bg-foreground text-background" : "surface text-muted-foreground hover:text-foreground")}>
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>

        <div role="tabpanel" className="grid gap-4 md:grid-cols-[minmax(0,320px)_1fr] md:items-start">
          <div className={cn("relative mx-auto w-full overflow-hidden rounded-2xl bg-muted shadow-sm", format === "story" ? "aspect-[9/16] max-w-[280px]" : "aspect-square max-w-[340px]")}>
            {src && (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={src} src={src} alt={`Prévia da arte: ${KINDS.find((k) => k.value === kind)?.label}`} onLoad={() => setLoaded(src)}
                className={cn("size-full object-cover transition-opacity", loaded === src ? "opacity-100" : "opacity-0")} />
            )}
            {loaded !== src && <div className="absolute inset-0 grid place-items-center text-muted-foreground"><Spinner /></div>}
          </div>

          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-2">
              <Button size="lg" onClick={shareImage} disabled={!src || busy}>{busy ? <Spinner /> : <Share2 />} Compartilhar</Button>
              <Button size="lg" variant="outline" render={<a href={src ? `${src}&download=1` : "#"} download={fileName} />}><Download /> Baixar</Button>
            </div>
            <div className="surface p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-medium text-muted-foreground">Texto para a legenda</p>
                <Button variant="ghost" size="sm" onClick={() => copy(caption, "Texto copiado")} disabled={!caption}><Copy /> Copiar</Button>
              </div>
              <p className="mt-1 text-[13.5px] whitespace-pre-line">{caption}</p>
            </div>
            <p className="px-1 text-[12px] text-muted-foreground">
              {kind === "horarios"
                ? "Os horários saem da sua agenda agora. Gere de novo quando a semana mudar."
                : "As informações saem do seu cadastro. Mudou um preço ou o logo? A arte já sai atualizada."}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
