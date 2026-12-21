import { test, expect } from "@playwright/test";
import { login } from "./helpers";

test("sem pedido no período, criar novo pedido abre o formulário na própria tela", async ({ page }) => {
  await login(page);
  await page.evaluate(() => localStorage.setItem("skubo-convite-instalar-visto", "1"));
  await page.goto("/gestao-pedidos");
  await expect(page.getByText("Não há pedidos concluídos para o período selecionado.")).toBeVisible();
  await page.getByRole("button", { name: "Criar novo pedido" }).click();
  await expect(page.getByText("Novo pedido de compra")).toBeVisible();
  await expect(page).toHaveURL(/\/gestao-pedidos$/);
});
