import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => cache);

import { PAGINAS_COM_A_OFERTA, revalidarPaginasDaOferta } from "../revalidarOferta";

function rotas(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return nome === "__tests__" ? [] : rotas(caminho);
    return nome === "route.ts" ? [caminho] : [];
  });
}

beforeEach(() => {
  cache.revalidatePath.mockReset();
});

describe("telas de entrada guardam o preço da configuração comercial", () => {
  it("gravar a configuração refaz login, cadastro e esqueci a senha", () => {
    revalidarPaginasDaOferta();
    expect(PAGINAS_COM_A_OFERTA).toEqual(["/login", "/register", "/esqueci-senha"]);
    expect(cache.revalidatePath.mock.calls.map((c) => c[0])).toEqual(PAGINAS_COM_A_OFERTA);
  });

  it("uma falha ao refazer a tela não derruba a gravação", () => {
    cache.revalidatePath.mockImplementation(() => {
      throw new Error("sem contexto de requisição");
    });
    expect(() => revalidarPaginasDaOferta()).not.toThrow();
    expect(cache.revalidatePath).toHaveBeenCalledTimes(PAGINAS_COM_A_OFERTA.length);
  });

  it("toda rota que grava a configuração comercial refaz as telas de entrada", () => {
    const gravam = rotas(join(process.cwd(), "src/app/api")).filter((caminho) => readFileSync(caminho, "utf8").includes("salvarConfiguracaoComercial("));
    expect(gravam.length).toBeGreaterThan(0);
    const semRefazer = gravam.filter((caminho) => !readFileSync(caminho, "utf8").includes("revalidarPaginasDaOferta("));
    expect(semRefazer.map((c) => c.replace(process.cwd(), ""))).toEqual([]);
  });
});
