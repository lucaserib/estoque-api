import { test, expect, type Page } from "@playwright/test";

const SENHA = "e2eteste123";
const PROJETOS = ["desktop-1440x900", "desktop-1366x680", "mobile-390x844"];

const projeto = () => test.info().project.name;
const conta = () => `e2e-prazos-${projeto()}@skubo.test`;
const prefixo = () => `prz${PROJETOS.indexOf(projeto()) + 1}`;

interface ItemDaLista {
  produtoId: string;
  prazo: { acao: string | null; situacao: string | null; aproximada: boolean; agirAteTexto: string | null; consequencia: string | null } | null;
  envioAberto: { id: string; situacao: string } | null;
}

async function entrar(page: Page) {
  await page.goto("/login");
  await page.locator("#email").fill(conta());
  await page.locator("#password").fill(SENHA);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL(/\/(dashboard)?$/, { timeout: 15_000 });
}

async function itensDaReposicao(page: Page): Promise<ItemDaLista[]> {
  return (await (await page.request.get("/api/replenishment/batch-analysis")).json()).results;
}

async function garrafa(page: Page): Promise<ItemDaLista> {
  const item = (await itensDaReposicao(page)).find((r) => r.produtoId === `${prefixo()}-garrafa`);
  if (!item) throw new Error("A garrafa do Full não está na lista da Reposição");
  return item;
}

async function quadroDeReposicao(page: Page): Promise<{ id: string; colunas: Array<{ id: string; nome: string }> }> {
  const inicio = await (await page.request.get("/api/operacao/inicio")).json();
  const quadro = inicio.quadros.find((q: { nome: string }) => q.nome === "Reposição e envios");
  if (!quadro) throw new Error("O quadro Reposição e envios não existe");
  return quadro;
}

function diaDaqui(dias: number): string {
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  return new Date(new Date(`${hoje}T12:00:00Z`).getTime() + dias * 86_400_000).toISOString().slice(0, 10);
}

async function rolaDeLado(page: Page): Promise<string | null> {
  await page.waitForLoadState("networkidle");
  const { larguraTela, larguraPagina } = await page.evaluate(() => ({ larguraTela: window.innerWidth, larguraPagina: document.documentElement.scrollWidth }));
  return larguraPagina > larguraTela + 1 ? `${page.url()}: ${larguraPagina}px numa tela de ${larguraTela}px` : null;
}

const TITULO_DO_ENVIO = /Agendar envio ao Full até \d{2}\/\d{2}: 1 produto, \d+ un\./;

test.describe.configure({ mode: "serial" });

test("a Reposição mostra Agir até, com a data por extenso, a ação e a consequência", async ({ page }) => {
  await entrar(page);
  const item = await garrafa(page);
  expect(item.prazo).toMatchObject({ acao: "AGENDAR_ENVIO", situacao: "ESTA_SEMANA", aproximada: false });
  expect(item.prazo?.agirAteTexto).toMatch(/^até (segunda|terça|quarta|quinta|sexta|sábado|domingo), \d{2}\/\d{2}$/);
  expect(item.envioAberto).not.toBeNull();

  await page.goto("/reposicao");
  await expect(page.getByText("Agir até", { exact: true }).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("filtro-situacao")).toBeVisible();
  const linha = page.locator(`[data-testid="item-da-reposicao"][data-produto-id="${prefixo()}-garrafa"]`);
  await expect(linha).toBeVisible();
  const celula = linha.getByTestId("agir-ate");
  await expect(celula).toContainText(item.prazo!.agirAteTexto!);
  await expect(celula).toContainText("agendar envio");
  await expect(celula).toContainText("Esta semana");
  await expect(celula).toContainText(/Senão zera no Full a partir de/);
  await expect(linha.getByTestId("ver-o-envio")).toHaveAttribute("href", `/reposicao/envios/${item.envioAberto!.id}`);

  const caneca = page.locator(`[data-testid="item-da-reposicao"][data-produto-id="${prefixo()}-caneca"]`);
  await expect(caneca.getByTestId("agir-ate")).toContainText("comprar");
  await expect(caneca.getByTestId("agir-ate")).toContainText(/Senão fica sem estoque a partir de/);
});

