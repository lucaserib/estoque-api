import { test, expect, type Page } from "@playwright/test";

const SENHA = "e2eteste123";
const projeto = () => test.info().project.name;
const dono = () => `e2e-equipe-${projeto()}@skubo.test`;
const membroDeVendas = () => `e2e-equipe-vendas-${projeto()}@skubo.test`;
const lojaSemCredito = () => `e2e-equipe-sem-credito-${projeto()}@skubo.test`;

test.use({
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] },
  permissions: ["microphone"],
});

test.describe.configure({ mode: "serial" });

async function entrar(page: Page, email: string) {
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(SENHA);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL(/\/(dashboard)?$/, { timeout: 20_000 });
}

async function esperarProposta(page: Page, titulo: RegExp) {
  await expect(async () => {
    await page.goto("/equipe-ia/aprovacoes");
    await expect(page.getByRole("button", { name: titulo })).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 45_000 });
}

async function abrirPainelDaNina(page: Page) {
  await page.getByRole("region", { name: "Escritório da equipe" }).getByRole("button", { name: /^Nina, atendimento, / }).click();
  await expect(page.locator("#agente-ligado")).toBeVisible();
}

async function fecharPainelDoAgente(page: Page) {
  await page.locator("section[aria-labelledby='titulo-agente']").getByRole("button", { name: "Fechar" }).click();
}

test("primeira visita: liga a Nina, a resposta fica pronta e a aprovação publica no Mercado Livre", async ({ page }) => {
  test.setTimeout(120_000);
  await entrar(page, dono());
  await page.goto("/equipe-ia");
  await expect(page.getByRole("heading", { name: "Comece em três passos" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("checkbox", { name: /Li e aceito os termos/ }).check();
  await page.getByRole("button", { name: "Ligar a Nina" }).click();
  await expect(page.getByText(/A Nina está ligada/)).toBeVisible();

  await esperarProposta(page, /Tem estoque\?/);
  await page.getByRole("button", { name: /Tem estoque\?/ }).click();
  await expect(page.getByRole("heading", { name: "Responder pergunta do anúncio" })).toBeVisible();
  await expect(page.locator("#texto-resposta")).not.toHaveValue("");
  await expect(page.getByText("Resposta publicada no Mercado Livre não tem desfazer.")).toBeVisible();

  await page.goto("/equipe-ia");
  const escritorio = page.getByRole("region", { name: "Escritório da equipe" });
  const nina = escritorio.getByRole("button", { name: /^Nina, atendimento, / });
  await expect(nina).toBeVisible({ timeout: 20_000 });
  await expect(nina).toHaveAttribute("aria-pressed", "false");
  await nina.click();
  await expect(nina).toHaveAttribute("aria-pressed", "true");
  const painel = page.locator("section[aria-labelledby='titulo-agente']");
  await expect(painel.locator("[data-agora]")).toContainText("Agora:");
  const item = painel.locator("[data-proposta]").filter({ hasText: "Tem estoque?" });
  await item.getByRole("button", { name: "Aprovar" }).click();
  await expect(page.getByText(/A resposta já aparece no Mercado Livre/)).toBeVisible({ timeout: 20_000 });
  await expect(item).toHaveCount(0, { timeout: 15_000 });
  await painel.getByRole("button", { name: "Fechar" }).click();
  await expect(page.locator("section[aria-labelledby='titulo-esperando']")).not.toContainText("Tem estoque?", { timeout: 15_000 });

  await page.goto("/equipe-ia/aprovacoes");
  await page.getByRole("tab", { name: "Decididas" }).click();
  await expect(page.getByRole("button", { name: /Tem estoque\?/ })).toContainText("executada");
});

test("VENDAS aprova a resposta da Nina e não vê custo nem margem", async ({ page }) => {
  test.setTimeout(90_000);
  await entrar(page, membroDeVendas());
  await esperarProposta(page, /café quente/);
  await page.getByRole("button", { name: /café quente/ }).click();
  const detalhe = page.locator("section[aria-labelledby='titulo-proposta']");
  await expect(detalhe).toBeVisible();
  await expect(detalhe).not.toContainText(/margem|lucro|sobram R\$|custo/i);
  await page.getByRole("button", { name: "Aprovar e publicar" }).click();
  await expect(page.getByText(/A resposta já aparece no Mercado Livre/)).toBeVisible({ timeout: 20_000 });
});

test("pedido por áudio: o Kubo transcreve, cria dois trabalhos e responde", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    Object.defineProperty(window, "SpeechRecognition", { value: undefined, configurable: true, writable: true });
    Object.defineProperty(window, "webkitSpeechRecognition", { value: undefined, configurable: true, writable: true });
  });
  await entrar(page, dono());
  await page.goto("/equipe-ia");
  const transcricao = page.waitForResponse((r) => r.url().includes("/api/equipe-ia/transcrever"));
  await page.getByRole("button", { name: "Falar com o Kubo" }).click();
  await expect(page.getByRole("button", { name: "Parar de gravar" })).toBeVisible();
  await page.waitForTimeout(1_200);
  await page.getByRole("button", { name: "Parar de gravar" }).click();
  expect((await transcricao).status()).toBe(200);
  const campo = page.getByRole("textbox", { name: "Peça algo para a equipe" });
  await expect(campo).toHaveValue(/Nina, responde as perguntas em aberto/);
  await page.getByRole("button", { name: "Enviar pedido" }).click();
  const resposta = page.locator("[data-resposta-do-kubo]");
  await expect(resposta.locator("li")).toHaveCount(2, { timeout: 30_000 });
  await expect(resposta).toContainText("Kubo: Resumo do dia");
  await expect(resposta).toContainText(/^Kubo[\s\S]+\S/);
});

