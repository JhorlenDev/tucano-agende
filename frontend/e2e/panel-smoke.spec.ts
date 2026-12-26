import { expect, test } from "@playwright/test";

import { login } from "./helpers";

const PAGES = [
  ["/painel", "Início"], ["/painel/agenda", "Agenda"], ["/painel/clientes", "Clientes"], ["/painel/servicos", "Serviços"],
  ["/painel/profissionais", "Profissionais"], ["/painel/disponibilidade", "Disponibilidade"], ["/painel/financeiro", "Financeiro"],
  ["/painel/relatorios", "Relatórios"], ["/painel/configuracoes", "Configurações"], ["/painel/assinatura", "Assinatura"],
  ["/painel/perfil", "Meu perfil"], ["/painel/mais", "Mais"],
] as const;

test("todas as páginas do painel carregam sem erros (proprietário, plano Empresarial)", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(`${page.url()} ${m.text()}`));
  page.on("pageerror", (e) => errors.push(`${page.url()} ${e.message}`));
  await login(page, "ana@salaoana.demo");
  for (const [path] of PAGES) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expect(page.getByText("Algo deu errado").or(page.getByText("Não foi possível carregar"))).toHaveCount(0);
  }
  for (const tab of ["Página", "Agendamento", "Notificações", "Equipe", "Dados"]) {
    await page.goto("/painel/configuracoes");
    await page.getByRole("tab", { name: tab }).click();
    await page.waitForLoadState("networkidle");
  }
  expect(errors, errors.join("\n")).toEqual([]);
});

test("profissional vê apenas o que o papel permite", async ({ page }) => {
  await login(page, "pedro@barbearia.demo");
  await page.goto("/painel/agenda");
  await expect(page.getByRole("heading", { name: "Agenda" })).toBeVisible();
  const res = await page.request.get("/api/v1/finance/summary/");
  expect(res.status()).toBe(403);
});

test("plataforma: páginas carregam sem erros", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await login(page, "admin@tucanoagende.dev");
  for (const p of ["/plataforma", "/plataforma/empresas", "/plataforma/mensalidades", "/plataforma/planos", "/plataforma/auditoria"]) {
    await page.goto(p);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  }
  for (const p of ["/", "/privacidade", "/termos", "/rota-inexistente"]) await page.goto(p);
  await expect(page.getByText("Página não encontrada")).toBeVisible();
  expect(errors.filter((e) => !e.includes("404")), errors.join("\n")).toEqual([]);
});
