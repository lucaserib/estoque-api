import { test, expect, type Page } from "@playwright/test";

const LIGADA = process.env.TESTE_COM_CARTAO === "1";
const SENHA = "e2eteste123";

function semEspacoDuro(texto: string): string {
  return texto.replace(/ /g, " ");
}

function reais(centavos: number): string {
  return semEspacoDuro((centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
}

function emailUnico(prefixo: string): string {
  return `${prefixo}-${test.info().project.name}-${Date.now()}@skubo.test`;
}

async function entrar(page: Page, email: string) {
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(SENHA);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
}

async function textoDaPagina(page: Page): Promise<string> {
  return semEspacoDuro(await page.locator("body").innerText());
}

test.describe("nenhuma tela diz que o teste dispensa cartão", () => {
  test("login, cadastro, planos e manual", async ({ page }) => {
    for (const rota of ["/login", "/register", "/planos"]) {
      await page.goto(rota);
      await page.waitForLoadState("networkidle");
      expect(await textoDaPagina(page), rota).not.toMatch(/sem cart[aã]o/i);
    }
    const descricao = await page.locator('meta[name="description"]').getAttribute("content");
    expect(descricao ?? "").not.toMatch(/sem cart[aã]o/i);
  });
});

test.describe("teste com cartão desligado: o cadastro segue como hoje", () => {
  test.skip(LIGADA, "Este bloco confere o estado padrão, sem TESTE_COM_CARTAO");

  test("cadastro e planos não falam de cartão, e a conta nova usa o app sem cartão", async ({ page, request }) => {
    await page.goto("/register");
    await expect(page.getByText(/7 dias grátis\./).first()).toBeVisible();
    await expect(page.getByTestId("aviso-cartao")).toHaveCount(0);
    await page.goto("/planos");
    await expect(page.getByTestId("aviso-cartao")).toHaveCount(0);

    const email = emailUnico("sem-cartao");
    const cadastro = await request.post("/api/register", {
      data: { email, name: "Loja Sem Cartão", password: SENHA, aceitouTermos: true, nomeLoja: "Loja Sem Cartão", faixaPedidosMes: "ATE_30" },
    });
    expect(cadastro.ok()).toBe(true);
    await entrar(page, email);
    await expect(page).not.toHaveURL(/\/assinatura/, { timeout: 20_000 });
    const status = await (await page.request.get("/api/mercadopago/status")).json();
    expect(status.situacao).toMatchObject({ status: "TESTE", podeUsar: true, cartaoPendente: false });
  });
});

test.describe("teste com cartão ligado", () => {
  test.skip(!LIGADA, "Roda com TESTE_COM_CARTAO=1 no build e no servidor");

  test("cadastro e planos dizem que o cartão é pedido, quando e de quanto é a primeira cobrança e como cancelar", async ({ page }) => {
    const planos = await (await page.request.get("/api/planos")).json();
    const primeira = reais(planos.precos.primeiroMesCentavos ?? planos.precos.mensalCentavos);

    for (const rota of ["/register", "/planos"]) {
      await page.goto(rota);
      if (rota === "/register" && (test.info().project.use.viewport?.width ?? 1440) < 640) {
        await page.locator("#email").fill(emailUnico("passo"));
        await page.locator("#name").fill("Loja do Celular");
        await page.locator("#password").fill(SENHA);
        await page.locator("#whatsapp").fill("(11) 98888-7777");
        await page.getByRole("button", { name: "Continuar" }).click();
      }
      const aviso = page.getByTestId("aviso-cartao");
      await expect(aviso, rota).toBeVisible();
      const texto = semEspacoDuro(await aviso.innerText());
      expect(texto).toContain("pedimos um cartão no Mercado Pago");
      expect(texto).toContain("só acontece");
      expect(texto).toContain(primeira);
      expect(texto).toContain(`${planos.diasTeste} dias depois`);
      expect(texto).toContain("cancelar antes em Assinatura");
    }
  });

  test("conta nova informa o cartão, usa o app, recebe a data da cobrança e cancela antes, sem cobrança", async ({ page, request }) => {
    const email = emailUnico("com-cartao");
    const cadastro = await request.post("/api/register", {
      data: { email, name: "Loja Com Cartão", password: SENHA, aceitouTermos: true, nomeLoja: "Loja Com Cartão", faixaPedidosMes: "ATE_30" },
    });
    expect(cadastro.ok()).toBe(true);

    await entrar(page, email);
    await expect(page).toHaveURL(/\/assinatura/, { timeout: 20_000 });
    const passo = page.getByTestId("passo-do-cartao");
    await expect(passo).toBeVisible();
    await expect(passo).toContainText("Falta o cartão para começar o teste");
    await expect(passo).toContainText("a primeira cobrança só acontece");

    await page.goto("/");
    await expect(page).toHaveURL(/\/assinatura/);

    await page.getByRole("button", { name: "Informar o cartão para o plano mensal" }).click();
    await expect(page).toHaveURL(/\/assinatura/, { timeout: 20_000 });
    const primeira = page.getByTestId("primeira-cobranca");
    await expect(primeira).toBeVisible({ timeout: 20_000 });
    await expect(primeira).toContainText("Cartão confirmado");

    const status = await (await page.request.get("/api/mercadopago/status")).json();
    expect(status.situacao).toMatchObject({ status: "ATIVA", podeUsar: true, cartaoPendente: false });
    expect(status.situacao.primeiraCobrancaEm).toBeTruthy();
    const fimDoTeste = new Date(status.situacao.primeiraCobrancaEm);
    expect(fimDoTeste.getTime()).toBeGreaterThan(Date.now() + 6 * 24 * 60 * 60 * 1000);
    expect(semEspacoDuro(await primeira.innerText())).toContain(reais(status.primeiraCobrancaCentavos));

    const cobrancas = await (await page.request.get("/api/assinatura/linhas")).json().catch(() => null);
    expect(JSON.stringify(cobrancas ?? {})).not.toMatch(/"status":"approved"/);

    await page.goto("/");
    await expect(page).not.toHaveURL(/\/assinatura/, { timeout: 20_000 });

    await page.goto("/assinatura");
    await page.getByTestId("primeira-cobranca").getByRole("button", { name: "Cancelar antes da cobrança" }).click();
    const dialogo = page.getByRole("alertdialog").or(page.getByRole("dialog"));
    await expect(dialogo).toContainText("Nada será cobrado");
    await dialogo.getByRole("button", { name: "Cancelar antes da cobrança" }).click();
    await expect(page.getByText("Cancelado antes da cobrança. Nada será cobrado.")).toBeVisible();

    const depois = await (await page.request.get("/api/mercadopago/status")).json();
    expect(depois.situacao).toMatchObject({ status: "CANCELADA", podeUsar: true });
    expect(new Date(depois.situacao.periodoTerminaEm).getTime()).toBe(fimDoTeste.getTime());
    await expect(page.getByText(/Assinatura cancelada\. Você usa até/)).toBeVisible();
  });
});