test("Nina desligada não recebe trabalho", async ({ page }) => {
  test.setTimeout(90_000);
  await entrar(page, dono());
  await page.goto("/equipe-ia");
  await abrirPainelDaNina(page);
  await page.locator("#agente-ligado").click();
  await expect(page.locator("label[for='agente-ligado']")).toHaveText("Desligada");
  await fecharPainelDoAgente(page);

  await page.getByRole("textbox", { name: "Peça algo para a equipe" }).fill("Nina, responde as perguntas em aberto de hoje");
  await page.getByRole("button", { name: "Enviar pedido" }).click();
  const resposta = page.locator("[data-resposta-do-kubo]");
  await expect(resposta.locator("li")).toHaveCount(1, { timeout: 30_000 });
  await expect(resposta.locator("li")).toHaveText("Kubo: Resumo do dia");

  await abrirPainelDaNina(page);
  await page.locator("#agente-ligado").click();
  await expect(page.locator("label[for='agente-ligado']")).toHaveText("Ligada");
});

test("a Sala mostra o dia e a equipe, e leva à página de cada agente", async ({ page }) => {
  test.setTimeout(90_000);
  await entrar(page, dono());
  await page.goto("/equipe-ia");
  await expect(page.getByRole("region", { name: "O dia da loja" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("region", { name: "Escritório da equipe" })).toBeVisible();
  await abrirPainelDaNina(page);
  await page.getByRole("link", { name: "Ver a página de Nina" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Nina" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("region", { name: "Últimos 30 dias" })).toBeVisible();
  await expect(page.locator("#agente-ligado")).toBeVisible();
  await page.goto("/equipe-ia/agentes/duda");
  await expect(page.getByRole("heading", { level: 1, name: "Duda" })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("#agente-ligado")).toBeVisible();
});

test("trocar a logo em Ajustes muda a logo da Sala na hora, em outra aba", async ({ page, context }) => {
  test.setTimeout(90_000);
  await entrar(page, dono());
  await page.goto("/equipe-ia");
  const escritorio = page.getByRole("region", { name: "Escritório da equipe" });
  const letreiro = escritorio.locator("svg image[href='/ML.png']").first();
  await expect(escritorio).toBeVisible({ timeout: 20_000 });
  await expect(letreiro).toHaveCount(0);
  await page.route("**/api/configuracoes-gerais", async (rota) => {
    if (rota.request().method() !== "GET") return rota.continue();
    const resposta = await rota.fetch();
    const corpo = await resposta.json();
    await rota.fulfill({ response: resposta, json: { ...corpo, logoUrl: "/ML.png" } });
  });

  const ajustes = await context.newPage();
  await ajustes.route("**/api/configuracoes-gerais/logo", (rota) => rota.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ logoUrl: "/ML.png" }) }));
  await ajustes.goto("/ajustes");
  await ajustes.locator("#logo-loja").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from("89504e470d0a1a0a", "hex") });
  await expect(ajustes.getByText("Logo da loja atualizada")).toBeVisible();

  await expect(letreiro).toHaveCount(1, { timeout: 10_000 });
  await ajustes.close();
});

