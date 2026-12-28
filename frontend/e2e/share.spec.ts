import { expect, test } from "@playwright/test";

import { login } from "./helpers";

test("divulgar: gera as artes (story e post) e o cartão do link", async ({ page, request }) => {
  for (const tipo of ["link", "horarios", "servicos"]) {
    for (const formato of ["story", "post"]) {
      const res = await request.get(`/agendar/barbearia-joao/arte?tipo=${tipo}&formato=${formato}`);
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toContain("image/png");
    }
  }
  expect((await request.get("/agendar/nao-existe-xyz/arte")).status()).toBe(404);
  const og = await request.get("/agendar/barbearia-joao/opengraph-image");
  expect(og.headers()["content-type"]).toContain("image/png");

  await login(page, "joao@barbearia.demo");
  await expect(page.getByRole("heading", { name: "Próximos dias" })).toBeVisible();
  await page.goto("/painel/divulgar");
  await expect(page.getByRole("heading", { name: "Divulgar" })).toBeVisible();
  await expect(page.getByText(/\/agendar\/barbearia-joao/).first()).toBeVisible();
  await page.getByRole("tab", { name: "Horários livres" }).click();
  await expect(page.getByRole("img", { name: /Prévia da arte: Horários livres/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Baixar" })).toHaveAttribute("href", /tipo=horarios.*download=1/);
});
