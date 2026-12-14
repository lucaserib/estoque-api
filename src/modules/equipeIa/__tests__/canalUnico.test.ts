import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const PASTA_DOS_AGENTES = path.resolve(process.cwd(), "src/modules/equipeIa/agentes");
const FORA_DO_CANAL = /\bfetch\s*\(|fetchMlWithBackoff|@\/lib\/mlFetch|mercadoLivreService|api\.mercadolibre\.com|clienteReal|axios/;

function arquivos(pasta: string): string[] {
  return fs.readdirSync(pasta, { withFileTypes: true }).flatMap((entrada) => {
    const caminho = path.join(pasta, entrada.name);
    if (entrada.isDirectory()) return entrada.name === "__tests__" ? [] : arquivos(caminho);
    return /\.(ts|tsx)$/.test(entrada.name) ? [caminho] : [];
  });
}

describe("agente só fala com o marketplace pela interface ClienteMl", () => {
  it("nenhum arquivo dos agentes chama fetch, o serviço antigo ou o cliente real", () => {
    const lista = arquivos(PASTA_DOS_AGENTES);
    expect(lista.length).toBeGreaterThan(0);
    const fora = lista.filter((arquivo) => FORA_DO_CANAL.test(fs.readFileSync(arquivo, "utf8"))).map((arquivo) => path.relative(process.cwd(), arquivo));
    expect(fora).toEqual([]);
  });
});
