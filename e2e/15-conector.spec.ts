import { createHash, randomBytes } from "node:crypto";
import { test, expect, type APIRequestContext, type Page } from "@playwright/test";

const SENHA = "e2eteste123";
const projeto = () => test.info().project.name;
const dono = () => `e2e-equipe-${projeto()}@skubo.test`;
const VOLTA = "https://claude.ai/api/mcp/auth_callback";

test.describe.configure({ mode: "serial" });

function pkce() {
  const verificador = randomBytes(32).toString("base64url");
  return { verificador, desafio: createHash("sha256").update(verificador).digest("base64url") };
}

async function mcp(request: APIRequestContext, token: string, corpo: Record<string, unknown>) {
  return request.post("/api/mcp", { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, data: { jsonrpc: "2.0", ...corpo } });
}

async function entrarPelaAutorizacao(page: Page, url: string) {
  await page.goto(url);
  await page.waitForURL(/\/login/);
  await page.locator("#email").fill(dono());
  await page.locator("#password").fill(SENHA);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL(/\/conector\/autorizar/, { timeout: 20_000 });
}

test("a Claude conecta, lê a loja, deixa sugestão em Aprovações e perde o acesso ao desconectar", async ({ page }) => {
  const recurso = await (await page.request.get("/.well-known/oauth-protected-resource")).json();
  expect(recurso.resource).toMatch(/\/api\/mcp$/);
  const servidor = await (await page.request.get("/.well-known/oauth-authorization-server")).json();
  expect(servidor.code_challenge_methods_supported).toEqual(["S256"]);

  const semToken = await page.request.post("/api/mcp", { data: { jsonrpc: "2.0", id: 1, method: "tools/list" } });
  expect(semToken.status()).toBe(401);
  expect(semToken.headers()["www-authenticate"]).toContain("resource_metadata=");

  const registro = await page.request.post("/api/mcp/oauth/registrar", { data: { client_name: "Claude", redirect_uris: [VOLTA] } });
  expect(registro.status()).toBe(201);
  const { client_id } = await registro.json();

  const { verificador, desafio } = pkce();
  const parametros = new URLSearchParams({ client_id, redirect_uri: VOLTA, response_type: "code", code_challenge: desafio, code_challenge_method: "S256", scope: "loja:ler equipe:propor", state: "estado-e2e", resource: recurso.resource });
  await page.route("https://claude.ai/**", (rota) => rota.fulfill({ status: 200, contentType: "text/html", body: "<p>ok</p>" }));
  await entrarPelaAutorizacao(page, `/conector/autorizar?${parametros}`);
  await expect(page.getByRole("heading", { name: "Claude quer acessar a sua loja no Skubo" })).toBeVisible();
  await page.getByRole("button", { name: "Permitir" }).click();
  await page.waitForURL(/^https:\/\/claude\.ai\//);
  const volta = new URL(page.url());
  expect(volta.searchParams.get("state")).toBe("estado-e2e");
  const codigo = volta.searchParams.get("code")!;

  const troca = await page.request.post("/api/mcp/oauth/token", { form: { grant_type: "authorization_code", code: codigo, client_id, redirect_uri: VOLTA, code_verifier: verificador, resource: recurso.resource } });
  expect(troca.ok(), await troca.text()).toBe(true);
  expect(troca.headers()["cache-control"]).toContain("no-store");
  const { access_token } = await troca.json();

  const iniciar = await (await mcp(page.request, access_token, { id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "e2e", version: "1" } } })).json();
  expect(iniciar.result.serverInfo.name).toBe("skubo");
  const lista = await (await mcp(page.request, access_token, { id: 2, method: "tools/list" })).json();
  const nomes = lista.result.tools.map((t: { name: string }) => t.name);
  expect(nomes).toEqual(expect.arrayContaining(["resumo_financeiro", "sugestao_reposicao", "criar_proposta"]));
  const resumo = await (await mcp(page.request, access_token, { id: 3, method: "tools/call", params: { name: "resumo_financeiro", arguments: {} } })).json();
  expect(resumo.result.isError).toBe(false);

  const titulo = `Rever a margem ${projeto()}`;
  const proposta = await (await mcp(page.request, access_token, { id: 4, method: "tools/call", params: { name: "criar_proposta", arguments: { titulo, texto: "Três anúncios estão com margem abaixo de 5%. Vale subir o preço em 4%." } } })).json();
  expect(proposta.result.isError).toBe(false);
  await page.goto("/equipe-ia/aprovacoes");
  await page.getByRole("button", { name: new RegExp(`Sugestão: ${titulo}`) }).click();
  await expect(page.getByText("Três anúncios estão com margem abaixo de 5%.")).toBeVisible();
  await expect(page.getByText(/^Do Kubo,/)).toBeVisible();

  await page.evaluate(() => localStorage.setItem("skubo-convite-instalar-visto", "1"));
  await page.goto("/conector");
  await expect(page.getByRole("heading", { name: "Skubo na Claude" })).toBeVisible();
  const conexao = page.getByRole("listitem").filter({ hasText: "lê os dados e deixa sugestões" }).first();
  await expect(conexao).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await conexao.getByRole("button", { name: "Desconectar" }).click();
  await expect(page.getByText("Desconectado.")).toBeVisible();

  const depois = await mcp(page.request, access_token, { id: 5, method: "tools/list" });
  expect(depois.status()).toBe(401);
  expect(depois.headers()["www-authenticate"]).toContain('error="invalid_token"');
});

test("o guia do conector não rola para o lado", async ({ page }) => {
  await page.goto("/login");
  await page.locator("#email").fill(dono());
  await page.locator("#password").fill(SENHA);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL(/\/(dashboard)?$/, { timeout: 20_000 });
  for (const rota of ["/conector", "/integracoes"]) {
    await page.goto(rota);
    await page.waitForLoadState("networkidle");
    const largura = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(largura, rota).toBeLessThanOrEqual(1);
  }
  await expect(page.getByRole("link", { name: /Conectar|Ver conexões/ })).toBeVisible();
});
