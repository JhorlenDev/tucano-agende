/**
 * Cliente HTTP do Tucano Agende.
 * - Web: cookies HttpOnly (mesma origem via rewrite/Nginx) + cabeçalho X-CSRFToken em métodos inseguros.
 * - Renova a sessão automaticamente em 401 (uma tentativa) usando o refresh em cookie.
 */

export type ApiErrorBody = { error: { code: string; message: string; details: unknown } };

export class ApiError extends Error {
  status: number;
  code: string;
  details: unknown;

  constructor(status: number, body: Partial<ApiErrorBody> | null) {
    super(body?.error?.message ?? "Não foi possível concluir a operação.");
    this.status = status;
    this.code = body?.error?.code ?? "error";
    this.details = body?.error?.details ?? null;
  }

  /** Erros de campo no formato {campo: [mensagens]} */
  get fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    if (this.details && typeof this.details === "object") {
      for (const [k, v] of Object.entries(this.details as Record<string, unknown>)) {
        out[k] = Array.isArray(v) ? String(v[0]) : typeof v === "object" ? JSON.stringify(v) : String(v);
      }
    }
    return out;
  }
}

const BASE = "/api/v1";
const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

let csrfPromise: Promise<void> | null = null;
async function ensureCsrf(): Promise<string> {
  let token = readCookie("csrftoken");
  if (!token) {
    csrfPromise ??= fetch(`${BASE}/auth/csrf/`, { credentials: "include" }).then(() => undefined);
    await csrfPromise;
    csrfPromise = null;
    token = readCookie("csrftoken");
  }
  return token ?? "";
}

let refreshPromise: Promise<boolean> | null = null;
async function refreshSession(): Promise<boolean> {
  refreshPromise ??= (async () => {
    const res = await fetch(`${BASE}/auth/refresh/`, {
      method: "POST",
      credentials: "include",
      headers: { "X-CSRFToken": await ensureCsrf() },
    });
    return res.ok;
  })().finally(() => {
    setTimeout(() => (refreshPromise = null), 0);
  });
  return refreshPromise;
}

export type RequestOptions = {
  method?: string;
  body?: unknown;
  query?: Record<string, string | number | boolean | null | undefined>;
  raw?: boolean; // retorna Response (downloads)
  skipRefresh?: boolean;
};

function buildUrl(path: string, query?: RequestOptions["query"]) {
  const url = path.startsWith("http") ? path : `${BASE}${path.startsWith("/") ? path : `/${path}`}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== "") params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${url}${url.includes("?") ? "&" : "?"}${qs}` : url;
}

export async function api<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  const method = (opts.method ?? (opts.body !== undefined ? "POST" : "GET")).toUpperCase();
  const headers: Record<string, string> = { Accept: "application/json" };
  let body: BodyInit | undefined;
  if (opts.body instanceof FormData) {
    body = opts.body;
  } else if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  if (UNSAFE.has(method)) headers["X-CSRFToken"] = await ensureCsrf();
  if (typeof window !== "undefined") {
    const tenant = window.localStorage.getItem("ta.tenant");
    if (tenant) headers["X-Tenant"] = tenant;
  }

  const res = await fetch(buildUrl(path, opts.query), { method, headers, body, credentials: "include" });

  if (res.status === 401 && !opts.skipRefresh && !path.startsWith("/auth/")) {
    if (await refreshSession()) return api<T>(path, { ...opts, skipRefresh: true });
  }
  if (opts.raw) {
    if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => null));
    return res as unknown as T;
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

export async function download(path: string, query?: RequestOptions["query"], fallbackName = "arquivo") {
  const res = await api<Response>(path, { query, raw: true });
  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const name = disposition.match(/filename="?([^"]+)"?/)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export type Paginated<T> = { count: number; next: string | null; previous: string | null; results: T[] };

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return "Erro inesperado.";
}
