import { describe, expect, it } from "vitest";
import {
  calcularDataLimite,
  calcularPrazosDaConta,
  PRAZOS_PADRAO,
  projetarSaldo,
  situacaoDoLimite,
  type ProdutoParaPrazo,
} from "../dominio/dataLimite";

const AGORA = new Date("2026-12-22T12:00:00-03:00");
const TODOS_OS_DIAS = [0, 1, 2, 3, 4, 5, 6];

function produto(parcial: Partial<ProdutoParaPrazo> = {}): ProdutoParaPrazo {
  return {
    produtoId: "p1",
    ehKit: false,
    componentes: [],
    temFull: true,
    saldoFull: 0,
    saldoGalpao: 0,
    vendaDiaFull: 0,
    vendaDiaGalpao: 0,
    vendidas30Full: 0,
    vendidas30Galpao: 0,
    chegadasFull: [],
    chegadasGalpao: [],
    prazoFornecedorDias: 7,
    estoqueSeguranca: 0,
    multiploCaixa: 1,
    precoMedioCentavos: null,
    ...parcial,
  };
}

describe("projeção do saldo dia a dia", () => {
  it("a ruptura é o primeiro dia em que o saldo não cobre a venda", () => {
    expect(projetarSaldo({ hoje: "2026-12-22", saldo: 300, vendaDia: 12, chegadas: [] }).ruptura).toBe("2027-01-16");
    expect(projetarSaldo({ hoje: "2026-12-22", saldo: 0, vendaDia: 12, chegadas: [] }).ruptura).toBe("2026-12-22");
  });

  it("venda fracionada não erra por arredondamento", () => {
    expect(projetarSaldo({ hoje: "2026-12-22", saldo: 1, vendaDia: 0.1, chegadas: [] }).ruptura).toBe("2027-01-01");
  });

  it("sem venda ou com estoque para mais de 120 dias não há ruptura", () => {
    expect(projetarSaldo({ hoje: "2026-12-22", saldo: 10, vendaDia: 0, chegadas: [] }).ruptura).toBeNull();
    expect(projetarSaldo({ hoje: "2026-12-22", saldo: 5000, vendaDia: 12, chegadas: [] }).ruptura).toBeNull();
  });
});

describe("situação do limite", () => {
  it("separa em dia, esta semana, agir hoje e atrasado", () => {
    expect(situacaoDoLimite("2026-12-22", "2026-12-30")).toBe("EM_DIA");
    expect(situacaoDoLimite("2026-12-22", "2026-12-29")).toBe("ESTA_SEMANA");
    expect(situacaoDoLimite("2026-12-22", "2026-12-24")).toBe("ESTA_SEMANA");
    expect(situacaoDoLimite("2026-12-22", "2026-12-23")).toBe("AGIR_HOJE");
    expect(situacaoDoLimite("2026-12-22", "2026-12-22")).toBe("AGIR_HOJE");
    expect(situacaoDoLimite("2026-12-22", "2026-12-21")).toBe("ATRASADO");
  });
});

