import { test, expect, type Browser, type Page } from "@playwright/test";
import { E2E_EMAIL, E2E_SENHA } from "./helpers";

const LIGADA = process.env.EQUIPE_IA_DEGUSTACAO_GERAL === "1";
const FRASE = "Estoque, lucro e uma equipe de IA para a sua loja do Mercado Livre.";
const PROVAS = [
  "O que vai faltar, antes da próxima compra chegar",
  "Quanto sobra em cada venda, com tarifa, frete e imposto",
  "Anúncios e campanhas do Mercado Ads com o lucro na conta",
  "Kubo e Nina na sua equipe de IA, esperando o seu ok",
];

const semPainel = () => (test.info().project.use.viewport?.width ?? 1440) < 1024;

function reais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " ");
}

async function precoMensal(page: Page): Promise<string> {
  const planos = await (await page.request.get("/api/planos")).json();
  return `A partir de ${reais(planos.precos.mensalCentavos)} por mês.`;
}

async function entrarComo(page: Page, email: string, destino: RegExp = /\/(dashboard|comecar)?$/) {
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(E2E_SENHA);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(destino, { timeout: 20_000 });
}

async function novaPagina(browser: Browser) {
  const contexto = await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport: test.info().project.use.viewport });
  return contexto.newPage();
}

async function rotasQueRolam(page: Page, rotas: string[]) {
  const comRolagem: string[] = [];
  for (const rota of rotas) {
    await page.goto(rota);
    await page.waitForLoadState("networkidle");
    const { larguraTela, larguraPagina } = await page.evaluate(() => ({ larguraTela: window.innerWidth, larguraPagina: document.documentElement.scrollWidth }));
    if (larguraPagina > larguraTela + 1) comRolagem.push(`${rota}: ${larguraPagina}px numa tela de ${larguraTela}px`);
  }
  return comRolagem;
}

test.describe("degustação geral desligada: o site e o app ficam como eram", () => {
  test.skip(LIGADA, "Este bloco confere o estado padrão, sem EQUIPE_IA_DEGUSTACAO_GERAL");

  test("entrada, planos e vitrine não anunciam a equipe incluída", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByTestId("preco-da-entrada")).toHaveCount(0);
    await expect(page.getByTestId("chamada-da-entrada")).toHaveCount(0);
    await expect(page.getByText("Estoque, lucro e equipe de IA para quem vende no Mercado Livre.")).toBeVisible();
    if (!semPainel()) await expect(page.getByRole("heading", { name: "O estoque e o lucro da sua loja, num cubo só." })).toBeVisible();

    await page.goto("/register");
    await expect(page.getByText(/Comece a controlar seu estoque em minutos\./)).toBeVisible();

    await page.goto("/planos");
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(FRASE);
    await expect(page.getByTestId("preco-da-oferta")).toHaveCount(0);
    await expect(page.getByTestId("equipe-incluida")).toHaveCount(0);
    await expect(page.getByTestId("frente-equipe")).toHaveCount(0);

    await page.goto("/planos/equipe-ia");
    await expect(page.getByTestId("incluida-na-vitrine")).toHaveCount(0);
    await expect(page.getByText(/contratada à parte da assinatura do Skubo/)).toBeVisible();
  });

  test("loja fora da lista não recebe o texto novo; loja da lista recebe", async ({ browser }) => {
    test.skip(test.info().project.name !== "desktop-1440x900", "Um tamanho de tela basta");
    const fora = await novaPagina(browser);
    await entrarComo(fora, E2E_EMAIL);
    expect(await (await fora.request.get("/api/equipe-ia/incluida")).json()).toEqual({ equipe: null });
    await fora.goto("/assinatura");
    await expect(fora.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(fora.getByTestId("passo-seguinte-equipe")).toHaveCount(0);
    await fora.context().close();

    const naLista = await novaPagina(browser);
    await entrarComo(naLista, "e2e-equipe-desktop-1440x900@skubo.test", /\/(dashboard|comecar|equipe-ia)?$/);
    const corpo = await (await naLista.request.get("/api/equipe-ia/incluida")).json();
    expect(corpo.equipe?.nomes).toBe("Kubo e Nina");
    await naLista.context().close();
  });
});

