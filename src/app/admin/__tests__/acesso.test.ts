import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const { verifyUserMock } = vi.hoisted(() => ({ verifyUserMock: vi.fn() }));

vi.mock("@/helpers/verifyUser", () => ({ verifyUser: verifyUserMock }));

const RAIZ_API = path.resolve(__dirname, "../../api/admin/agente");
const RAIZ_EQUIPE = path.resolve(__dirname, "../../api/admin/equipe-ia");

function rotas(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entrada) => {
    const caminho = path.join(dir, entrada.name);
    if (entrada.isDirectory()) return rotas(caminho);
    return entrada.name === "route.ts" ? [caminho] : [];
  });
}

const ambiente = process.env.PLATFORM_ADMIN_EMAILS;

beforeAll(() => {
  process.env.PLATFORM_ADMIN_EMAILS = "leapstore@exemplo.test";
});

afterAll(() => {
  process.env.PLATFORM_ADMIN_EMAILS = ambiente;
});

describe("acesso ao admin do Kubo", () => {
  it("/admin e /admin/agente respondem 404 para quem está logado e não está em PLATFORM_ADMIN_EMAILS", async () => {
    const { decidirAcessoAdmin } = await import("@/lib/adminPlataforma");
    expect(decidirAcessoAdmin("outra@loja.test", true)).toBe("NAO_ENCONTRADO");
    expect(decidirAcessoAdmin(null, false)).toBe("LOGIN");
    expect(decidirAcessoAdmin("LEAPSTORE@exemplo.test", true)).toBe("LIBERADO");
    const layout = fs.readFileSync(path.resolve(__dirname, "../layout.tsx"), "utf8");
    expect(layout).toMatch(/decisao === "NAO_ENCONTRADO"\) notFound\(\)/);
  });

  it("todas as rotas /api/admin/agente/* respondem 403 para quem não é admin da plataforma", async () => {
    verifyUserMock.mockResolvedValue({ id: "u1", contaId: "u1", email: "outra@loja.test", role: "ADMIN" });
    const arquivos = rotas(RAIZ_API);
    expect(arquivos.length).toBeGreaterThanOrEqual(12);
    for (const arquivo of arquivos) {
      const modulo = (await import(arquivo)) as Record<string, unknown>;
      for (const metodo of ["GET", "POST", "PUT", "PATCH", "DELETE"]) {
        const handler = modulo[metodo] as ((req: NextRequest, ctx: { params: Promise<{ id: string }> }) => Promise<Response>) | undefined;
        if (!handler) continue;
        const resposta = await handler(new NextRequest("http://localhost/api/admin/agente/x", { method: metodo === "GET" ? "GET" : metodo, ...(metodo === "GET" ? {} : { body: "{}" }) }), {
          params: Promise.resolve({ id: "x" }),
        });
        expect({ arquivo: path.relative(RAIZ_API, arquivo), metodo, status: resposta.status }).toEqual({
          arquivo: path.relative(RAIZ_API, arquivo),
          metodo,
          status: 403,
        });
      }
    }
  });

  it("todas as rotas /api/admin/equipe-ia/* respondem 403 para quem não é admin da plataforma, antes de ler ou mudar qualquer dado", async () => {
    verifyUserMock.mockResolvedValue({ id: "u1", contaId: "u1", email: "outra@loja.test", role: "ADMIN" });
    const arquivos = rotas(RAIZ_EQUIPE);
    expect(arquivos.length).toBeGreaterThanOrEqual(14);
    for (const arquivo of arquivos) {
      const modulo = (await import(arquivo)) as Record<string, unknown>;
      for (const metodo of ["GET", "POST", "PUT", "PATCH", "DELETE"]) {
        const handler = modulo[metodo] as ((req: NextRequest, ctx: { params: Promise<{ id: string }> }) => Promise<Response>) | undefined;
        if (!handler) continue;
        const resposta = await handler(
          new NextRequest("http://localhost/api/admin/equipe-ia/x", { method: metodo, ...(metodo === "GET" ? {} : { body: JSON.stringify({ motivo: "teste de acesso", ligada: false }) }) }),
          { params: Promise.resolve({ id: "x" }) }
        );
        expect({ arquivo: path.relative(RAIZ_EQUIPE, arquivo), metodo, status: resposta.status }).toEqual({ arquivo: path.relative(RAIZ_EQUIPE, arquivo), metodo, status: 403 });
      }
    }
  });
});