describe("data limite do envio ao Full", () => {
  it("o exemplo do Lucas: 300 no Full, 12 por dia, despacho todos os dias", () => {
    const limite = calcularDataLimite(produto({ saldoFull: 300, saldoGalpao: 1000, vendaDiaFull: 12, vendidas30Full: 360 }), AGORA, { ...PRAZOS_PADRAO, diasDeDespacho: TODOS_OS_DIAS });
    expect(limite.envio).toMatchObject({ ruptura: "2027-01-16", disponivelAte: "2027-01-14", despacharAte: "2027-01-10", agendarAte: "2027-01-08" });
    expect(limite).toMatchObject({ acao: "AGENDAR_ENVIO", agirAte: "2027-01-08", situacao: "EM_DIA", confianca: "FIRME" });
  });

  it("mesmo caso sem despacho no domingo: recua para o sábado", () => {
    const limite = calcularDataLimite(produto({ saldoFull: 300, saldoGalpao: 1000, vendaDiaFull: 12, vendidas30Full: 360 }), AGORA, PRAZOS_PADRAO);
    expect(limite.envio).toMatchObject({ ruptura: "2027-01-16", disponivelAte: "2027-01-14", despacharAte: "2027-01-09", agendarAte: "2027-01-07" });
  });

  it("Full curto e galpão cheio: atrasado, com dias sem estoque, unidades e valor perdidos", () => {
    const limite = calcularDataLimite(produto({ saldoFull: 40, saldoGalpao: 260, vendaDiaFull: 12, vendidas30Full: 360, precoMedioCentavos: 5000 }), AGORA, PRAZOS_PADRAO);
    expect(limite.rupturaFull).toBe("2026-12-25");
    expect(limite.situacao).toBe("ATRASADO");
    expect(limite.envio?.atraso).toEqual({ diasSemEstoque: 3, unidadesPerdidas: 32, valorPerdidoCentavos: 160000, voltaEm: "2026-12-28" });
    expect(limite.envio?.quantidade).toBe(260);
  });

  it("atrasado sem preço médio recente não inventa o valor", () => {
    const limite = calcularDataLimite(produto({ saldoFull: 40, saldoGalpao: 260, vendaDiaFull: 12, vendidas30Full: 360 }), AGORA, PRAZOS_PADRAO);
    expect(limite.envio?.atraso?.valorPerdidoCentavos).toBeNull();
  });

  it("galpão não cobre o envio: a compra vem antes do agendamento", () => {
    const limite = calcularDataLimite(produto({ saldoFull: 300, saldoGalpao: 0, vendaDiaFull: 12, vendidas30Full: 360 }), AGORA, PRAZOS_PADRAO);
    expect(limite.envio).toMatchObject({ agendarAte: "2027-01-07", despacharAte: "2027-01-09", quantidade: 0 });
    expect(limite.envio?.faltaNoGalpao).toBeGreaterThan(0);
    expect(limite.compra).toMatchObject({ comprarAte: "2026-12-31", motivo: "ENVIO_AO_FULL" });
    expect(limite.compra!.comprarAte < limite.envio!.agendarAte).toBe(true);
    expect(limite).toMatchObject({ acao: "COMPRAR", agirAte: "2026-12-31" });
  });

  it("a quantidade é o que falta para a cobertura alvo no dia da chegada, em múltiplo de caixa", () => {
    const base = produto({ saldoFull: 300, saldoGalpao: 1000, vendaDiaFull: 12, vendidas30Full: 360 });
    const prazos = { ...PRAZOS_PADRAO, diasDeDespacho: TODOS_OS_DIAS };
    expect(calcularDataLimite(base, AGORA, prazos).envio).toMatchObject({ chegadaPrevista: "2027-01-14", necessidade: 336, quantidade: 336, faltaNoGalpao: 0 });
    expect(calcularDataLimite({ ...base, multiploCaixa: 10 }, AGORA, prazos).envio?.quantidade).toBe(340);
    expect(calcularDataLimite(base, AGORA, { ...prazos, coberturaFullDias: 15 }).envio?.quantidade).toBe(156);
  });

  it("o galpão guarda o que ele mesmo vende até a próxima compra e o estoque de segurança", () => {
    const limite = calcularDataLimite(
      produto({ saldoFull: 300, saldoGalpao: 200, vendaDiaFull: 12, vendidas30Full: 360, vendaDiaGalpao: 5, vendidas30Galpao: 150, estoqueSeguranca: 10, prazoFornecedorDias: 7 }),
      AGORA,
      { ...PRAZOS_PADRAO, diasDeDespacho: TODOS_OS_DIAS }
    );
    expect(limite.envio).toMatchObject({ necessidade: 336, quantidade: 155, faltaNoGalpao: 181 });
  });

  it("envio já agendado ou despachado conta como chegada e adia a ruptura", () => {
    const limite = calcularDataLimite(
      produto({ saldoFull: 40, saldoGalpao: 500, vendaDiaFull: 12, vendidas30Full: 360, chegadasFull: [{ dia: "2026-12-24", unidades: 120 }] }),
      AGORA,
      PRAZOS_PADRAO
    );
    expect(limite.rupturaFull).toBe("2027-01-04");
  });
});

describe("data limite da compra", () => {
  it("produto vendido só do galpão: comprar até a ruptura menos o prazo do fornecedor e a folga", () => {
    const limite = calcularDataLimite(produto({ temFull: false, saldoGalpao: 100, vendaDiaGalpao: 10, vendidas30Galpao: 300 }), AGORA, PRAZOS_PADRAO);
    expect(limite.rupturaGalpao).toBe("2027-01-01");
    expect(limite.compra).toMatchObject({ comprarAte: "2026-12-23", motivo: "RUPTURA_NO_GALPAO", ruptura: "2027-01-01" });
    expect(limite).toMatchObject({ acao: "COMPRAR", agirAte: "2026-12-23", situacao: "AGIR_HOJE", envio: null });
  });

  it("pedido de compra com data prevista antes da ruptura adia a ruptura", () => {
    const limite = calcularDataLimite(
      produto({ temFull: false, saldoGalpao: 100, vendaDiaGalpao: 10, vendidas30Galpao: 300, chegadasGalpao: [{ dia: "2026-12-28", unidades: 50 }] }),
      AGORA,
      PRAZOS_PADRAO
    );
    expect(limite.rupturaGalpao).toBe("2027-01-06");
    expect(limite.compra?.comprarAte).toBe("2026-12-28");
  });

  it("compra atrasada diz quantos dias fica sem estoque mesmo comprando hoje", () => {
    const limite = calcularDataLimite(produto({ temFull: false, saldoGalpao: 25, vendaDiaGalpao: 10, vendidas30Galpao: 300, precoMedioCentavos: 2000 }), AGORA, PRAZOS_PADRAO);
    expect(limite.rupturaGalpao).toBe("2026-12-24");
    expect(limite.compra).toMatchObject({ comprarAte: "2026-12-15", situacao: "ATRASADO" });
    expect(limite.compra?.atraso).toEqual({ diasSemEstoque: 5, unidadesPerdidas: 45, valorPerdidoCentavos: 90000, voltaEm: "2026-12-29" });
  });

  it("venda pelo Full de produto que não tem mais anúncio no Full conta como venda do galpão", () => {
    const limite = calcularDataLimite(produto({ temFull: false, saldoGalpao: 100, vendaDiaFull: 4, vendidas30Full: 120, vendaDiaGalpao: 6, vendidas30Galpao: 180 }), AGORA, PRAZOS_PADRAO);
    expect(limite.rupturaGalpao).toBe("2027-01-01");
    expect(limite.envio).toBeNull();
  });
});

