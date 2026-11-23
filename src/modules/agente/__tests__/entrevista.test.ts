import { describe, expect, it } from "vitest";
import { contemTextoDeIa } from "@/lib/textoHumano";
import { FRASES_DE_LIGACAO_PADRAO, VARIACOES_PADRAO, escolherSemRepetir } from "../variacoes";
import { produtoCombina, vinculosDaAbertura, tipoAberturaNota, tipoAberturaAliquota } from "../perguntas/abertura";
import { tipoCustoLote } from "../perguntas/custoLote";
import { tipoCusto } from "../perguntas/custo";
import { impactoDoCustoFaltando, lotesDeCustoPorFornecedor } from "../perguntas/comum";
import { configuracaoPadrao, validarConfiguracaoAgente } from "../configuracao";
import { apresentarPergunta } from "../fila";
import { textoDoResumo } from "../sessao";
import { CHAVES_TIPO } from "../tipos";
import type { DadosFila, ProdutoFila } from "../dados";

function produto(id: string, extra: Partial<ProdutoFila> = {}): ProdutoFila {
  return {
    id,
    nome: `Produto ${id}`,
    sku: id,
    isKit: false,
    marca: null,
    categoria: null,
    custoMedio: null,
    precoVenda: null,
    ean: null,
    pendencias: ["SEM_CUSTO"],
    fornecedores: [{ vinculoId: 1, fornecedorId: "f1", nome: "Norte", principal: true, prazoEntregaDias: null, precoUnitario: null }],
    anuncio: null,
    margemNegativa: null,
    vendas30d: 4,
    faturamento30d: 20000,
    faturamento90d: 50000,
    ultimoCustoCompra: 1200,
    ...extra,
  };
}

function dados(produtos: ProdutoFila[]): DadosFila {
  return {
    contexto: { contaId: "c", userId: "u", papel: "ADMIN" },
    agora: new Date("2026-11-20T12:00:00Z"),
    produtos,
    maiorFaturamento: 50000,
    anunciosSemProduto: [],
    etapas: [],
    configuracao: {
      aliquotaImposto: 0.06,
      regimeTributario: "SIMPLES",
      avgDeliveryDaysPadrao: 7,
      metaFaturamentoMensal: null,
      temConfiguracao: true,
      aliquotaDoMes: null,
      competencia: "2026-11",
    },
    fornecedoresMaisUsados: [],
    despesasFixas: 0,
    itensNfePendentes: [],
    faturamento30dTotal: 100000,
    memoriaLoja: {},
  };
}

describe("texto que não se repete", () => {
  it("todo tipo tem 3 variações além do texto padrão, sem cara de IA", () => {
    for (const tipo of CHAVES_TIPO) {
      expect(VARIACOES_PADRAO[tipo]).toHaveLength(3);
      for (const texto of VARIACOES_PADRAO[tipo]) expect(contemTextoDeIa(texto)).toEqual([]);
    }
    for (const frase of FRASES_DE_LIGACAO_PADRAO) expect(contemTextoDeIa(frase)).toEqual([]);
  });

  it("escolhe a próxima variação ainda não usada e recomeça quando todas foram", () => {
    expect(escolherSemRepetir(4, [])).toBe(0);
    expect(escolherSemRepetir(4, [0, 2])).toBe(1);
    expect(escolherSemRepetir(2, [0, 1])).toBe(0);
  });

  it("a pergunta apresentada usa a variação, a frase de ligação e o impacto", () => {
    const config = { ...configuracaoPadrao(), versao: 0, vigenteDesde: new Date(0), criadaPor: "t", observacao: null };
    const [pergunta] = tipoCusto.gerar(dados([produto("p1", { fornecedores: [] })]));
    const primeira = apresentarPergunta(pergunta, config);
    const segunda = apresentarPergunta(pergunta, config, { variacao: 1, ligacao: "Próxima." });
    expect(primeira.texto).not.toBe(segunda.texto);
    expect(segunda.texto.startsWith("Próxima.")).toBe(true);
    expect(segunda.texto).toContain("20% do faturamento");
  });

  it("variação editada no admin passa pela mesma regra de texto humano", () => {
    const base = configuracaoPadrao();
    base.perguntas.custo.variacoes = ["Claro! Qual o custo do {produto}?"];
    expect(() => validarConfiguracaoAgente(base)).toThrow();
  });
});

