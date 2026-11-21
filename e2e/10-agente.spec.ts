import path from "node:path";
import { test, expect, type Locator, type Page } from "@playwright/test";

const SENHA = "e2eteste123";
const NOTA_DE_COMPRA = path.resolve("src/modules/agente/__tests__/fixtures/nfe-3-itens.xml");

const projeto = () => test.info().project.name;
const celular = () => (test.info().project.use.viewport?.width ?? 1440) < 640;
const dono = () => `e2e-kubo-${projeto()}@skubo.test`;
const membroDeVendas = () => `e2e-kubo-vendas-${projeto()}@skubo.test`;

async function entrar(page: Page, email: string) {
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(SENHA);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL(/\/(dashboard)?$/, { timeout: 15_000 });
}

function kubo(page: Page): Locator {
  return page.getByRole("dialog", { name: "Kubo" });
}

async function abrirKubo(page: Page) {
  await page.getByTestId("kubo-flutuante").click();
  await expect(kubo(page)).toBeVisible();
  await expect(kubo(page).getByTestId("mensagem-kubo").first()).toBeVisible();
}

async function percentual(page: Page): Promise<number> {
  const texto = await kubo(page).getByTestId("percentual-loja").innerText();
  return Number(/(\d+)%/.exec(texto)?.[1] ?? Number.NaN);
}

async function escrever(dialogo: Locator, texto: string) {
  await dialogo.getByRole("textbox", { name: "Mensagem para o Kubo" }).fill(texto);
  await dialogo.getByRole("button", { name: "Enviar", exact: true }).click();
}

test.describe.configure({ mode: "serial" });

test("conta nova: o Kubo abre sozinho, custo pelo botão, fornecedor por texto e desfazer", async ({ page }) => {
  test.setTimeout(90_000);
  await entrar(page, dono());
  const dialogo = kubo(page);
  await expect(dialogo).toBeVisible({ timeout: 30_000 });
  await expect(dialogo).toContainText("Garrafa Inox 750ml");
  const inicial = await percentual(page);

  await dialogo.getByRole("button", { name: /18,00 do último pedido/ }).click();
  const cartao = dialogo.getByTestId("cartao-salvar");
  await expect(cartao).toContainText("Custo por unidade");
  await expect(cartao).toContainText("18,00");
  await cartao.getByRole("button", { name: "Confirmar" }).click();
  await expect(dialogo.getByText(/^Salvei/)).toHaveCount(1);

  await expect(dialogo.getByTestId("mensagem-kubo").last()).toContainText("De quem você compra o Garrafa Inox 750ml?");
  await escrever(dialogo, "pego com a Casa das Embalagens");
  await expect(dialogo.getByTestId("mensagem-cliente").last()).toContainText("pego com a Casa das Embalagens");
  await expect(cartao).toContainText(/Casa das Embalagens/i);
  await cartao.getByRole("button", { name: "Confirmar" }).click();
  await expect(dialogo.getByText(/^Salvei/)).toHaveCount(2);
  await expect.poll(() => percentual(page)).toBeGreaterThan(inicial);

  await dialogo.getByRole("button", { name: "Desfazer" }).last().click();
  await expect(dialogo.getByText("Desfiz. Voltou como estava.")).toBeVisible();
  await expect(dialogo.getByRole("button", { name: "Desfazer" })).toHaveCount(1);
});

test("dúvida no meio da fila vai para a Ajuda e volta para a pergunta", async ({ page }) => {
  await entrar(page, dono());
  await abrirKubo(page);
  const dialogo = kubo(page);
  await expect(dialogo.getByTestId("pergunta-atual")).toBeVisible();
  const pergunta = await dialogo.getByTestId("mensagem-kubo").last().innerText();

  await escrever(dialogo, "como conecto o Bling?");
  await expect(dialogo.getByRole("tab", { name: "Ajuda" })).toHaveAttribute("aria-selected", "true");
  const resposta = dialogo.getByTestId("resposta-ajuda").last();
  await expect(resposta).toContainText("Bling");
  await expect(resposta).toContainText("Da base:");

  await dialogo.getByRole("button", { name: "Voltar para a pergunta" }).click();
  await expect(dialogo.getByRole("tab", { name: "Configurar" })).toHaveAttribute("aria-selected", "true");
  await expect(dialogo.getByTestId("pergunta-atual")).toBeVisible();
  await expect(dialogo.getByTestId("mensagem-kubo").last()).toHaveText(pergunta);
});