describe("confiança da data", () => {
  it("pouca venda: data aproximada, nunca urgente, com o porquê", () => {
    const limite = calcularDataLimite(produto({ saldoFull: 0, saldoGalpao: 50, vendaDiaFull: 0.1, vendidas30Full: 3 }), AGORA, PRAZOS_PADRAO);
    expect(limite.confianca).toBe("APROXIMADA");
    expect(limite.situacao).toBe("ESTA_SEMANA");
    expect(limite.motivoDaConfianca).toContain("menos de 5");
    expect(limite.envio?.atraso).toBeNull();
  });

  it("sem venda não há data limite", () => {
    const limite = calcularDataLimite(produto({ saldoFull: 0, saldoGalpao: 0 }), AGORA, PRAZOS_PADRAO);
    expect(limite).toMatchObject({ acao: null, agirAte: null, situacao: null, envio: null, compra: null, rupturaFull: null, rupturaGalpao: null });
  });
});

describe("prazos de todos os produtos da conta", () => {
  it("kit no Full sai do galpão pelos componentes e a falta vira compra do componente", () => {
    const prazos = calcularPrazosDaConta(
      [
        produto({ produtoId: "kit", ehKit: true, componentes: [{ produtoId: "comp", quantidade: 2 }], saldoFull: 300, vendaDiaFull: 12, vendidas30Full: 360 }),
        produto({ produtoId: "comp", temFull: false, saldoGalpao: 100 }),
      ],
      AGORA,
      PRAZOS_PADRAO
    );
    expect(prazos.get("kit")?.envio).toMatchObject({ chegadaPrevista: "2027-01-13", necessidade: 324, quantidade: 50, faltaNoGalpao: 274 });
    expect(prazos.get("kit")?.compra).toBeNull();
    expect(prazos.get("comp")?.compra).toMatchObject({ comprarAte: "2026-12-31", motivo: "ENVIO_AO_FULL", unidadesEmFalta: 548 });
  });

  it("dois anúncios que saem do mesmo estoque do galpão: quem acaba antes leva primeiro", () => {
    const prazos = calcularPrazosDaConta(
      [
        produto({ produtoId: "unidade", saldoFull: 300, saldoGalpao: 400, vendaDiaFull: 12, vendidas30Full: 360 }),
        produto({ produtoId: "kit2", ehKit: true, componentes: [{ produtoId: "unidade", quantidade: 2 }], saldoFull: 60, vendaDiaFull: 6, vendidas30Full: 180 }),
      ],
      AGORA,
      { ...PRAZOS_PADRAO, diasDeDespacho: TODOS_OS_DIAS }
    );
    expect(prazos.get("kit2")?.envio).toMatchObject({ ruptura: "2027-01-01", necessidade: 168, quantidade: 168 });
    expect(prazos.get("unidade")?.envio).toMatchObject({ necessidade: 336, quantidade: 64, faltaNoGalpao: 272 });
  });

  it("a linha do tempo traz hoje, as datas de agir e o dia em que acaba, em ordem", () => {
    const limite = calcularDataLimite(produto({ saldoFull: 300, saldoGalpao: 1000, vendaDiaFull: 12, vendidas30Full: 360 }), AGORA, PRAZOS_PADRAO);
    expect(limite.linhaDoTempo.map((p) => `${p.ponto}:${p.dia}`)).toEqual([
      "HOJE:2026-12-22",
      "AGENDAR_ATE:2027-01-07",
      "DESPACHAR_ATE:2027-01-09",
      "DISPONIVEL_ATE:2027-01-14",
      "ACABA:2027-01-16",
    ]);
  });
});
