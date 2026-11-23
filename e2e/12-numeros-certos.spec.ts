import { test, expect, type Page } from "@playwright/test";

const SENHA = "e2eteste123";
const PROJETOS = ["desktop-1440x900", "desktop-1366x680", "mobile-390x844"];

const projeto = () => test.info().project.name;
const conta = () => `e2e-numeros-${projeto()}@skubo.test`;
const prefixo = () => `num${PROJETOS.indexOf(projeto()) + 1}`;

async function entrar(page: Page) {
  await page.goto("/login");
  await page.locator("#email").fill(conta());
  await page.locator("#password").fill(SENHA);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL(/\/(dashboard)?$/, { timeout: 15_000 });
}

test.describe.configure({ mode: "serial" });

test("venda abaixo de R$ 79 com frete pago pelo comprador não fica negativa e mostra de onde veio o lucro", async ({ page }) => {
  await entrar(page);
  await page.goto("/financeiro/vendas");
  const linha = page.getByRole("row", { name: /Copo Barato/ }).first();
  await expect(linha).toBeVisible({ timeout: 30_000 });
  const origem = linha.getByRole("button", { name: "De onde veio: Lucro da venda" });
  await expect(origem).toContainText("8,47");
  await origem.click();
  const conta = page.getByRole("dialog").filter({ hasText: "Lucro da venda" });
  await expect(conta).toContainText("pago pelo comprador");
  await expect(conta).toContainText("informado pelo contador");
  await expect(conta).toContainText("sobre produto + frete do comprador");
});

test("marcar produto fora de linha tira ele da reposição e do Kubo", async ({ page }) => {
  await entrar(page);
  const garrafaId = `${prefixo()}-garrafa`;
  const antes = await (await page.request.get("/api/replenishment/batch-analysis")).json();
  expect(antes.results.find((r: { produtoId: string }) => r.produtoId === garrafaId)?.reposicaoLocal.necessaria).toBe(true);
  const kuboAntes = await (await page.request.post("/api/agente/sessao", { data: { origem: "BOTAO_TELA", perguntaChave: `ean:${garrafaId}` } })).json();
  expect(kuboAntes.pergunta?.chave).toBe(`ean:${garrafaId}`);

  await page.goto("/produtos");
  const linha = page.getByRole("row", { name: /Garrafa que vai sair/ }).first();
  await expect(linha).toBeVisible({ timeout: 30_000 });
  await linha.hover();
  await linha.getByRole("button", { name: "Marcar como fora de linha" }).click();
  await expect(page.getByText(/marcado como fora de linha/)).toBeVisible();
  await expect(linha).toContainText("Fora de linha");

  const depois = await (await page.request.get("/api/replenishment/batch-analysis")).json();
  expect(depois.results.some((r: { produtoId: string }) => r.produtoId === garrafaId)).toBe(false);
  const kuboDepois = await (await page.request.post("/api/agente/sessao", { data: { origem: "BOTAO_TELA", perguntaChave: `ean:${garrafaId}` } })).json();
  expect(kuboDepois.pergunta?.chave ?? "").not.toBe(`ean:${garrafaId}`);

  await linha.getByRole("button", { name: "Voltar para a linha" }).click();
  await expect(page.getByText(/voltou para a linha/)).toBeVisible();
});

test("tela de Mercado Ads mostra a recomendação com foco em lucro", async ({ page }) => {
  await entrar(page);
  await page.goto("/anuncios");
  await expect(page.getByRole("heading", { name: "Mercado Ads" })).toBeVisible();
  await expect(page.getByText(/Está dando prejuízo/).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Campanha do copo")).toBeVisible();
  await page.getByRole("button", { name: /De onde veio: ROAS de equilíbrio/ }).first().click();
  await expect(page.getByRole("dialog").filter({ hasText: "ROAS de equilíbrio" })).toContainText("preço");
});

test("Kubo junta os produtos sem custo do mesmo fornecedor numa pergunta só", async ({ page }) => {
  await entrar(page);
  const sessao = await (await page.request.post("/api/agente/sessao", { data: { origem: "BOTAO_TELA", perguntaChave: "custo-lote" } })).json();
  expect(sessao.pergunta?.chave).toMatch(/^custo-lote:/);
  expect(sessao.pergunta?.texto).toContain("3 produtos da Distribuidora Lote");
  expect(sessao.pergunta?.botoes.map((b: { rotulo: string }) => b.rotulo)).toEqual(expect.arrayContaining(["Preencher a lista", "Vou mandar o XML"]));
  expect(sessao.pergunta?.campos).toHaveLength(3);
});