test("Caio: a reclamação com prazo curto chega pronta e, com o Caio ligado, a aprovação responde no Mercado Livre", async ({ page }) => {
  test.setTimeout(120_000);
  await entrar(page, dono());
  await page.goto("/equipe-ia/agentes/caio");
  await expect(page.getByRole("heading", { level: 1, name: "Caio" })).toBeVisible({ timeout: 20_000 });
  const rotulo = page.locator("label[for='agente-ligado']");
  if ((await rotulo.innerText()).trim() !== "Ligado") await page.locator("#agente-ligado").click();
  await expect(rotulo).toHaveText("Ligado");
  await esperarProposta(page, /Reclamação do pedido/);
  await page.getByRole("group", { name: "Filtrar" }).getByRole("button", { name: /Reclamações/ }).click();
  await page.getByRole("button", { name: /Reclamação do pedido/ }).first().click();
  await expect(page.getByRole("heading", { name: "Responder reclamação" })).toBeVisible();
  await expect(page.locator("#texto-resposta")).toHaveValue(/foto/);
  await page.getByRole("button", { name: /^Aprovar/ }).first().click();
  await page.getByRole("tab", { name: "Decididas" }).click();
  await expect(page.getByRole("button", { name: /Reclamação do pedido/ }).first()).toContainText("executada", { timeout: 20_000 });
});

test("Beto: aprovar o rascunho cria o pedido de compra e não manda nada ao fornecedor", async ({ page }) => {
  test.setTimeout(90_000);
  await entrar(page, dono());
  await esperarProposta(page, /Comprar Garrafa térmica inox/);
  await page.getByRole("button", { name: /Comprar Garrafa térmica inox/ }).click();
  await expect(page.getByText("Nada é enviado ao fornecedor.", { exact: false }).first()).toBeVisible();
  await page.getByRole("button", { name: "Criar o rascunho" }).click();
  await page.getByRole("tab", { name: "Decididas" }).click();
  await expect(page.getByRole("button", { name: /Comprar Garrafa térmica inox/ })).toContainText("executada", { timeout: 20_000 });
});

test("assinar o Essencial pelo Mercado Pago libera 500 créditos", async ({ page }) => {
  test.setTimeout(90_000);
  await entrar(page, dono());
  await page.goto("/equipe-ia/planos");
  const atual = page.getByRole("region", { name: "Seu plano agora" });
  const saldoAntes = Number((/Saldo de ([\d.]+) créditos/.exec(await atual.innerText())?.[1] ?? "0").replace(/\./g, ""));
  await page.getByRole("button", { name: "Escolher Essencial" }).click();
  await page.waitForURL(/\/equipe-ia\/planos\?assinatura=ok/, { timeout: 30_000 });
  await expect(atual).toContainText("Agora: Essencial", { timeout: 15_000 });
  await expect(atual).toContainText(/Renova em/);
  const saldoDepois = Number((/Saldo de ([\d.]+) créditos/.exec(await atual.innerText())?.[1] ?? "0").replace(/\./g, ""));
  expect(saldoDepois).toBe(saldoAntes + 500);
});

