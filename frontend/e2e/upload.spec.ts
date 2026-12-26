import { expect, test } from "@playwright/test";

import { login } from "./helpers";

// PNG 1x1 válido
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("logotipo: envia, aparece na página pública e pode ser removido", async ({ page }) => {
  await login(page, "bella@studiobella.demo");
  await page.goto("/painel/configuracoes");
  await page.getByRole("tab", { name: "Página" }).click();
  await page.locator('input[type="file"]').first().setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Alterações salvas").first()).toBeVisible();

  await page.goto("/agendar/studio-bella");
  const logo = page.getByRole("img", { name: "Logo Studio Bella" });
  await expect(logo).toBeVisible();
  expect(await logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  await page.goto("/painel/configuracoes");
  await page.getByRole("tab", { name: "Página" }).click();
  await page.getByRole("button", { name: "Remover" }).first().click();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Alterações salvas").first()).toBeVisible();
  await page.goto("/agendar/studio-bella");
  await expect(page.getByRole("heading", { name: "Studio Bella" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Logo Studio Bella" })).toHaveCount(0);
});
