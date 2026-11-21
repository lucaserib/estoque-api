import { test, expect } from "@playwright/test";

test.use({
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] },
  permissions: ["microphone"],
});

test("áudio: o Kubo grava, manda para a transcrição e põe o texto no campo para conferir", async ({ page }) => {
  test.skip(process.env.AGENTE_AUDIO !== "1", "O áudio do Kubo fica desligado até AGENTE_AUDIO=1");
  test.skip(test.info().project.name !== "desktop-1440x900", "Um tamanho de tela basta para o áudio");
  await page.addInitScript(() => {
    Object.defineProperty(window, "SpeechRecognition", { value: undefined, configurable: true, writable: true });
    Object.defineProperty(window, "webkitSpeechRecognition", { value: undefined, configurable: true, writable: true });
  });
  await page.goto("/login");
  await page.locator("#email").fill("e2e-kubo-vendas-desktop-1440x900@skubo.test");
  await page.locator("#password").fill("e2eteste123");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL(/\/(dashboard)?$/, { timeout: 15_000 });

  await page.getByTestId("kubo-flutuante").click();
  const dialogo = page.getByRole("dialog", { name: "Kubo" });
  await expect(dialogo.getByTestId("mensagem-kubo").first()).toBeVisible();
  const transcricao = page.waitForResponse((r) => r.url().includes("/api/agente/transcrever"));
  await dialogo.getByRole("button", { name: "Responder por áudio" }).click();
  await expect(dialogo.getByRole("button", { name: "Parar de gravar" })).toBeVisible();
  await page.waitForTimeout(1200);
  await dialogo.getByRole("button", { name: "Parar de gravar" }).click();
  expect((await transcricao).status()).toBe(200);
  await expect(dialogo.getByRole("textbox", { name: "Mensagem para o Kubo" })).toHaveValue("doze reais");
  await expect(dialogo.getByText("Confira o texto e envie.")).toBeVisible();
});
