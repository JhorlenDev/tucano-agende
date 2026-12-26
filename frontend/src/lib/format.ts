const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function money(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  return brl.format(Number(value));
}

export function minutes(total: number): string {
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

/** Formata data/hora no fuso informado (padrão: fuso do navegador). */
export function fmt(iso: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions, timeZone?: string) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("pt-BR", { ...opts, timeZone }).format(typeof iso === "string" ? new Date(iso) : iso);
}

export const timeOf = (iso: string, tz?: string) => fmt(iso, { hour: "2-digit", minute: "2-digit" }, tz);
export const dateOf = (iso: string, tz?: string) => fmt(iso, { day: "2-digit", month: "2-digit", year: "numeric" }, tz);
export const dayLabel = (iso: string | Date, tz?: string) => fmt(iso, { weekday: "short", day: "2-digit", month: "short" }, tz);
export const longDay = (iso: string | Date, tz?: string) => fmt(iso, { weekday: "long", day: "numeric", month: "long" }, tz);

/** YYYY-MM-DD de uma data no fuso informado. */
export function isoDate(d: Date, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  return parts;
}

export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

export function weekdayOf(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // 0 = segunda
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

export const WEEKDAYS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
export const WEEKDAYS_SHORT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

export function phoneMask(value: string): string {
  const d = value.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "").slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function whatsappLink(phone: string, text?: string) {
  let digits = phone.replace(/\D/g, "");
  if (digits.length <= 11) digits = `55${digits}`;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

const SMALL_WORDS = new Set(["da", "de", "do", "das", "dos", "e", "a", "o"]);

/** Iniciais ignorando preposições ("Salão da Ana" → "SA"). */
export function initials(name: string) {
  const words = name.split(" ").filter(Boolean);
  const main = words.filter((w) => !SMALL_WORDS.has(w.toLowerCase()));
  return (main.length ? main : words).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
}

/** Link de compartilhamento do WhatsApp (o usuário escolhe o contato). */
export function whatsappShare(text: string) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** Offset "+HH:MM" do fuso informado na data dada (para enviar horários locais ao backend). */
export function tzOffset(timeZone: string, at: Date = new Date()): string {
  const local = new Date(at.toLocaleString("en-US", { timeZone }));
  const utc = new Date(at.toLocaleString("en-US", { timeZone: "UTC" }));
  const diff = Math.round((local.getTime() - utc.getTime()) / 60000);
  const sign = diff >= 0 ? "+" : "-";
  const abs = Math.abs(diff);
  return `${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}
