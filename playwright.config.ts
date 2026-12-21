import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const porta = process.env.E2E_PORT ?? "3100";
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${porta}`;
process.env.EMAIL_CONSOLE_ARQUIVO ??= path.resolve("playwright/.cache/emails-e2e.jsonl");
const PROJETOS = ["desktop-1440x900", "desktop-1366x680", "mobile-390x844"];

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `npx next start -p ${porta}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      NEXTAUTH_URL: baseURL,
      EMAIL_PROVEDOR: "console",
      EMAIL_CONSOLE_ARQUIVO: process.env.EMAIL_CONSOLE_ARQUIVO,
      MP_PROVEDOR_FALSO: "1",
      RATE_LIMIT_BANCO: "0",
      PLATFORM_ADMIN_EMAILS: process.env.PLATFORM_ADMIN_EMAILS ?? "e2e-admin@skubo.test",
      AGENTE_AUDIO: process.env.AGENTE_AUDIO ?? "0",
      STT_PROVEDOR: process.env.STT_PROVEDOR ?? "falso",
      IA_PROVEDOR_FALSO: process.env.IA_PROVEDOR_FALSO ?? "1",
      EQUIPE_IA: "1",
      EQUIPE_IA_ESCRITA: "1",
      EQUIPE_IA_AUDIO: "1",
      EQUIPE_IA_DEGUSTACAO_GERAL: process.env.EQUIPE_IA_DEGUSTACAO_GERAL ?? "0",
      TESTE_COM_CARTAO: process.env.TESTE_COM_CARTAO ?? "0",
      ML_PROVEDOR_FALSO: "1",
      CONECTOR_MCP: "1",
      EQUIPE_IA_CONTAS_LIBERADAS: PROJETOS.flatMap((p) => [`e2e-equipe-${p}@skubo.test`, `e2e-equipe-sem-credito-${p}@skubo.test`]).join(","),
      IA_PRECO_ENTRADA_MTOK: "2",
      IA_PRECO_SAIDA_MTOK: "10",
      IA_PRECO_CACHE_LEITURA_MTOK: "0.1",
      IA_PRECO_CACHE_ESCRITA_MTOK: "2.5",
      IA_PRECO_RAPIDO_ENTRADA_MTOK: "0.1",
      IA_PRECO_RAPIDO_SAIDA_MTOK: "0.5",
      IA_PRECO_RAPIDO_CACHE_LEITURA_MTOK: "0.01",
      IA_PRECO_RAPIDO_CACHE_ESCRITA_MTOK: "0.125",
    },
  },
  projects: [
    {
      name: "desktop-1440x900",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "desktop-1366x680",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 680 } },
    },
    {
      name: "mobile-390x844",
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 } },
    },
  ],
});
