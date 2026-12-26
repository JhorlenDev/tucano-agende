import { expect, test } from "@playwright/test";

import { login } from "./helpers";

test("uma empresa não acessa dados de outra, nem trocando o cabeçalho X-Tenant", async ({ page, browser }) => {
  // Coleta um id de cliente da Barbearia do João
  const ctxA = await browser.newContext({ ...test.info().project.use });
  const a = await ctxA.newPage();
  await login(a, "joao@barbearia.demo");
  const listA = await a.request.get("/api/v1/customers/");
  expect(listA.ok()).toBeTruthy();
  const customerA = (await listA.json()).results[0];
  const me = await (await a.request.get("/api/v1/auth/me/")).json();
  const tenantA = me.active.tenant.id;
  await ctxA.close();

  // Dona do Studio Bella tenta ler/alterar esse cliente
  await login(page, "bella@studiobella.demo");
  const read = await page.request.get(`/api/v1/customers/${customerA.id}/`);
  expect(read.status()).toBe(404);
  const csrf = (await page.context().cookies()).find((c) => c.name === "csrftoken")?.value ?? "";
  const patch = await page.request.patch(`/api/v1/customers/${customerA.id}/`, {
    data: { name: "Invadido" }, headers: { "X-CSRFToken": csrf },
  });
  expect(patch.status()).toBe(404);
  const forged = await page.request.get("/api/v1/customers/", { headers: { "X-Tenant": tenantA } });
  expect([403, 404]).toContain(forged.status());
  const list = await (await page.request.get("/api/v1/customers/")).json();
  expect(list.results.map((c: { id: string }) => c.id)).not.toContain(customerA.id);
});