test("nota de compra com 3 itens: 2 casam e 1 vira pergunta", async ({ page }) => {
  await entrar(page, dono());
  await abrirKubo(page);
  const dialogo = kubo(page);
  await dialogo.getByTestId("entrada-nfe").setInputFiles(NOTA_DE_COMPRA);
  await expect(dialogo).toContainText("Achei 3 itens. 2 casaram com seus produtos.");
  const cartao = dialogo.getByTestId("cartao-salvar");
  await expect(cartao).toContainText("12,40");
  await expect(cartao).toContainText("5,00");
  await expect(cartao).toContainText("Itens para eu perguntar depois");
  await cartao.getByRole("button", { name: "Confirmar" }).click();
  await expect(dialogo.getByText(/^Salvei \d+ alterações\./)).toBeVisible();
  await expect(dialogo.getByTestId("mensagem-kubo").last()).toContainText("PORTA COPOS BAMBU & CORTICA");
});

test("membro de vendas não recebe pergunta de custo nem o envio da nota", async ({ page }) => {
  await entrar(page, membroDeVendas());
  await abrirKubo(page);
  const dialogo = kubo(page);
  await expect(dialogo.getByText("Pensando…")).toHaveCount(0);
  await expect(dialogo).not.toContainText("está sem custo");
  await expect(dialogo).not.toContainText("Quanto você paga");
  await expect(dialogo.getByTestId("entrada-nfe")).toHaveCount(0);
});

test("celular: tela cheia, campo visível com o teclado aberto e microfone só com o áudio ligado", async ({ page }) => {
  test.skip(!celular(), "Só no tamanho de celular");
  await entrar(page, dono());
  await abrirKubo(page);
  const dialogo = kubo(page);
  const caixa = await dialogo.boundingBox();
  expect(caixa).not.toBeNull();
  expect(Math.round(caixa!.x)).toBe(0);
  expect(Math.round(caixa!.width)).toBe(390);
  expect(Math.round(caixa!.height)).toBeGreaterThanOrEqual(840);

  const campo = dialogo.getByRole("textbox", { name: "Mensagem para o Kubo" });
  await campo.focus();
  await page.setViewportSize({ width: 390, height: 480 });
  await expect(campo).toBeInViewport();
  const caixaDoCampo = await campo.boundingBox();
  expect(caixaDoCampo!.y + caixaDoCampo!.height).toBeLessThanOrEqual(480);

  const microfone = dialogo.getByRole("button", { name: "Responder por áudio" });
  if (process.env.AGENTE_AUDIO !== "1") {
    await expect(microfone).toHaveCount(0);
    await expect(campo).toHaveAttribute("placeholder", "Escreva sua resposta");
  } else {
    const temMicrofone = await page.evaluate(
      () =>
        "SpeechRecognition" in window ||
        "webkitSpeechRecognition" in window ||
        (typeof MediaRecorder !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function")
    );
    if (temMicrofone) await expect(microfone).toBeVisible();
  }
  const largura = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(largura).toBeLessThanOrEqual(392);
});

test("admin testa uma resposta sem gravar e vê a prévia do texto editado", async ({ page }) => {
  await entrar(page, "e2e-admin@skubo.test");
  await page.goto("/admin/agente/testar");
  await page.getByPlaceholder("Buscar conta por e-mail ou nome").fill("e2e-kubo-teste");
  const conta = page.getByRole("combobox", { name: "Conta" });
  await expect(conta.locator("option", { hasText: "e2e-kubo-teste@skubo.test" })).toHaveCount(1);
  await conta.selectOption({ index: 1 });
  const perguntaDeCusto = page.getByRole("button", { name: /Garrafa Inox 750ml.*sem custo/ });
  await perguntaDeCusto.click();
  await page.getByRole("textbox", { name: "Resposta de teste" }).fill("uns 18 reais");
  await page.getByRole("button", { name: "Ver como seria lido" }).click();
  const resultado = page.getByTestId("resultado-teste");
  await expect(resultado).toContainText("RESPOSTA por REGRA");
  await expect(resultado).toContainText("Cartão que o cliente veria");
  await expect(resultado).toContainText("18,00");

  await page.reload();
  await page.getByPlaceholder("Buscar conta por e-mail ou nome").fill("e2e-kubo-teste");
  await page.getByRole("combobox", { name: "Conta" }).selectOption({ index: 1 });
  await expect(page.getByRole("button", { name: /Garrafa Inox 750ml.*sem custo/ })).toBeVisible();

  await page.goto("/admin/agente/perguntas");
  const texto = page.getByRole("textbox", { name: "Texto de Custo do produto" });
  await texto.fill("Quanto custa o {produto} pra você?");
  const previa = page.getByTestId("previa-custo");
  await expect(previa).toContainText("Quanto custa o ");
  await expect(previa).toContainText("pra você?");
  await expect(previa).not.toContainText("{produto}");
});
