import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import QRCode from "qrcode";

import type { PublicService, PublicTenant } from "@/components/public/types";

/**
 * Artes de divulgação (story, post e cartão de link) geradas com next/og.
 * Usam somente dados públicos do estabelecimento: nome, logo, cor, serviços e horários livres.
 */

const BACKEND = process.env.BACKEND_INTERNAL_URL ?? "http://localhost:8010";

export type ArtKind = "link" | "horarios" | "servicos";
export type ArtFormat = "story" | "post";
export const ART_KINDS: ArtKind[] = ["link", "horarios", "servicos"];
export const ART_FORMATS: ArtFormat[] = ["story", "post"];
export const ART_SIZE: Record<ArtFormat | "og", { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  post: { width: 1080, height: 1080 },
  og: { width: 1200, height: 630 },
};

export type ArtData = {
  tenant: PublicTenant;
  services: PublicService[];
  logo: string | null;
  free: { day: string; times: string[]; more: number }[];
  freeFor: string | null;
};

async function getJSON<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${BACKEND}/api/v1/public/${path}`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(4000) });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Logo como data URI (PNG/JPEG); outros formatos caem nas iniciais. */
async function loadLogo(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const path = new URL(url, "http://x").pathname;
    if (!path.startsWith("/media/")) return null;
    const res = await fetch(`${BACKEND}${path}`, { signal: AbortSignal.timeout(4000) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(png|jpe?g)$/.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > 2_000_000) return null;
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

const WEEKDAY = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function isoInTz(d: Date, tz: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

function dayLabel(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`);
  return `${WEEKDAY[d.getUTCDay()]} ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

/** Resume os horários do dia: o primeiro horário livre de cada hora ("9h", "10h30"…). */
function summarize(slots: string[], max: number) {
  const byHour = new Map<string, string>();
  for (const s of [...slots].sort()) {
    const h = s.slice(0, 2);
    if (!byHour.has(h)) byHour.set(h, s);
  }
  const labels = [...byHour.values()].map((s) => `${Number(s.slice(0, 2))}h${s.slice(3, 5) === "00" ? "" : s.slice(3, 5)}`);
  return { times: labels.slice(0, max), more: Math.max(0, labels.length - max) };
}

export async function loadArtData(slug: string, opts: { withFree: boolean; maxDays?: number }): Promise<ArtData | null> {
  if (!/^[a-z0-9-]{3,60}$/.test(slug)) return null;
  const [tenant, services] = await Promise.all([
    getJSON<PublicTenant>(`${slug}/`),
    getJSON<PublicService[]>(`${slug}/services/`),
  ]);
  if (!tenant) return null;
  const list = services ?? [];
  const logo = await loadLogo(tenant.logo);
  const free: ArtData["free"] = [];
  const ref = list[0] ?? null;
  if (opts.withFree && ref && tenant.accepting_bookings) {
    const days = Array.from({ length: 7 }, (_, i) => isoInTz(new Date(Date.now() + i * 86_400_000), tenant.timezone || "America/Sao_Paulo"));
    const results = await Promise.all(days.map((date) =>
      getJSON<{ professionals?: { slots: string[] }[]; slots?: { time: string }[] }>(
        `${slug}/availability/?date=${date}&services=${ref.id}&professional=any`,
      )));
    results.forEach((r, i) => {
      if (!r) return;
      const slots = new Set<string>([
        ...(r.slots ?? []).map((x) => x.time),
        ...(r.professionals ?? []).flatMap((p) => p.slots ?? []),
      ].filter((x): x is string => typeof x === "string" && /^\d{2}:\d{2}$/.test(x)));
      if (slots.size) free.push({ day: dayLabel(days[i]), ...summarize([...slots], 5) });
    });
  }
  return { tenant, services: list, logo, free: free.slice(0, opts.maxDays ?? 6), freeFor: ref?.name ?? null };
}

export async function artFonts() {
  const dir = join(process.cwd(), "assets/fonts");
  const [m, b, x] = await Promise.all([500, 700, 800].map((w) => readFile(join(dir, `plus-jakarta-sans-latin-${w}-normal.woff`))));
  return [
    { name: "Jakarta", data: m, weight: 500 as const, style: "normal" as const },
    { name: "Jakarta", data: b, weight: 700 as const, style: "normal" as const },
    { name: "Jakarta", data: x, weight: 800 as const, style: "normal" as const },
  ];
}

export async function qrDataUri(url: string) {
  const svg = await QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#111111", light: "#ffffff" } });
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/* ───────────── cores ───────────── */

function hexToRgb(hex: string) {
  const h = /^#?([0-9a-f]{6})$/i.exec(hex)?.[1] ?? "2f7d62";
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
function shade(hex: string, amount: number) {
  const [r, g, b] = hexToRgb(hex).map((c) => Math.round(c * (1 - amount)));
  return `rgb(${r}, ${g}, ${b})`;
}
function tint(hex: string, alpha: number) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function initials(name: string) {
  return name.split(/\s+/).filter((w) => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || name.slice(0, 2).toUpperCase();
}

function money(v: string) {
  return Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
function duration(min: number) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

/* ───────────── arte ───────────── */

type Props = { data: ArtData; kind: ArtKind; format: ArtFormat | "og"; url: string; qr: string | null };

export function ShareArt({ data, kind, format, url, qr }: Props) {
  const { tenant } = data;
  const color = tenant.primary_color || "#2f7d62";
  const story = format === "story", og = format === "og";
  const s = story ? 1.12 : og ? 0.62 : 0.84; // escala geral
  const pad = story ? 84 : og ? 64 : 60;
  const displayUrl = url.replace(/^https?:\/\//, "");

  const logoSize = Math.round(150 * s);
  const logo = (
    <div style={{ display: "flex", width: logoSize, height: logoSize, borderRadius: logoSize, background: "#fff", alignItems: "center", justifyContent: "center", overflow: "hidden", boxShadow: "0 12px 30px rgba(0,0,0,0.18)", border: `${Math.round(6 * s)}px solid rgba(255,255,255,0.6)` }}>
      {data.logo
        ? <img src={data.logo} width={logoSize} height={logoSize} style={{ objectFit: "cover" }} alt="" />
        : <span style={{ fontSize: 56 * s, fontWeight: 800, color }}>{initials(tenant.name)}</span>}
    </div>
  );

  const header = (
    <div style={{ display: "flex", alignItems: "center", gap: 28 * s }}>
      {logo}
      <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <span style={{ fontSize: 60 * s, fontWeight: 800, color: "#fff", lineHeight: 1.08, letterSpacing: -1 }}>{tenant.name}</span>
        {tenant.segment && <span style={{ fontSize: 30 * s, fontWeight: 500, color: "rgba(255,255,255,0.8)", marginTop: 6 * s }}>{tenant.segment}</span>}
      </div>
    </div>
  );

  const eyebrow = (t: string) => (
    <span style={{ fontSize: 26 * s, fontWeight: 800, color, letterSpacing: 4 * s, textTransform: "uppercase" }}>{t}</span>
  );
  const title = (t: string) => (
    <span style={{ fontSize: (story ? 78 : 66) * s, fontWeight: 800, color: "#111", lineHeight: 1.06, letterSpacing: -1.5, marginTop: 14 * s }}>{t}</span>
  );

  let body: React.ReactNode;
  if (kind === "horarios") {
    const rows = data.free.slice(0, story ? 6 : 4);
    body = (
      <div style={{ display: "flex", flexDirection: "column" }}>
        {eyebrow("Horários livres")}
        {title("Esta semana")}
        {rows.length ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 * s, marginTop: 36 * s }}>
            {rows.map((r) => (
              <div key={r.day} style={{ display: "flex", alignItems: "center", gap: 20 * s }}>
                <span style={{ width: 190 * s, fontSize: 32 * s, fontWeight: 800, color: "#111" }}>{r.day}</span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10 * s, flex: 1 }}>
                  {r.times.map((t) => (
                    <span key={t} style={{ fontSize: 28 * s, fontWeight: 700, color, background: tint(color, 0.1), borderRadius: 999, padding: `${8 * s}px ${20 * s}px` }}>{t}</span>
                  ))}
                  {r.more > 0 && <span style={{ fontSize: 26 * s, fontWeight: 700, color: "#777", padding: `${8 * s}px ${8 * s}px` }}>+{r.more}</span>}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <span style={{ fontSize: 34 * s, color: "#555", marginTop: 30 * s, lineHeight: 1.35 }}>Agenda cheia esta semana. Veja as próximas datas no link.</span>
        )}
        {rows.length > 0 && data.freeFor && (
          <span style={{ fontSize: 24 * s, color: "#888", marginTop: 26 * s }}>{`Horários para ${data.freeFor}. Outros serviços no link.`}</span>
        )}
      </div>
    );
  } else if (kind === "servicos") {
    const max = story ? 7 : 4;
    const rows = data.services.slice(0, max);
    const rest = data.services.length - rows.length;
    body = (
      <div style={{ display: "flex", flexDirection: "column" }}>
        {eyebrow("Serviços")}
        {title("Nossa tabela")}
        <div style={{ display: "flex", flexDirection: "column", marginTop: 26 * s }}>
          {rows.map((sv, i) => (
            <div key={sv.id} style={{ display: "flex", alignItems: "center", padding: `${20 * s}px 0`, borderTop: i ? "2px solid #eee" : "none" }}>
              <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                <span style={{ fontSize: 34 * s, fontWeight: 700, color: "#111" }}>{sv.name}</span>
                <span style={{ fontSize: 26 * s, fontWeight: 500, color: "#888", marginTop: 4 * s }}>{duration(sv.duration_minutes)}</span>
              </div>
              <span style={{ fontSize: 36 * s, fontWeight: 800, color }}>{money(sv.price)}</span>
            </div>
          ))}
        </div>
        {rest > 0 && <span style={{ fontSize: 26 * s, color: "#888", marginTop: 12 * s }}>{`+${rest} ${rest === 1 ? "serviço" : "serviços"} no link`}</span>}
      </div>
    );
  } else {
    body = (
      <div style={{ display: "flex", flexDirection: "column" }}>
        {eyebrow("Agendamento online")}
        {title(story ? "Agende seu horário em 1 minuto" : "Agende seu horário online")}
        <span style={{ fontSize: 34 * s, fontWeight: 500, color: "#555", marginTop: 24 * s, lineHeight: 1.35 }}>
          Escolha o serviço, o profissional e o melhor horário. Sem ligar e sem esperar.
        </span>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 * s, marginTop: 34 * s }}>
          {["24h por dia", "Sem ligar", "Direto pelo celular"].map((c) => (
            <span key={c} style={{ fontSize: 26 * s, fontWeight: 700, color, background: tint(color, 0.1), borderRadius: 999, padding: `${10 * s}px ${22 * s}px` }}>{c}</span>
          ))}
        </div>
      </div>
    );
  }

  const bg = `linear-gradient(160deg, ${color} 0%, ${shade(color, 0.42)} 100%)`;

  if (og) {
    return (
      <div style={{ display: "flex", width: "100%", height: "100%", background: bg, padding: pad, fontFamily: "Jakarta", flexDirection: "column", justifyContent: "space-between", position: "relative" }}>
        <div style={{ display: "flex", position: "absolute", right: -120, top: -120, width: 460, height: 460, borderRadius: 460, background: "rgba(255,255,255,0.08)" }} />
        {header}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: 76, fontWeight: 800, color: "#fff", letterSpacing: -2, lineHeight: 1.05 }}>Agende seu horário online</span>
          <span style={{ fontSize: 30, fontWeight: 500, color: "rgba(255,255,255,0.82)", marginTop: 16 }}>Escolha o serviço, o profissional e o horário em poucos toques.</span>
        </div>
      </div>
    );
  }

  const qrSize = story ? 250 : 170;
  return (
    <div style={{ display: "flex", width: "100%", height: "100%", background: bg, padding: pad, fontFamily: "Jakarta", flexDirection: "column", position: "relative" }}>
      <div style={{ display: "flex", position: "absolute", right: -160, top: -160, width: 520 * s, height: 520 * s, borderRadius: 999, background: "rgba(255,255,255,0.08)" }} />
      <div style={{ display: "flex", position: "absolute", left: -140, bottom: 260 * s, width: 420 * s, height: 420 * s, borderRadius: 999, background: "rgba(255,255,255,0.06)" }} />
      {header}
      <div style={{ display: "flex", flex: 1, alignItems: "center", marginTop: (story ? 56 : 34) * s, marginBottom: (story ? 56 : 34) * s }}>
        <div style={{ display: "flex", flexDirection: "column", width: "100%", background: "#fff", borderRadius: 56 * s, padding: (story ? 64 : 52) * s, boxShadow: "0 30px 60px rgba(0,0,0,0.22)" }}>
          {body}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 30 * s }}>
        {qr && (
          <div style={{ display: "flex", background: "#fff", borderRadius: 28 * s, padding: 18 * s }}>
            <img src={qr} width={qrSize * s} height={qrSize * s} alt="" />
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <span style={{ fontSize: 40 * s, fontWeight: 800, color: "#fff" }}>Agende pelo link</span>
          <span style={{ fontSize: 28 * s, fontWeight: 700, color: "#fff", marginTop: 8 * s, background: "rgba(255,255,255,0.16)", borderRadius: 16 * s, padding: `${10 * s}px ${18 * s}px` }}>{displayUrl}</span>
          <span style={{ fontSize: 24 * s, fontWeight: 500, color: "rgba(255,255,255,0.75)", marginTop: 12 * s }}>{qr ? "ou aponte a câmera para o código" : "Tucano Agende"}</span>
        </div>
      </div>
    </div>
  );
}
