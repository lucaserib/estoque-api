import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = path.resolve(process.cwd(), "src");
const SERVICO_ML = "services/mercadoLivreService.ts";
const CLIENTE_DA_EQUIPE = "modules/equipeIa/clienteMl.ts";
const EXECUTOR = "modules/equipeIa/executor.ts";

const REFERENCIA_ML = /api\.mercadolibre\.com|api\.mercadolivre\.com|ML_API_BASE|MercadoLivreService\.BASE_URL|fetchMlWithBackoff/;
const METODO_DE_ESCRITA = /method:\s*["'`](POST|PUT|PATCH|DELETE)["'`]/g;
const AXIOS_DE_ESCRITA = /axios\.(post|put|patch|delete)\(/;

function arquivos(pasta: string): string[] {
  return fs.readdirSync(pasta, { withFileTypes: true }).flatMap((entrada) => {
    const caminho = path.join(pasta, entrada.name);
    if (entrada.isDirectory()) return entrada.name === "__tests__" ? [] : arquivos(caminho);
    return /\.(ts|tsx)$/.test(entrada.name) && !/\.test\.tsx?$/.test(entrada.name) ? [caminho] : [];
  });
}

function relativo(caminho: string): string {
  return path.relative(RAIZ, caminho).split(path.sep).join("/");
}

describe("toda escrita no Mercado Livre passa pelo executor único", () => {
  const todos = arquivos(RAIZ);

  it("nenhum arquivo fora do serviço antigo e do cliente da equipe chama POST, PUT, PATCH ou DELETE do ML", () => {
    const fora = todos.filter((arquivo) => {
      const nome = relativo(arquivo);
      if (nome === SERVICO_ML || nome === CLIENTE_DA_EQUIPE) return false;
      const texto = fs.readFileSync(arquivo, "utf8");
      if (!REFERENCIA_ML.test(texto)) return false;
      return new RegExp(METODO_DE_ESCRITA.source).test(texto) || AXIOS_DE_ESCRITA.test(texto);
    });
    expect(fora.map(relativo)).toEqual([]);
  });

  it("no serviço antigo, a escrita é só o OAuth e o envio de estoque que já existiam", () => {
    const linhas = fs.readFileSync(path.join(RAIZ, SERVICO_ML), "utf8").split("\n");
    const escritas = linhas.flatMap((linha, indice) => (/method:\s*["'`](POST|PUT|PATCH|DELETE)["'`]/.test(linha) ? [indice] : []));
    const destinos = escritas.map((indice) => linhas.slice(Math.max(0, indice - 25), indice + 1).join("\n"));
    expect(escritas).toHaveLength(4);
    for (const destino of destinos) {
      expect(/oauth\/token|\/items\//.test(destino)).toBe(true);
    }
  });

  it("só o executor usa os métodos de escrita do cliente da equipe", () => {
    const usam = todos
      .filter((arquivo) => ![CLIENTE_DA_EQUIPE, EXECUTOR].includes(relativo(arquivo)))
      .filter((arquivo) => /\.(responderPergunta|enviarMensagem|enviarMensagemNaReclamacao|atualizarDescricao)\(/.test(fs.readFileSync(arquivo, "utf8")));
    expect(usam.map(relativo)).toEqual([]);
  });
});
