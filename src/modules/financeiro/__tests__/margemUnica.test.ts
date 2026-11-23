import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = path.resolve(__dirname, "../../../..");
const SRC = path.join(RAIZ, "src");

const PERMITIDOS = new Set([
  "src/modules/financeiro/dominio/formulas.ts",
  "src/modules/financeiro/dominio/margemProduto.ts",
  "src/modules/financeiro/relatorios/motor.ts",
  "src/modules/financeiro/ingestao/sincronizador.ts",
  "src/modules/financeiro/ingestao/ingestaoAds.ts",
  "src/modules/financeiro/margemAnuncios.ts",
  "src/modules/financeiro/diagnostico/ciclo19/analise.ts",
]);

const PADROES = [
  { nome: "import de lib/margem", regex: /@\/lib\/margem|lib\/margem["']/ },
  { nome: "calcularMargemUnitaria", regex: /calcularMargemUnitaria/ },
  { nome: "calcularMargemContribuicao", regex: /calcularMargemContribuicao\(/ },
  { nome: "preço menos tarifa do anúncio", regex: /mlPrice\s*-\s*[\w.]*mlTarifaVenda|mlPrice\s*-\s*\(?[\w.]*tarifa/i },
];

function arquivos(pasta: string): string[] {
  return fs.readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    const caminho = path.join(pasta, e.name);
    if (e.isDirectory()) return e.name === "__tests__" ? [] : arquivos(caminho);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [caminho] : [];
  });
}

describe("uma margem só", () => {
  it("nenhum arquivo fora do domínio, do motor e da ingestão calcula margem por conta própria", () => {
    const violacoes: string[] = [];
    for (const arquivo of arquivos(SRC)) {
      const relativo = path.relative(RAIZ, arquivo).split(path.sep).join("/");
      if (PERMITIDOS.has(relativo)) continue;
      const conteudo = fs.readFileSync(arquivo, "utf8");
      for (const padrao of PADROES) if (padrao.regex.test(conteudo)) violacoes.push(`${relativo}: ${padrao.nome}`);
    }
    expect(violacoes).toEqual([]);
  }, 60_000);
});
