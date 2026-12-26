import { expect, test } from "@playwright/test";

import { login, pickFirstSlot, uniquePhone } from "./helpers";

test.describe("Agendamento pela página pública (celular)", () => {
  test("cliente agenda, o estabelecimento atende e recebe; cliente consulta", async ({ page, browser }) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));
    const phone = uniquePhone();
    const customer = `Cliente E2E ${Date.now() % 100000}`;

    // 1. Página exclusiva do estabelecimento
    await page.goto("/agendar/barbearia-joao");
    await expect(page.getByRole("heading", { name: "Barbearia do João" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Escolha o serviço" })).toBeVisible();

    // 2. Serviço → profissional → horário
    await page.getByRole("button", { name: /^Corte masculino/ }).click();
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.getByRole("heading", { name: "Com quem?" })).toBeVisible();
    await page.getByRole("button", { name: /^João/ }).click();
    await expect(page.getByRole("heading", { name: "Escolha o dia e horário" })).toBeVisible();
    await pickFirstSlot(page);
    await page.getByRole("button", { name: "Continuar" }).click();

    // 3. Dados + consentimento obrigatório
    await page.getByLabel("Nome").fill(customer);
    await page.getByLabel("Celular (WhatsApp)").fill(phone);
    await page.getByRole("button", { name: "Confirmar agendamento" }).click();
    await expect(page.getByText("É necessário concordar para continuar.")).toBeVisible();
    await page.getByRole("checkbox").click();
    const created = page.waitForResponse((r) => r.url().includes("/public/barbearia-joao/appointments/") && r.request().method() === "POST");
    await page.getByRole("button", { name: "Confirmar agendamento" }).click();
    const booking = await (await created).json();
    const day = String(booking.start_at).slice(0, 10);

    // 4. Comprovante com código
    await expect(page.getByRole("heading", { name: /Agendamento confirmado|Pedido de agendamento enviado/ })).toBeVisible();
    const code = (await page.getByTestId("booking-code").textContent())!.trim();
    expect(code).toMatch(/^[A-Z0-9]{6,}$/);
    await expect(page.getByRole("link", { name: "Adicionar ao calendário" })).toHaveAttribute("href", new RegExp(`/appointments/${code}/calendar.ics\\?token=`));

    // 5. Consulta pelo link de gerenciamento (token salvo no aparelho)
    await page.getByRole("link", { name: "Gerenciar agendamento" }).click();
    await expect(page.getByTestId("appt-status")).toHaveText(/Confirmado|Pendente/);

    // 6. Consulta em outro aparelho exige celular
    const other = await browser.newContext();
    const p2 = await other.newPage();
    await p2.goto(`/agendar/barbearia-joao/agendamento/${code}`);
    await p2.getByLabel("Celular").fill("(11) 90000-0000");
    await p2.getByRole("button", { name: "Consultar" }).click();
    await expect(p2.getByText("Agendamento não encontrado")).toBeVisible();
    await p2.getByLabel("Celular").fill(phone);
    await p2.getByRole("button", { name: "Consultar" }).click();
    await expect(p2.getByTestId("appt-status")).toBeVisible();
    await other.close();

    // 7. Estabelecimento vê na agenda e opera: chegada → início → finalização → pagamento
    const staff = await browser.newContext({ ...test.info().project.use });
    const panel = await staff.newPage();
    await login(panel, "joao@barbearia.demo");
    await panel.goto("/painel/agenda");
    await panel.getByLabel("Escolher data").fill(day);
    await panel.getByRole("button", { name: `Abrir agendamento de ${customer}` }).click();
    await panel.getByRole("button", { name: "Cliente chegou" }).click();
    await expect(panel.getByText("Chegada registrada").first()).toBeVisible();
    await panel.getByRole("button", { name: "Iniciar atendimento" }).click();
    await expect(panel.getByText("Em atendimento há").first()).toBeVisible();
    await panel.getByRole("button", { name: "Finalizar", exact: true }).click();
    await panel.getByRole("dialog", { name: "Finalizar atendimento" }).getByRole("button", { name: "Finalizar", exact: true }).click();
    await expect(panel.getByText("Atendimento finalizado").first()).toBeVisible();
    // Após finalizar, o diálogo de pagamento abre automaticamente quando há saldo.
    const payDialog = panel.getByRole("dialog", { name: "Registrar pagamento" });
    await payDialog.getByLabel("Forma de pagamento").selectOption("pix");
    await payDialog.getByRole("button", { name: "Registrar", exact: true }).click();
    await expect(panel.getByText("Pagamento registrado").first()).toBeVisible();

    // 8. Histórico do cliente reflete o atendimento
    await panel.goto("/painel/clientes");
    await panel.getByPlaceholder(/Buscar/).first().fill(customer);
    await panel.getByText(customer).first().click();
    await expect(panel.getByText("Corte masculino").first()).toBeVisible();
    await staff.close();

    // 9. Cliente avalia o atendimento finalizado e a avaliação aparece na página
    await page.reload();
    await page.getByRole("radio", { name: "5 estrelas" }).click();
    const comment = `Atendimento nota dez ${phone.slice(-4)}`;
    await page.getByLabel("Comentário").fill(comment);
    await page.getByRole("button", { name: "Enviar avaliação" }).click();
    await expect(page.getByText("Obrigado pelo retorno!")).toBeVisible();
    await page.goto("/agendar/barbearia-joao");
    await page.getByRole("tab", { name: /Avaliações/ }).click();
    await expect(page.getByText(comment)).toBeVisible();
    expect(errors, errors.join("\n")).toEqual([]);
  });
});
