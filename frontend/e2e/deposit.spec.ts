import { expect, type Page, test } from "@playwright/test";

import { login, pickFirstSlot, uniquePhone } from "./helpers";

const SHOTS = process.env.E2E_SHOTS_DIR;

async function setDeposit(page: Page, on: boolean) {
  const res = await page.evaluate(async (enabled) => {
    const csrf = document.cookie.match(/csrftoken=([^;]+)/)?.[1] ?? "";
    const r = await fetch("/api/v1/tenants/current/booking-settings/", {
      method: "PATCH", credentials: "include",
      headers: { "Content-Type": "application/json", "X-CSRFToken": csrf },
      body: JSON.stringify(enabled
        ? { deposit_enabled: true, deposit_percent: 30, deposit_hold_minutes: 15, pix_key_type: "email",
            pix_key: "pix-teste@barbearia.demo", pix_holder_name: "Barbearia do Joao", pix_city: "Sao Paulo" }
        : { deposit_enabled: false, pix_key_type: "", pix_key: "", pix_holder_name: "", pix_city: "" }),
    });
    return r.status;
  }, on);
  expect(res).toBe(200);
}

test("sinal via Pix: cliente reserva, informa o pagamento e o estabelecimento confirma", async ({ page, browser }) => {
  // Liga o sinal (e desliga no final, aconteça o que acontecer)
  await login(page, "joao@barbearia.demo");
  await setDeposit(page, true);
  try {
    const phone = uniquePhone();
    const name = `Cliente Sinal E2E ${Date.now() % 100000}`;
    const client = await browser.newContext();
    const c = await client.newPage();
    await c.goto("/agendar/barbearia-joao");
    await c.getByRole("button", { name: /^Corte masculino/ }).click();
    await c.getByRole("button", { name: "Continuar" }).click();
    await c.getByRole("button", { name: /^João/ }).click();
    await pickFirstSlot(c);
    await c.getByRole("button", { name: "Continuar" }).click();
    await expect(c.getByText(/sinal de R\$\s?13,50/)).toBeVisible();
    await c.getByLabel("Nome").fill(name);
    await c.getByLabel("Celular (WhatsApp)").fill(phone);
    await c.getByRole("checkbox").click();
    await c.getByRole("button", { name: "Reservar e pagar sinal" }).click();

    await expect(c.getByRole("heading", { name: "Horário reservado!" })).toBeVisible();
    await expect(c.getByRole("timer")).toContainText(/Reservado por mais 1[45]:/);
    await expect(c.getByTestId("pix-code")).toHaveText(/^000201.*br\.gov\.bcb\.pix.*540513\.50/);
    await expect(c.getByRole("img", { name: "QR code do Pix" })).toBeVisible();
    if (SHOTS) await c.screenshot({ path: `${SHOTS}/dep-1-pagar.png`, fullPage: true });
    await c.getByRole("button", { name: "Já paguei" }).click();
    await expect(c.getByRole("heading", { name: "Pagamento informado" })).toBeVisible();

    // Estabelecimento confere e confirma
    await page.goto("/painel");
    const box = page.getByRole("region", { name: "Sinais via Pix" });
    await expect(box).toContainText(name);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/dep-2-painel.png`, fullPage: true });
    await box.getByRole("button", { name: new RegExp(name) }).click();
    await expect(page.getByText(/Cliente informou o Pix do sinal/)).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/dep-3-conferir.png` });
    await page.getByRole("button", { name: "Confirmar sinal" }).click();
    await expect(page.getByText("Sinal de R$ 13,50 recebido via Pix.")).toBeVisible();

    // Cliente vê confirmado sozinho (consulta periódica)
    await expect(c.getByText("Sinal de R$ 13,50 recebido")).toBeVisible({ timeout: 25_000 });
    if (SHOTS) await c.screenshot({ path: `${SHOTS}/dep-4-confirmado.png`, fullPage: true });
    await client.close();
  } finally {
    await setDeposit(page, false);
  }
});
