import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { formatBRL } from "@/lib/format";
import { CONFIGURACAO_PADRAO, validarConfiguracaoComercial } from "../configuracao";
import { avisoDoCartaoNaEntrada, cobrancaDoTeste, fraseDoTeste } from "../textoDoTeste";

const semEspacoDuro = (texto: string) => texto.replace(/ /g, " ");
const SEM_CARTAO = /sem cart[aã]o/i;

function arquivos(pasta: string, extensoes: RegExp): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return nome === "__tests__" || nome === "node_modules" ? [] : arquivos(caminho, extensoes);
    return extensoes.test(nome) && !/\.test\.tsx?$/.test(nome) ? [caminho] : [];
  });
}

describe("frase do teste", () => {
  it("diz os dias grátis e nada sobre cartão", () => {
    expect(fraseDoTeste(7)).toBe("7 dias grátis.");
    expect(fraseDoTeste(null)).toBeNull();
  });
});

describe("aviso do cartão na entrada", () => {
  it("diz que o cartão é pedido, quando e de quanto é a primeira cobrança e como cancelar, com os valores da configuração", () => {
    const texto = semEspacoDuro(avisoDoCartaoNaEntrada(cobrancaDoTeste(CONFIGURACAO_PADRAO)));
    expect(texto).toContain("cartão");
    expect(texto).toContain("Mercado Pago");
    expect(texto).toContain("só acontece");
    expect(texto).not.toMatch(/nada é cobrado hoje|na entrada/i);
    expect(texto).toContain(`${CONFIGURACAO_PADRAO.diasTeste} dias depois`);
    expect(texto).toContain(semEspacoDuro(formatBRL(CONFIGURACAO_PADRAO.precoPrimeiroMesCentavos ?? CONFIGURACAO_PADRAO.precoMensalCentavos)));
    expect(texto).toContain("cancelar antes");
  });

  it("segue a configuração comercial: dias, desconto do primeiro mês e preço", () => {
    const texto = semEspacoDuro(
      avisoDoCartaoNaEntrada(cobrancaDoTeste({ ...CONFIGURACAO_PADRAO, diasTeste: 5, precoMensalCentavos: 4990, precoPrimeiroMesCentavos: 2990 }))
    );
    expect(texto).toContain("5 dias depois");
    expect(texto).toContain("R$ 29,90");
    expect(texto).not.toContain("37,90");
  });
});

describe("configuração comercial", () => {
  it("não aceita \"sem cartão\" nos textos da oferta", () => {
    const comSemCartao = { ...CONFIGURACAO_PADRAO, textosOferta: { ...CONFIGURACAO_PADRAO.textosOferta, chamadaTeste: "Comece grátis, sem cartão" } };
    expect(() => validarConfiguracaoComercial(comSemCartao)).toThrow(/cartão/);
    expect(() => validarConfiguracaoComercial(CONFIGURACAO_PADRAO)).not.toThrow();
  });
});

describe("nenhum texto do produto diz \"sem cartão\"", () => {
  it("telas, módulos, manual, perguntas frequentes e termos", () => {
    const raiz = process.cwd();
    const lista = [
      ...arquivos(join(raiz, "src"), /\.(ts|tsx)$/),
      ...arquivos(join(raiz, "docs", "ajuda"), /\.md$/),
      ...arquivos(join(raiz, "docs", "juridico"), /\.md$/),
      join(raiz, "docs", "MANUAL-DO-USUARIO.md"),
    ];
    const comSemCartao = lista.filter((arquivo) => SEM_CARTAO.test(readFileSync(arquivo, "utf8"))).map((arquivo) => arquivo.slice(raiz.length + 1));
    expect(comSemCartao).toEqual([]);
  });

  it("a migração da configuração tira \"sem cartão\" da versão vigente", () => {
    const pasta = join(process.cwd(), "prisma", "migrations");
    const migracao = readdirSync(pasta).find((nome) => nome.endsWith("_oferta_sem_frase_sem_cartao"));
    expect(migracao).toBeDefined();
    const sql = readFileSync(join(pasta, migracao!, "migration.sql"), "utf8");
    expect(sql).toMatch(/INSERT INTO "configuracoes_comerciais"/);
    expect(sql).toMatch(/sem cart/);
  });
});