test("o detalhe do produto traz a linha do tempo: hoje, agendar até, despachar até, disponível até e acaba", async ({ page }) => {
  await entrar(page);
  await page.goto("/reposicao");
  const linha = page.locator(`[data-testid="item-da-reposicao"][data-produto-id="${prefixo()}-garrafa"]`);
  await linha.getByRole("button", { name: "Detalhes" }).click();
  const tempo = page.getByTestId("linha-do-tempo");
  await expect(tempo).toBeVisible({ timeout: 15_000 });
  await expect(tempo.locator("li")).toHaveCount(5);
  for (const rotulo of ["Hoje", "Agendar até", "Despachar até", "Disponível até", "Acaba"]) await expect(tempo).toContainText(rotulo);
  await expect(page.getByTestId("venda-por-dia")).toContainText("Full: 12 por dia");
});

test("o quadro Reposição e envios existe, com o cartão do envio e o da compra em Para fazer", async ({ page }) => {
  await entrar(page);
  const quadro = await quadroDeReposicao(page);
  expect(quadro.colunas.map((c) => c.nome)).toEqual(["Para fazer", "Marcado", "A caminho", "Chegou"]);
  await page.goto(`/operacao/quadros/${quadro.id}`);
  const paraFazer = page.getByRole("region", { name: "Coluna Para fazer" });
  await expect(paraFazer.getByTestId("cartao-tarefa").filter({ hasText: TITULO_DO_ENVIO })).toBeVisible({ timeout: 30_000 });
  await expect(paraFazer.getByTestId("cartao-tarefa").filter({ hasText: /Comprar até \d{2}\/\d{2} de Aurora Importados: 1 produto/ })).toBeVisible();
});

test("em Ajustes, o exemplo dos prazos muda enquanto a pessoa digita", async ({ page }) => {
  await entrar(page);
  await page.goto("/ajustes");
  const prazos = page.getByTestId("prazos-da-loja");
  await expect(prazos).toBeVisible({ timeout: 30_000 });
  await expect(prazos.getByText("Reposição e envios ao Full", { exact: true })).toBeVisible();
  const exemplo = page.getByTestId("exemplo-dos-prazos");
  await expect(exemplo).toContainText(/Com estes prazos, um produto que acaba em .* precisa ser agendado até /);
  const antes = await exemplo.textContent();
  await page.locator("#prazo-dias-agenda").fill("6");
  await expect(exemplo).not.toHaveText(antes ?? "");
  await page.locator("#prazo-dias-agenda").fill("2");
  await expect(exemplo).toHaveText(antes ?? "");
});

test("mover o cartão para Marcado pede a data; desistir deixa o cartão onde estava", async ({ page }) => {
  await entrar(page);
  const quadro = await quadroDeReposicao(page);
  await page.goto(`/operacao/quadros/${quadro.id}`);
  const paraFazer = page.getByRole("region", { name: "Coluna Para fazer" });
  await expect(paraFazer.getByTestId("cartao-tarefa").filter({ hasText: TITULO_DO_ENVIO })).toHaveCount(1, { timeout: 30_000 });

  await page.getByRole("button", { name: /^Mover Agendar envio ao Full/ }).click();
  await page.getByRole("menuitem", { name: "Marcado" }).click();
  const dialogo = page.getByTestId("dialogo-do-envio");
  await expect(dialogo).toBeVisible();
  await expect(dialogo).toHaveAttribute("data-modo", "agendar");
  await expect(dialogo).toContainText("Para que dia ficou agendado?");
  await dialogo.getByRole("button", { name: "Agora não" }).click();
  await expect(dialogo).toHaveCount(0);
  await expect(paraFazer.getByTestId("cartao-tarefa").filter({ hasText: TITULO_DO_ENVIO })).toHaveCount(1);
  expect((await garrafa(page)).envioAberto?.situacao).toBe("A_AGENDAR");
});

