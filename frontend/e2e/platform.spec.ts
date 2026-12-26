import { expect, test } from "@playwright/test";

import { login } from "./helpers";

test("superadmin suspende e reativa assinatura; página pública reflete o bloqueio", async ({ page, browser }) => {
  await login(page, "admin@tucanoagende.dev");
  await page.waitForURL(/\/plataforma/);
  await expect(page.getByText("Receita recorrente (MRR)")).toBeVisible();

  await page.getByRole("link", { name: "Empresas" }).click();
  await page.getByLabel("Buscar empresa").fill("Studio Bella");
  await page.getByRole("button", { name: /Studio Bella/ }).click();
  const detail = page.getByRole("dialog", { name: "Studio Bella" });
  await detail.getByRole("button", { name: "Suspender" }).click();
  const confirm = page.getByRole("alertdialog").or(page.getByRole("dialog", { name: "Suspender assinatura?" }));
  await confirm.getByRole("textbox").fill("Teste E2E de suspensão");
  await confirm.getByRole("button", { name: "Confirmar" }).click();
  await expect(detail.getByText("Suspensa")).toBeVisible();

  // Cliente final não consegue agendar
  const visitor = await browser.newPage();
  await visitor.goto("/agendar/studio-bella");
  await expect(visitor.getByText("não está recebendo agendamentos online")).toBeVisible();
  await visitor.close();

  // Painel da empresa fica somente leitura
  const ctx = await browser.newContext({ ...test.info().project.use });
  const owner = await ctx.newPage();
  await login(owner, "bella@studiobella.demo");
  await expect(owner.getByText(/modo somente leitura/)).toBeVisible();
  await ctx.close();

  await detail.getByRole("button", { name: /Reativar/ }).click();
  const confirm2 = page.getByRole("alertdialog").or(page.getByRole("dialog", { name: "Reativar assinatura?" }));
  await confirm2.getByRole("button", { name: "Confirmar" }).click();
  await expect(detail.getByText("Ativa", { exact: true })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(detail).toBeHidden();
  await page.getByRole("link", { name: "Auditoria" }).click();
  await expect(page.getByText("platform.subscription_suspended").first()).toBeVisible();
});
