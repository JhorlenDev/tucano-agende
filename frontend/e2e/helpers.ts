import { type BrowserContext, expect, type Page } from "@playwright/test";

export const PASSWORD = "Demo@2026";

type Cookies = Awaited<ReturnType<BrowserContext["cookies"]>>;
const sessions = new Map<string, Cookies>();

/**
 * Login pela interface no primeiro uso de cada usuário; depois reaproveita a sessão
 * (o limite de 10 tentativas/min do endpoint de login continua ativo).
 */
export async function login(page: Page, email: string, password = PASSWORD) {
  const cached = sessions.get(email);
  if (cached) {
    await page.context().addCookies(cached);
    await page.goto("/painel");
    await page.waitForURL(/\/(painel|plataforma|onboarding)/);
    return;
  }
  // O login tem limite de tentativas por minuto; numa suíte longa, espera o tempo indicado e tenta de novo.
  for (let attempt = 0; ; attempt++) {
    await page.goto("/entrar");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Entrar" }).click();
    const throttled = page.getByText(/Muitas tentativas seguidas/);
    await page.waitForURL(/\/(painel|plataforma|onboarding)/, { timeout: 15_000 }).catch(() => undefined);
    if (/\/(painel|plataforma|onboarding)/.test(page.url())) break;
    if (attempt >= 2 || !(await throttled.isVisible())) throw new Error(`Login falhou para ${email}`);
    const wait = Number((await throttled.textContent())?.match(/(\d+) segundo/)?.[1] ?? 30);
    await page.waitForTimeout((wait + 1) * 1000);
  }
  sessions.set(email, await page.context().cookies());
}

/** Na página pública: escolhe o primeiro horário disponível, avançando dias se necessário. */
export async function pickFirstSlot(page: Page) {
  const slots = page.getByRole("listbox", { name: "Horários disponíveis" }).getByRole("option");
  for (let i = 0; i < 14; i++) {
    const empty = page.getByText("Nenhum horário livre nesta data.");
    await expect(slots.first().or(empty)).toBeVisible();
    if (await slots.count()) {
      await slots.first().click();
      return;
    }
    await page.getByRole("button", { name: "Ver próximo dia" }).click();
  }
  throw new Error("Nenhum horário disponível nos próximos 14 dias");
}

export function uniquePhone() {
  const n = String(Date.now()).slice(-8);
  return `(11) 9${n.slice(0, 4)}-${n.slice(4)}`;
}