test("data agendada tardia gera o aviso no quadro e na página do envio", async ({ page }) => {
  await entrar(page);
  const quadro = await quadroDeReposicao(page);
  const envioId = (await garrafa(page)).envioAberto!.id;
  await page.goto(`/operacao/quadros/${quadro.id}`);
  await expect(page.getByRole("button", { name: /^Mover Agendar envio ao Full/ })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: /^Mover Agendar envio ao Full/ }).click();
  await page.getByRole("menuitem", { name: "Marcado" }).click();
  const dialogo = page.getByTestId("dialogo-do-envio");
  await dialogo.locator('input[name="dataAgendada"]').fill(diaDaqui(20));
  await dialogo.locator('input[name="numeroEnvioMl"]').fill("55123");
  await dialogo.getByRole("button", { name: "Confirmar agendamento" }).click();
  await expect(dialogo).toHaveCount(0);
  await expect(page.getByText(/depois que .* zera no Full/).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("region", { name: "Coluna Marcado" }).getByTestId("cartao-tarefa").filter({ hasText: /Envio ao Full agendado para \d{2}\/\d{2}/ })).toHaveCount(1);
  expect((await garrafa(page)).envioAberto?.situacao).toBe("AGENDADO");

  await page.goto(`/reposicao/envios/${envioId}`);
  await expect(page.getByTestId("envio-situacao")).toContainText("Agendado", { timeout: 30_000 });
  await expect(page.getByTestId("envio-alerta")).toContainText(/Fica \d+ dias? sem estoque/);
  await expect(page.getByTestId("envio-alerta")).toContainText("antecipar a data");
  await expect(page.getByTestId("envio-numero-ml")).toContainText("55123");
  await expect(page.getByTestId("envio-frase-fixa")).toContainText("O Skubo não cria o envio nem agenda no Mercado Livre");
});

test("na página do envio, remarcar para uma data que chega a tempo tira o aviso, e Despachei leva o cartão para A caminho", async ({ page }) => {
  await entrar(page);
  const quadro = await quadroDeReposicao(page);
  const envioId = (await garrafa(page)).envioAberto!.id;
  await page.goto(`/reposicao/envios/${envioId}`);
  await expect(page.getByTestId("envio-alerta")).toBeVisible({ timeout: 30_000 });

  await page.getByRole("button", { name: "Agendei" }).click();
  const agendar = page.getByTestId("dialogo-do-envio");
  await expect(agendar).toHaveAttribute("data-modo", "agendar");
  await agendar.locator('input[name="dataAgendada"]').fill(diaDaqui(1));
  await agendar.getByRole("button", { name: "Confirmar agendamento" }).click();
  await expect(agendar).toHaveCount(0);
  await expect(page.getByTestId("envio-alerta")).toHaveCount(0);
  await expect(page.getByTestId("envio-agendado-para")).toBeVisible();

  await page.getByRole("button", { name: "Despachei" }).click();
  const despachar = page.getByTestId("dialogo-do-envio");
  await expect(despachar).toHaveAttribute("data-modo", "despachar");
  await expect(despachar.locator('input[name="dataDespacho"]')).toHaveValue(diaDaqui(0));
  await despachar.getByRole("button", { name: "Confirmar despacho" }).click();
  await expect(despachar).toHaveCount(0);
  await expect(page.getByTestId("envio-situacao")).toContainText("A caminho");
  await expect(page.getByTestId("envio-historico")).toContainText("marcou que a carga saiu");

  await page.goto(`/operacao/quadros/${quadro.id}`);
  await expect(page.getByRole("region", { name: "Coluna A caminho" }).getByTestId("cartao-tarefa").filter({ hasText: /Envio ao Full a caminho, chega até \d{2}\/\d{2}/ })).toHaveCount(1, { timeout: 30_000 });
});

test("as telas novas não rolam de lado em 375, 768 e 1440", async ({ page }) => {
  test.skip(projeto() !== "desktop-1440x900", "Um projeto basta: o teste troca a largura");
  test.setTimeout(180_000);
  await entrar(page);
  const quadro = await quadroDeReposicao(page);
  const envioId = (await garrafa(page)).envioAberto!.id;
  const rotas = ["/reposicao", `/reposicao/envios/${envioId}`, "/ajustes", `/operacao/quadros/${quadro.id}`];
  const comRolagem: string[] = [];
  for (const largura of [375, 768, 1440]) {
    await page.setViewportSize({ width: largura, height: 900 });
    for (const rota of rotas) {
      await page.goto(rota);
      const problema = await rolaDeLado(page);
      if (problema) comRolagem.push(`${largura}: ${problema}`);
    }
  }
  expect(comRolagem).toEqual([]);
});

test("as telas novas não rolam de lado no tamanho deste projeto", async ({ page }) => {
  await entrar(page);
  const quadro = await quadroDeReposicao(page);
  const envioId = (await garrafa(page)).envioAberto!.id;
  const comRolagem: string[] = [];
  for (const rota of ["/reposicao", `/reposicao/envios/${envioId}`, "/ajustes", `/operacao/quadros/${quadro.id}`]) {
    await page.goto(rota);
    const problema = await rolaDeLado(page);
    if (problema) comRolagem.push(problema);
  }
  expect(comRolagem).toEqual([]);
});
