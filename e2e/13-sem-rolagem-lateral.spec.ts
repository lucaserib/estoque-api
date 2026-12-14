import { test, expect } from "@playwright/test";
import { login } from "./helpers";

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
];

test("nenhuma tela principal rola para o lado, em nenhum tamanho de tela", async ({ page }) => {
  await login(page);
  const comRolagem: string[] = [];
  for (const rota of TELAS) {
    await page.goto(rota);
    await page.waitForLoadState("networkidle");
    const { larguraTela, larguraPagina } = await page.evaluate(() => ({
      larguraTela: window.innerWidth,
      larguraPagina: document.documentElement.scrollWidth,
    }));
    if (larguraPagina > larguraTela + 1) comRolagem.push(`${rota}: ${larguraPagina}px numa tela de ${larguraTela}px`);
  }
  expect(comRolagem).toEqual([]);
});
