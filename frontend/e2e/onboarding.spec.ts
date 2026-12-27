import { expect, test } from "@playwright/test";

test("novo negócio: cria conta, configura e recebe link exclusivo", async ({ page }) => {
  const stamp = Date.now() % 1_000_000;
  const email = `e2e${stamp}@exemplo.dev`;
  const name = `Espaço E2E ${stamp}`;

  await page.goto("/criar-conta");
  await page.getByLabel("Seu nome").fill("Maria Teste");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill("SenhaForte#2026");
  await page.getByRole("checkbox").click();
  await page.getByRole("button", { name: "Criar conta" }).click();
  await page.waitForURL(/\/onboarding/);

  await page.getByLabel("Nome do negócio").fill(name);
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Continuar" }).click(); // modo de operação (padrão: sozinho)
  await page.getByLabel("Nome do serviço").first().fill("Corte");
  await page.getByLabel("Preço").first().fill("50");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Continuar" }).click(); // horários padrão
  await page.getByRole("button", { name: "Criar minha página" }).click();

  const link = page.getByText(/\/agendar\/espaco-e2e-/);
  await expect(link.first()).toBeVisible();
  const url = (await link.first().textContent())!.trim();
  const slug = url.split("/agendar/")[1];

  await page.getByRole("button", { name: /Ir para o painel/ }).click();
  await page.waitForURL(/\/painel$/);

  // A página pública já aceita agendamentos com o serviço cadastrado
  await page.goto(`/agendar/${slug}`);
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Corte/ })).toBeVisible();
});