describe("por que importa", () => {
  it("mostra a parte do faturamento e o quanto o lucro aparece acima do real", () => {
    const texto = impactoDoCustoFaltando(dados([]), produto("p1"), 1200);
    expect(texto).toContain("20% do faturamento");
    expect(texto).toContain("48,00 acima do real");
  });
});

describe("agrupar por fornecedor", () => {
  it("três ou mais produtos sem custo do mesmo fornecedor viram uma pergunta só, e saem da fila individual", () => {
    const d = dados([produto("a"), produto("b"), produto("c"), produto("d", { fornecedores: [] })]);
    expect(lotesDeCustoPorFornecedor(d)).toHaveLength(1);
    const [lote] = tipoCustoLote.gerar(d);
    expect(lote.variaveis).toMatchObject({ n: 3, fornecedor: "Norte" });
    expect(tipoCusto.gerar(d).map((p) => p.alvo.produtoId)).toEqual(["d"]);
    expect(tipoCustoLote.paraOperacoes!({ custo_a: 1000, custo_zz: 5 }, lote)).toEqual([{ tipo: "CUSTO", produtoId: "a", custoMedio: 1000 }]);
  });
});

describe("abertura geral", () => {
  it("liga produtos ao fornecedor pela marca, categoria ou termo dito", () => {
    const produtos = [
      { id: "1", nome: "Copo Térmico 500ml", marca: "Termix", categoria: "Cozinha" },
      { id: "2", nome: "Tampa de silicone", marca: null, categoria: null },
      { id: "3", nome: "Garrafa", marca: null, categoria: "Esporte" },
    ];
    const vinculos = vinculosDaAbertura(
      [
        { nome: "Norte", marcas: ["Termix"], categorias: [], termos: [] },
        { nome: "Sul", marcas: [], categorias: [], termos: ["tampas"] },
      ],
      produtos,
      [{ id: "f-norte", nome: "Norte" }]
    );
    expect(vinculos).toEqual([
      { produtoId: "1", fornecedorId: "f-norte", fornecedorNome: "Norte" },
      { produtoId: "2", fornecedorId: null, fornecedorNome: "Sul" },
    ]);
    expect(produtoCombina(produtos[2], { nome: "X", marcas: [], categorias: ["esporte"], termos: [] })).toBe(true);
  });

  it("nota de compra vira preferência da loja e a alíquota vira a do mês", () => {
    expect(tipoAberturaNota.interpretarPorRegra!("vem com frete e ipi", {} as never, { fornecedores: [] })?.campos).toEqual({ frete: true, ipi: true, st: false });
    expect(tipoAberturaNota.paraOperacoes!({ frete: true, ipi: false, st: false }, {} as never)).toEqual([
      { tipo: "PREFERENCIA_LOJA", chave: "notaCompra", valor: { frete: true, ipi: false, st: false } },
    ]);
    const [pergunta] = tipoAberturaAliquota.gerar(dados([]));
    expect(tipoAberturaAliquota.paraOperacoes!({ aliquota: 0.0625 }, pergunta)).toEqual([{ tipo: "ALIQUOTA_MES", competencia: "2026-11", aliquota: 0.0625 }]);
  });
});

describe("resumo a cada cinco respostas", () => {
  it("conta o que mudou por tipo", () => {
    expect(textoDoResumo({ CUSTO: 3, VINCULO_FORNECEDOR: 1, ALIQUOTA_MES: 1 })).toBe(
      "Até aqui nesta conversa: 3 custos, 1 fornecedor ligado e 1 alíquota do mês. Isso já entrou nos números do Financeiro."
    );
  });
});
