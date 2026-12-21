import { test, expect, type Page } from "@playwright/test";
import { E2E_SENHA, login } from "./helpers";

const TELAS = [
  "/dashboard",
  "/reposicao",
  "/financeiro",
  "/controle",
  "/produtos",
  "/mercado-livre",
  "/anuncios",
  "/operacao",
  "/saidas",
  "/gestao-pedidos",
];

const TELAS_DE_ENTRADA = ["/login", "/register", "/esqueci-senha", "/planos"];

const TELAS_DO_ADMIN = [
  "/admin",
  "/admin/contas",
  "/admin/usuarios",
  "/admin/pagamentos",
  "/admin/receita",
  "/admin/financeiro",
  "/admin/precos",
  "/admin/creditos",
  "/admin/indicacoes",
  "/admin/emails",
  "/admin/ia/feedback",
  "/admin/agente",
  "/admin/equipe-ia",
  "/admin/auditoria",
];

async function entrarNoAdmin(page: Page) {
  await page.goto("/login");
  await page.locator("#email").fill("e2e-admin@skubo.test");
  await page.locator("#password").fill(E2E_SENHA);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15_000 });
}

async function rotasQueRolam(page: Page, rotas: string[]) {
  const comRolagem: string[] = [];
  for (const rota of rotas) {
    await page.goto(rota);
    await page.waitForLoadState("networkidle");
    const { larguraTela, larguraPagina } = await page.evaluate(() => ({
      larguraTela: window.innerWidth,
      larguraPagina: document.documentElement.scrollWidth,
    }));
    if (larguraPagina > larguraTela + 1) comRolagem.push(`${rota}: ${larguraPagina}px numa tela de ${larguraTela}px`);
  }
  return comRolagem;
}

test("nenhuma tela principal rola para o lado, em nenhum tamanho de tela", async ({ page }) => {
  await login(page);
  expect(await rotasQueRolam(page, TELAS)).toEqual([]);
});

test("as telas de entrada não rolam para o lado, em nenhum tamanho de tela", async ({ page }) => {
  expect(await rotasQueRolam(page, TELAS_DE_ENTRADA)).toEqual([]);
});

test("as telas do admin não rolam para o lado, em nenhum tamanho de tela", async ({ page }) => {
  test.setTimeout(120_000);
  await entrarNoAdmin(page);
  expect(await rotasQueRolam(page, TELAS_DO_ADMIN)).toEqual([]);
});

test.describe("em 768 de largura, com o menu lateral aberto", () => {
  test.use({ viewport: { width: 768, height: 1024 } });
  test.beforeEach(() => {
    test.skip(test.info().project.name !== "desktop-1440x900", "Um projeto basta para a largura de 768");
  });

  test("nenhuma tela principal rola para o lado", async ({ page }) => {
    await login(page);
    expect(await rotasQueRolam(page, TELAS)).toEqual([]);
  });

  test("as telas de entrada não rolam para o lado", async ({ page }) => {
    expect(await rotasQueRolam(page, TELAS_DE_ENTRADA)).toEqual([]);
  });

  test("as telas do admin não rolam para o lado", async ({ page }) => {
    test.setTimeout(120_000);
    await entrarNoAdmin(page);
    expect(await rotasQueRolam(page, TELAS_DO_ADMIN)).toEqual([]);
  });
});