test.describe("degustação geral ligada: estoque, lucro e uma equipe de IA", () => {
  test.skip(!LIGADA, "Só com EQUIPE_IA_DEGUSTACAO_GERAL=1 no build e no servidor");

  test("entrada mostra a frase, o preço da configuração e as três frentes", async ({ page }) => {
    const preco = await precoMensal(page);
    await page.goto("/login");
    if (semPainel()) {
      await expect(page.getByTestId("chamada-da-entrada")).toHaveText(`${FRASE} ${preco}`);
    } else {
      await expect(page.getByRole("heading", { name: FRASE })).toBeVisible();
      await expect(page.getByTestId("preco-da-entrada")).toHaveText(preco);
      for (const prova of PROVAS) await expect(page.getByText(prova)).toBeVisible();
      await expect(page.getByTestId("chamada-da-entrada")).toBeHidden();
    }
    await expect(page.getByText("num cubo só")).toHaveCount(0);

    await page.goto("/register");
    await expect(page.getByRole("main").getByText(preco)).toBeVisible();
    await expect(page.getByText(/controlar seu estoque em minutos/)).toHaveCount(0);
    if (semPainel()) await expect(page.getByTestId("chamada-da-entrada")).toHaveText(FRASE);
    await expect(page).toHaveTitle(/estoque, lucro e uma equipe de IA para a sua loja do Mercado Livre/);
  });

  test("planos: frase, preço, três frentes, equipe incluída nos dois planos e a Equipe IA como passo seguinte", async ({ page }) => {
    const preco = await precoMensal(page);
    await page.goto("/planos");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(FRASE);
    await expect(page.getByTestId("preco-da-oferta")).toHaveText(preco);
    for (const frente of ["falta", "sobra", "anuncios", "equipe"]) await expect(page.getByTestId(`frente-${frente}`)).toBeVisible();
    await expect(page.getByTestId("frente-anuncios")).toContainText("atualizado todo dia");
    const incluida = page.getByTestId("equipe-incluida");
    await expect(incluida).toHaveCount(2);
    await expect(incluida.first()).toHaveText(/^Kubo e Nina incluídos, com \d+ créditos por mês$/);
    await expect(page.getByRole("heading", { name: "Passo seguinte: os planos da Equipe IA" })).toBeVisible();
    await expect(page.getByText(/Os outros 5 agentes entram nos planos da Equipe IA\./)).toBeVisible();

    await page.getByRole("link", { name: "Conhecer a equipe" }).click();
    await expect(page).toHaveURL(/\/planos\/equipe-ia/);
    await expect(page.getByTestId("incluida-na-vitrine")).toContainText("Kubo e Nina já vêm na assinatura do Skubo");
    await expect(page.getByTestId("incluida-na-vitrine")).toContainText(preco);
    await expect(page.getByText(/liberada aos poucos/)).toHaveCount(0);
    await expect(page.getByText(/Os planos abaixo aumentam a equipe e os créditos\./)).toBeVisible();
    await expect(page.getByText(/contratada à parte/)).toHaveCount(0);
  });

  test("dentro do app: Configurar minha loja, o tour e a assinatura apresentam Kubo e Nina com os créditos da oferta", async ({ page }) => {
    await entrarComo(page, E2E_EMAIL);
    const planos = await (await page.request.get("/api/equipe-ia/planos")).json();
    const creditos = planos.planos.find((p: { incluido: boolean }) => p.incluido).creditosMes as number;
    const frase = `Kubo e Nina incluídos, com ${creditos} créditos por mês`;

    await page.goto("/comecar");
    await expect(page.getByTestId("equipe-incluida")).toHaveText(`${frase}.`);

    await page.evaluate(() => window.dispatchEvent(new Event("skubo:abrir-tour")));
    const tour = page.getByRole("dialog", { name: "Tour de introdução ao Skubo" });
    await expect(tour.getByRole("heading", { level: 2 }).last()).toHaveText(FRASE.slice(0, -1));
    await tour.getByRole("button", { name: "Próximo" }).click();
    await expect(tour.getByRole("heading", { level: 2 }).last()).toHaveText("Kubo e Nina já fazem parte da sua assinatura");
    await expect(tour).toContainText(`São ${creditos} créditos por mês`);
    await expect(tour).toContainText(`uma resposta gasta ${planos.gastoPorTrabalho.resposta} crédito`);
    await tour.getByRole("button", { name: "Pular" }).click();
    await expect(tour).toBeHidden();

    await page.goto("/assinatura");
    await expect(page.getByTestId("passo-seguinte-equipe")).toContainText("Os outros 5 agentes entram nos planos da Equipe IA.");
    await expect(page.getByTestId("passo-seguinte-equipe").getByRole("link", { name: "Ver os planos da Equipe IA" })).toHaveAttribute("href", "/equipe-ia/planos");

    await page.goto("/equipe-ia/planos");
    await expect(page.getByLabel("Seu plano agora")).toContainText(`Kubo e Nina incluídos na assinatura do Skubo, com ${creditos} créditos por mês.`);
  });

  test("teste vencido: os dois planos mostram a equipe incluída e o passo seguinte abre a vitrine", async ({ browser }) => {
    test.skip(test.info().project.name === "desktop-1366x680", "Dois tamanhos de tela bastam");
    const dono = await novaPagina(browser);
    await entrarComo(dono, "e2e-vencida@skubo.test", /\/assinatura/);
    await expect(dono.getByText(/Seu teste grátis terminou/)).toBeVisible();
    await expect(dono.getByTestId("equipe-incluida")).toHaveCount(2);
    await expect(dono.getByTestId("equipe-incluida").first()).toHaveText(/^Kubo e Nina incluídos, com \d+ créditos por mês$/);
    await expect(dono.getByTestId("passo-seguinte-equipe").getByRole("link")).toHaveAttribute("href", "/planos/equipe-ia#planos");
    await dono.context().close();
  });

  test("preço novo no admin chega à tela de entrada sem novo build", async ({ browser }) => {
    test.skip(test.info().project.name !== "desktop-1440x900", "Admin em um tamanho de tela");
    const admin = await novaPagina(browser);
    const visitante = await novaPagina(browser);
    await entrarComo(admin, "e2e-admin@skubo.test", /^(?!.*\/login)/);
    const leitura = await admin.request.get("/api/admin/comercial/configuracao");
    expect(leitura.status()).toBe(200);
    const { atual } = await leitura.json();
    const novo = atual.precoMensalCentavos + 100;
    try {
      const gravou = await admin.request.put("/api/admin/comercial/configuracao", { data: { configuracao: { ...atual, precoMensalCentavos: novo }, motivo: "e2e: preço na tela de entrada" } });
      expect(gravou.status()).toBe(200);
      await expect
        .poll(async () => {
          await visitante.goto("/login");
          return (await visitante.getByTestId("preco-da-entrada").innerText()).replace(/\u00a0/g, " ");
        })
        .toBe(`A partir de ${reais(novo)} por mês.`);
    } finally {
      await admin.request.put("/api/admin/comercial/configuracao", { data: { configuracao: atual, motivo: "e2e: volta o preço" } });
      await admin.context().close();
      await visitante.context().close();
    }
  });

  test("as telas da oferta não rolam para o lado", async ({ page }) => {
    expect(await rotasQueRolam(page, ["/login", "/register", "/planos", "/planos/equipe-ia"])).toEqual([]);
    await entrarComo(page, E2E_EMAIL);
    expect(await rotasQueRolam(page, ["/comecar", "/assinatura", "/equipe-ia/planos"])).toEqual([]);
  });
});