test("contratar a implantação pelo Mercado Pago marca o pedido como pago e aparece em Minha assinatura", async ({ page }) => {
  test.setTimeout(90_000);
  await entrar(page, dono());
  await page.goto("/equipe-ia/planos");
  const secao = page.getByRole("region", { name: "Implantação com a nossa equipe" });
  await secao.getByRole("button", { name: "Contratar a implantação" }).click();
  await secao.getByLabel("Telefone ou e-mail para falarmos com você").fill("11 99999-0000");
  await secao.getByRole("button", { name: "Continuar para o pagamento" }).click();
  await page.waitForURL(/\/equipe-ia\/planos\?implantacao=ok/, { timeout: 30_000 });
  await expect(secao).toContainText("A equipe Skubo vai falar com você", { timeout: 15_000 });
  await page.goto("/assinatura");
  await expect(page.getByText("Tudo o que você contrata")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/Paga, a equipe Skubo vai marcar a primeira chamada/)).toBeVisible();
  await expect(page.getByRole("cell", { name: "Implantação" }).first()).toBeVisible();
});

test("agenda: a rotina da loja escrita em texto mostra o gasto antes de salvar e entra na semana", async ({ page }) => {
  test.setTimeout(90_000);
  await entrar(page, dono());
  await page.goto("/equipe-ia/agenda");
  await expect(page.getByRole("heading", { level: 1, name: "Agenda da equipe" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("region", { name: "Semana" })).toContainText("Resumo do dia");
  await page.getByRole("button", { name: "Nova rotina" }).click();
  await page.getByRole("textbox", { name: "O que e quando" }).fill("toda segunda me mostra o que está parado há 60 dias");
  await page.getByRole("button", { name: "Entender" }).click();
  await expect(page.getByText("0 créditos por mês", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Salvar rotina" }).click();
  const rotinas = page.getByRole("region", { name: /Rotinas da loja/ });
  await expect(rotinas).toContainText("Produtos parados há 60 dias ou mais", { timeout: 15_000 });
});

test("reunião da semana: montar agora mostra as cinco partes e três decisões", async ({ page }) => {
  test.setTimeout(90_000);
  await entrar(page, dono());
  await page.goto("/equipe-ia/reuniao");
  await expect(page.getByRole("heading", { level: 1, name: "Reunião da semana" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Montar agora" }).click();
  await expect(page.getByRole("region", { name: "O que a equipe fez" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("region", { name: "O que você decidiu" })).toBeVisible();
  await expect(page.getByRole("region", { name: "O que falhou" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Três decisões para a próxima semana" }).getByRole("listitem")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Baixar PDF" })).toBeVisible();
});

test("sem crédito, as perguntas que precisam de IA vão para a pessoa, e a recusa pede motivo", async ({ page }) => {
  test.setTimeout(120_000);
  await entrar(page, lojaSemCredito());
  await page.goto("/equipe-ia");
  await abrirPainelDaNina(page);
  await page.locator("#agente-ligado").click();
  await expect(page.locator("label[for='agente-ligado']")).toHaveText("Desligada");
  await page.locator("#agente-ligado").click();
  await expect(page.locator("label[for='agente-ligado']")).toHaveText("Ligada");

  await esperarProposta(page, /café quente/);
  await expect(page.getByRole("button", { name: /café quente/ })).toContainText("para você responder");
  await expect(page.getByRole("button", { name: /Tem estoque\?/ })).not.toContainText("para você responder");

  await page.getByRole("button", { name: /café quente/ }).click();
  await expect(page.locator("#texto-resposta")).toHaveValue("");
  await page.getByRole("button", { name: "Recusar", exact: true }).first().click();
  await page.getByRole("textbox", { name: "Outro motivo" }).fill("Vou responder eu mesmo com a ficha do fabricante");
  await page.getByRole("group", { name: "Motivo da recusa" }).getByRole("button", { name: "Recusar", exact: true }).click();
  await expect(page.getByText("Recusada. A equipe anotou o motivo.")).toBeVisible();
  await page.getByRole("tab", { name: "Decididas" }).click();
  await expect(page.getByRole("button", { name: /café quente/ })).toContainText("recusada");

  await page.goto("/equipe-ia/agentes/duda");
  await expect(page.getByText("Vem no plano Escala.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("link", { name: "Ver os planos", exact: true })).toBeVisible();
  await expect(page.locator("#agente-ligado")).toHaveCount(0);
});

test("admin: mudar o preço para baixo deixa o plano no prejuízo e o simulador trava o salvar", async ({ page }) => {
  test.setTimeout(90_000);
  await entrar(page, "e2e-admin@skubo.test");
  await page.goto("/admin/equipe-ia/planos");
  const salvar = page.getByRole("button", { name: "Salvar nova versão" });
  await expect(page.getByText(/No pior caso, com todos os créditos no custo máximo, sobram/)).toBeVisible({ timeout: 20_000 });
  await page.getByLabel("Preço do Essencial em reais").fill("15");
  await expect(page.getByText(/Essencial: no pior caso, prejuízo de R\$/)).toBeVisible();
  await page.getByLabel("Motivo da mudança").fill("Teste do simulador");
  await expect(salvar).toBeDisabled();
  await page.getByRole("checkbox", { name: "Aceito prejuízo neste plano" }).check();
  await expect(salvar).toBeDisabled();
  await page.getByLabel("Motivo do prejuízo aceito no Essencial").fill("Lançamento para 10 lojas");
  await expect(salvar).toBeEnabled();
});

test("as telas da equipe e do admin cabem na largura, sem rolagem lateral", async ({ page }) => {
  test.setTimeout(90_000);
  const largura = test.info().project.use.viewport?.width ?? 1440;
  const semRolagem = async (rota: string) => {
    await page.goto(rota);
    await page.waitForLoadState("networkidle").catch(() => undefined);
    const total = await page.evaluate(() => document.documentElement.scrollWidth);
    expect({ rota, total }).toEqual({ rota, total: largura });
  };
  await entrar(page, dono());
  for (const rota of ["/equipe-ia", "/equipe-ia/aprovacoes", "/equipe-ia/planos", "/equipe-ia/agenda", "/equipe-ia/reuniao", "/equipe-ia/agentes/nina", "/equipe-ia/agentes/duda"]) await semRolagem(rota);
  await page.context().clearCookies();
  await entrar(page, "e2e-admin@skubo.test");
  for (const rota of ["/admin/equipe-ia", "/admin/equipe-ia/agentes", "/admin/equipe-ia/planos", "/admin/equipe-ia/contas", "/admin/equipe-ia/prontidao"]) await semRolagem(rota);
});

test("o cartão da cena usa o mesmo fundo dos outros cartões, nos temas claro e escuro", async ({ page }) => {
  test.setTimeout(90_000);
  await entrar(page, dono());
  for (const [esquema, tema] of [["light", "claro"], ["dark", "escuro"]] as const) {
    await page.emulateMedia({ colorScheme: esquema });
    await page.goto("/equipe-ia");
    const cartao = page.locator("[data-cartao-cena]");
    await expect(cartao.locator(`[data-tema='${tema}']`)).toBeVisible({ timeout: 20_000 });
    const [daCena, doOutro] = await Promise.all([
      cartao.evaluate((el) => getComputedStyle(el).backgroundColor),
      page.locator("section[aria-labelledby='titulo-esperando']").evaluate((el) => getComputedStyle(el).backgroundColor),
    ]);
    expect(daCena).toBe(doOutro);
  }
  await page.emulateMedia({ colorScheme: "light" });
});

test("com movimento reduzido a Sala não anima nada", async ({ page }) => {
  const animados = () =>
    page.evaluate(() => {
      for (const classe of ["eq-trabalhando", "eq-agora", "eq-olho", "eq-luz-pausa"]) {
        const sonda = document.createElement("div");
        sonda.className = `${classe} sonda-movimento`;
        document.body.appendChild(sonda);
      }
      const ativos = [...document.querySelectorAll<HTMLElement>("[class*='eq-']")].filter((el) => {
        const estilo = getComputedStyle(el);
        return estilo.animationName !== "none" && Number.parseFloat(estilo.animationDuration) > 0.01;
      }).length;
      document.querySelectorAll(".sonda-movimento").forEach((el) => el.remove());
      return ativos;
    });
  await entrar(page, dono());
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/equipe-ia");
  await expect(page.getByRole("region", { name: "O dia da loja" })).toBeVisible({ timeout: 20_000 });
  expect(await animados()).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await animados()).toBe(0);
});
