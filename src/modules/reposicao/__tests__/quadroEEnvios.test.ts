import { describe, expect, it } from "vitest";
import { planejarEnvios, prioridadeDoLimite, type CandidatoAEnvio } from "../dominio/plano";
import { colunaDoPapel, papelDaColuna, type ColunaDoQuadro } from "../dominio/quadro";
import { aplicarRecebimentos, lerOperacaoDeRecebimento, recebidoPeloSaldo, somarRecebimentos } from "../dominio/recebimento";
import { aprenderPrazo, mediana, mesmosPrazos, prazosEfetivos } from "../dominio/prazosDaLoja";
import { semPontoDuplo, comentarioDeMudancaDePrazo, descreverPrazo, descricaoDoEnvio, fraseDaRuptura, fraseDoAtraso, fraseDoLimite, motivoDaMudanca, tituloDoEnvio } from "../dominio/textos";
import { calcularDataLimite, chegadaDoEnvio, datasParaRuptura, PRAZOS_PADRAO, type ProdutoParaPrazo } from "../dominio/dataLimite";
import { diaComSemana } from "../dominio/dias";

function candidato(parcial: Partial<CandidatoAEnvio> & { produtoId: string; agendarAte: string }): CandidatoAEnvio {
  return {
    nome: `Produto ${parcial.produtoId}`,
    sku: `SKU-${parcial.produtoId}`,
    contaMlId: "ml-1",
    inventoryId: `INV-${parcial.produtoId}`,
    quantidade: 100,
    ruptura: "2027-01-16",
    disponivelAte: "2027-01-14",
    despacharAte: "2027-01-09",
    situacao: "ESTA_SEMANA",
    confianca: "FIRME",
    vendaDia: 12,
    saldoFull: 300,
    ...parcial,
  };
}

describe("agrupamento dos envios", () => {
  it("produtos da mesma conta do ML com limite na mesma janela de 3 dias vão no mesmo envio", () => {
    const { planos } = planejarEnvios(
      [candidato({ produtoId: "a", agendarAte: "2026-12-24" }), candidato({ produtoId: "b", agendarAte: "2026-12-26" }), candidato({ produtoId: "c", agendarAte: "2026-12-27" })],
      []
    );
    expect(planos.map((p) => p.itens.map((i) => i.produtoId))).toEqual([["a", "b"], ["c"]]);
    expect(planos[0]).toMatchObject({ envioId: null, agendarAte: "2026-12-24", contaMlId: "ml-1" });
  });

  it("contas do ML diferentes nunca dividem o envio", () => {
    const { planos } = planejarEnvios([candidato({ produtoId: "a", agendarAte: "2026-12-24" }), candidato({ produtoId: "b", agendarAte: "2026-12-24", contaMlId: "ml-2" })], []);
    expect(planos).toHaveLength(2);
  });

  it("produto em dia ou com data aproximada não abre cartão, mas entra em também vale incluir nos 10 dias seguintes", () => {
    const { planos } = planejarEnvios(
      [
        candidato({ produtoId: "a", agendarAte: "2026-12-24" }),
        candidato({ produtoId: "perto", agendarAte: "2027-01-03", situacao: "EM_DIA" }),
        candidato({ produtoId: "longe", agendarAte: "2027-01-10", situacao: "EM_DIA" }),
        candidato({ produtoId: "pouco", agendarAte: "2026-12-20", confianca: "APROXIMADA" }),
      ],
      []
    );
    expect(planos).toHaveLength(1);
    expect(planos[0].itens.map((i) => i.produtoId)).toEqual(["a"]);
    expect(planos[0].tambemVale.map((i) => i.produtoId)).toEqual(["pouco", "perto"]);
  });

  it("só produto em dia ou aproximado: nenhum cartão", () => {
    expect(planejarEnvios([candidato({ produtoId: "a", agendarAte: "2027-02-01", situacao: "EM_DIA" }), candidato({ produtoId: "b", agendarAte: "2026-12-20", confianca: "APROXIMADA" })], []).planos).toEqual([]);
  });

  it("o envio aberto mantém os produtos dele no dia seguinte e recebe o novo que cai na janela", () => {
    const { planos, semMotivo } = planejarEnvios(
      [candidato({ produtoId: "a", agendarAte: "2026-12-23" }), candidato({ produtoId: "novo", agendarAte: "2026-12-24" }), candidato({ produtoId: "outro", agendarAte: "2026-12-29" })],
      [{ id: "envio-1", contaMlId: "ml-1", produtoIds: ["a", "sumiu"] }]
    );
    expect(semMotivo).toEqual([]);
    expect(planos.map((p) => [p.envioId, p.itens.map((i) => i.produtoId)])).toEqual([
      ["envio-1", ["a", "novo"]],
      [null, ["outro"]],
    ]);
  });

  it("envio aberto cujos produtos não precisam mais de envio fica sem motivo", () => {
    const { planos, semMotivo } = planejarEnvios([], [{ id: "envio-1", contaMlId: "ml-1", produtoIds: ["a"] }]);
    expect(planos).toEqual([]);
    expect(semMotivo).toEqual(["envio-1"]);
  });

  it("a prioridade segue o limite: urgente hoje ou vencido, alta em até 3 dias, média no resto", () => {
    expect(prioridadeDoLimite("2026-12-22", "2026-12-21")).toBe("URGENTE");
    expect(prioridadeDoLimite("2026-12-22", "2026-12-22")).toBe("URGENTE");
    expect(prioridadeDoLimite("2026-12-22", "2026-12-25")).toBe("ALTA");
    expect(prioridadeDoLimite("2026-12-22", "2026-12-26")).toBe("MEDIA");
  });
});

describe("colunas do quadro", () => {
  const proprio: ColunaDoQuadro[] = [
    { id: "fazer", papel: "A_FAZER", posicao: 1024 },
    { id: "marcado", papel: "EM_ANDAMENTO", posicao: 2048 },
    { id: "caminho", papel: "EM_ANDAMENTO", posicao: 3072 },
    { id: "chegou", papel: "CONCLUIDA", posicao: 4096 },
  ];

  it("a posição da coluna diz o que ela significa para o envio", () => {
    expect(proprio.map((c) => papelDaColuna(proprio, c.id))).toEqual(["PARA_FAZER", "MARCADO", "A_CAMINHO", "CHEGOU"]);
    expect(colunaDoPapel(proprio, "A_CAMINHO")?.id).toBe("caminho");
    expect(papelDaColuna(proprio, "nao-existe")).toBeNull();
  });

  it("quadro com uma coluna só em andamento usa a mesma para marcado e a caminho", () => {
    const simples = proprio.filter((c) => c.id !== "caminho");
    expect(colunaDoPapel(simples, "MARCADO")?.id).toBe("marcado");
    expect(colunaDoPapel(simples, "A_CAMINHO")?.id).toBe("marcado");
  });
});

describe("recebimento do envio", () => {
  const envio = (parcial: Partial<Parameters<typeof aplicarRecebimentos>[0]> = {}) => ({
    situacao: "A_CAMINHO" as const,
    primeiroRecebimentoDia: null,
    ultimoRecebimentoDia: null,
    itens: [
      { produtoId: "a", quantidadePlanejada: 100, quantidadeRecebida: 0 },
      { produtoId: "b", quantidadePlanejada: 50, quantidadeRecebida: 0 },
    ],
    ...parcial,
  });

  it("o primeiro recebimento põe o envio em recebendo", () => {
    const resultado = aplicarRecebimentos(envio(), new Map([["a", 40]]), "2026-12-26");
    expect(resultado).toMatchObject({ situacao: "RECEBENDO", recebeuAgora: true, primeiroRecebimento: true, fechou: false, faltou: 110 });
  });

  it("recebeu tudo o que foi planejado: fecha como disponível", () => {
    const resultado = aplicarRecebimentos(envio({ situacao: "AGENDADO" }), new Map([["a", 100], ["b", 55]]), "2026-12-26");
    expect(resultado).toMatchObject({ situacao: "DISPONIVEL", fechou: true, faltou: 0 });
  });

  it("três dias sem recebimento novo depois do primeiro fecha com a diferença", () => {
    const parcial = envio({ situacao: "RECEBENDO", primeiroRecebimentoDia: "2026-12-26", ultimoRecebimentoDia: "2026-12-26", itens: [{ produtoId: "a", quantidadePlanejada: 100, quantidadeRecebida: 60 }] });
    expect(aplicarRecebimentos(parcial, new Map([["a", 60]]), "2026-12-28")).toMatchObject({ situacao: "RECEBENDO", fechou: false });
    expect(aplicarRecebimentos(parcial, new Map([["a", 60]]), "2026-12-29")).toMatchObject({ situacao: "DISPONIVEL", fechou: true, faltou: 40 });
  });

  it("sem recebimento nenhum o envio não muda", () => {
    expect(aplicarRecebimentos(envio(), new Map(), "2027-01-20")).toMatchObject({ situacao: "A_CAMINHO", recebeuAgora: false, fechou: false });
  });

  it("o recebido pelo saldo soma o que vendeu desde o despacho", () => {
    expect(recebidoPeloSaldo({ saldoNoDespacho: 40, saldoAgora: 130, vendidasDesdeODespacho: 30 })).toBe(120);
    expect(recebidoPeloSaldo({ saldoNoDespacho: 40, saldoAgora: 20, vendidasDesdeODespacho: 10 })).toBe(0);
    expect(recebidoPeloSaldo({ saldoNoDespacho: null, saldoAgora: 500, vendidasDesdeODespacho: 0 })).toBe(0);
  });

  it("lê a operação de recebimento do Mercado Livre e casa pelo estoque do anúncio", () => {
    const operacao = lerOperacaoDeRecebimento({
      id: 1,
      seller_id: 10,
      inventory_id: "INV-A",
      date_created: "2026-12-26T15:00:00Z",
      type: "INBOUND_RECEPTION",
      detail: { available_quantity: 30, not_available_detail: [{ status: "damaged", quantity: 2 }] },
      external_references: [{ type: "inbound_id", value: "8266" }],
    });
    expect(operacao).toEqual({ inventoryId: "INV-A", dia: "2026-12-26", criadaEm: "2026-12-26T15:00:00.000Z", unidades: 32, referencia: "8266" });
    expect(somarRecebimentos([operacao!], "INV-A", "2026-12-25", null)).toBe(32);
    expect(somarRecebimentos([operacao!], "INV-B", "2026-12-25", null)).toBe(0);
    expect(somarRecebimentos([operacao!], "INV-A", "2026-12-27", null)).toBe(0);
    expect(somarRecebimentos([operacao!], null, "2026-12-25", null)).toBe(0);
  });

  it("operação de outro tipo, sem estoque do anúncio ou sem quantidade não vale", () => {
    expect(lerOperacaoDeRecebimento({ type: "sale_confirmation", inventory_id: "INV-A", date_created: "2026-12-26T15:00:00Z", detail: { available_quantity: 3 } })).toBeNull();
    expect(lerOperacaoDeRecebimento({ type: "inbound_reception", date_created: "2026-12-26T15:00:00Z", detail: { available_quantity: 3 } })).toBeNull();
    expect(lerOperacaoDeRecebimento({ type: "inbound_reception", inventory_id: "INV-A", date_created: "2026-12-26T15:00:00Z", detail: {} })).toBeNull();
    expect(lerOperacaoDeRecebimento("texto")).toBeNull();
  });
});

describe("aprendizado dos prazos da loja", () => {
  it("precisa de 3 envios e usa a mediana dos 5 mais recentes", () => {
    expect(aprenderPrazo(4, [5, 6])).toBeNull();
    expect(aprenderPrazo(4, [5, 6, 5])).toBe(5);
    expect(aprenderPrazo(4, [5, 5, 5, 5, 5, 30, 30, 30])).toBe(5);
    expect(mediana([4, 6])).toBe(5);
  });

  it("nunca muda mais de 2 dias de uma vez nem cai abaixo de 1 dia", () => {
    expect(aprenderPrazo(4, [9, 9, 9])).toBe(6);
    expect(aprenderPrazo(6, [9, 9, 9])).toBe(8);
    expect(aprenderPrazo(2, [0, 0, 0])).toBe(1);
    expect(aprenderPrazo(5, [0, 0, 0])).toBe(3);
  });

  it("o aprendido só vale com 3 envios e sem a trava do valor digitado", () => {
    const colunas = { reposicaoDiasAgenda: 2, reposicaoDiasTransporte: 1, reposicaoDiasRecebimento: 3, reposicaoTransitoAprendido: 6, reposicaoAgendaAprendida: 4 };
    expect(prazosEfetivos({ ...colunas, reposicaoEnviosAprendidos: 2 })).toMatchObject({ diasAgenda: 2, diasTransporte: 1, diasRecebimento: 3 });
    expect(prazosEfetivos({ ...colunas, reposicaoEnviosAprendidos: 3 })).toMatchObject({ diasAgenda: 4, diasTransporte: 1, diasRecebimento: 5 });
    expect(prazosEfetivos({ ...colunas, reposicaoEnviosAprendidos: 3, reposicaoPrazosTravados: true })).toMatchObject({ diasAgenda: 2, diasTransporte: 1, diasRecebimento: 3 });
    expect(prazosEfetivos(null)).toEqual(PRAZOS_PADRAO);
  });

  it("comparar os prazos guardados não depende da ordem das chaves nem dos dias", () => {
    const guardado = JSON.parse('{"modoEnvio":"COLETA","diasFolga":2,"diasAgenda":2,"diasDeDespacho":[6,5,4,3,2,1],"diasTransporte":1,"diasRecebimento":3,"coberturaFullDias":30}');
    expect(mesmosPrazos(guardado, PRAZOS_PADRAO)).toBe(true);
    expect(mesmosPrazos({ ...PRAZOS_PADRAO, diasFolga: 3 }, PRAZOS_PADRAO)).toBe(false);
  });
});

describe("textos do cartão", () => {
  it("o título muda com a situação do envio", () => {
    const base = { agendarAte: "2027-01-07", produtos: 6, unidades: 420 };
    expect(tituloDoEnvio({ ...base, situacao: "A_AGENDAR" })).toBe("Agendar envio ao Full até 07/01: 6 produtos, 420 un.");
    expect(tituloDoEnvio({ ...base, situacao: "AGENDADO", dataAgendada: "2027-01-05" })).toBe("Envio ao Full agendado para 05/01: 6 produtos, 420 un.");
    expect(tituloDoEnvio({ ...base, situacao: "A_CAMINHO", chegadaPrevista: "2027-01-09" })).toBe("Envio ao Full a caminho, chega até 09/01: 6 produtos, 420 un.");
    expect(tituloDoEnvio({ ...base, situacao: "DISPONIVEL", recebidoEm: "2027-01-09", produtos: 1 })).toBe("Envio ao Full recebido em 09/01: 1 produto, 420 un.");
  });

  it("a descrição traz as datas com o dia da semana e a consequência", () => {
    const texto = descricaoDoEnvio({
      contaMl: "LOJA",
      agendarAte: "2027-01-07",
      despacharAte: "2027-01-09",
      disponivelAte: "2027-01-14",
      itens: [
        { nome: "Produto A", sku: "SKU-1", quantidade: 120, ruptura: "2027-01-16" },
        { nome: "Produto B", sku: "SKU-2", quantidade: 80, ruptura: "2027-01-16" },
      ],
      tambemVale: [{ nome: "Produto C", sku: "SKU-3", quantidade: 40, agendarAte: "2027-01-18" }],
    });
    expect(texto).toContain("2 produtos, 200 un. · Conta ML LOJA");
    expect(texto).toContain("Agendar até qui, 07/01 · Despachar até sáb, 09/01 · Chega até qui, 14/01");
    expect(texto).toContain("Sem isso, 2 produtos zeram no Full a partir de sáb, 16/01.");
    expect(texto).toContain("- Produto C (SKU-3): 40 un., limite seg, 18/01");
    expect(fraseDaRuptura(["2027-01-16", "2027-01-20"])).toBe("Sem isso, 1 produto zera no Full a partir de sáb, 16/01.");
  });

  it("o comentário de mudança de prazo diz o que mudou e por quê", () => {
    const motivo = motivoDaMudanca({ vendaDia: 12, saldoFull: 150 }, { vendaDia: 16, saldoFull: 150 }, false, true);
    expect(comentarioDeMudancaDePrazo("2027-01-08", "2027-01-05", motivo)).toBe("Prazo antecipado de 08/01 para 05/01: a venda subiu de 12 para 16 por dia.");
    expect(motivoDaMudanca({ vendaDia: 12, saldoFull: 150 }, { vendaDia: 12, saldoFull: 100 }, false, true)).toBe("o estoque no Full caiu mais rápido que o previsto");
    expect(motivoDaMudanca({ vendaDia: 12, saldoFull: 150 }, { vendaDia: 12, saldoFull: 150 }, true, false)).toBe("os prazos da loja mudaram");
  });

  it("o atraso vira frase com dias, unidades e valor", () => {
    expect(fraseDoAtraso({ diasSemEstoque: 3, unidadesPerdidas: 32, valorPerdidoCentavos: 160000 })).toBe("Fica 3 dias sem estoque e deixa de vender 32 un., perto de R$\u00a01.600,00.");
    expect(fraseDoAtraso({ diasSemEstoque: 0, unidadesPerdidas: 0, valorPerdidoCentavos: null })).toBe("A folga ainda cobre: não deve faltar estoque.");
    expect(fraseDoAtraso({ diasSemEstoque: 1, unidadesPerdidas: 8, valorPerdidoCentavos: null })).toBe("Fica 1 dia sem estoque e deixa de vender 8 un.");
    expect(semPontoDuplo("Chegou 100 un.. Faltaram 5 un..")).toBe("Chegou 100 un. Faltaram 5 un.");
    expect(semPontoDuplo("Espere...")).toBe("Espere...");
    expect(diaComSemana("2027-01-07", "longa")).toBe("quinta, 07/01");
  });

  it("a chegada do envio depende do modo: na coleta soma o transporte, na entrega própria não", () => {
    expect(chegadaDoEnvio(PRAZOS_PADRAO, { dataAgendada: "2027-01-05" })).toBe("2027-01-09");
    expect(chegadaDoEnvio({ ...PRAZOS_PADRAO, modoEnvio: "ENTREGA_PROPRIA" }, { dataAgendada: "2027-01-05" })).toBe("2027-01-08");
    expect(chegadaDoEnvio(PRAZOS_PADRAO, { dataAgendada: "2027-01-05", dataDespacho: "2027-01-06" })).toBe("2027-01-10");
    expect(chegadaDoEnvio(PRAZOS_PADRAO, {})).toBeNull();
  });
});

describe("a data por extenso e a consequência", () => {
  const AGORA = new Date("2026-12-22T12:00:00-03:00");
  const base: ProdutoParaPrazo = {
    produtoId: "p1",
    ehKit: false,
    componentes: [],
    temFull: true,
    saldoFull: 300,
    saldoGalpao: 1000,
    vendaDiaFull: 12,
    vendaDiaGalpao: 0,
    vendidas30Full: 360,
    vendidas30Galpao: 0,
    chegadasFull: [],
    chegadasGalpao: [],
    prazoFornecedorDias: 7,
    estoqueSeguranca: 0,
    multiploCaixa: 1,
    precoMedioCentavos: 5000,
  };

  it("o limite vira frase com o dia da semana, nunca só dias de cobertura", () => {
    expect(fraseDoLimite("2026-12-22", "2027-01-07")).toBe("até quinta, 07/01");
    expect(fraseDoLimite("2026-12-22", "2026-12-23")).toBe("até amanhã, quarta, 23/12");
    expect(fraseDoLimite("2026-12-22", "2026-12-22")).toBe("até hoje");
    expect(fraseDoLimite("2026-12-22", "2026-12-21")).toBe("venceu segunda, 21/12");
  });

  it("envio em dia: agendar até, com o dia em que zera no Full e a linha do tempo com frase em cada ponto", () => {
    const texto = descreverPrazo(calcularDataLimite(base, AGORA), "2026-12-22");
    expect(texto).toMatchObject({ acaoTexto: "agendar envio", agirAteTexto: "até quinta, 07/01", situacaoTexto: "Em dia", aproximada: false, atraso: null });
    expect(texto.consequencia).toBe("Senão zera no Full a partir de sábado, 16/01.");
    expect(texto.linhaDoTempo.map((p) => `${p.rotulo} ${p.data}`)).toEqual(["Hoje ter, 22/12", "Agendar até qui, 07/01", "Despachar até sáb, 09/01", "Disponível até qui, 14/01", "Acaba sáb, 16/01"]);
    expect(texto.linhaDoTempo.every((p) => p.frase.length > 10)).toBe(true);
  });

  it("envio atrasado: diz o que acontece mesmo agendando hoje", () => {
    const texto = descreverPrazo(calcularDataLimite({ ...base, saldoFull: 40 }, AGORA), "2026-12-22");
    expect(texto).toMatchObject({ acaoTexto: "agendar envio", situacaoTexto: "Atrasado", agirAteTexto: "venceu quinta, 17/12" });
    expect(texto.atraso).toBe("Mesmo agendando hoje: Fica 3 dias sem estoque e deixa de vender 32 un., perto de R$\u00a01.600,00.");
  });

  it("compra: a consequência muda conforme o motivo", () => {
    const soGalpao = descreverPrazo(calcularDataLimite({ ...base, temFull: false, saldoGalpao: 100, vendaDiaFull: 0, vendidas30Full: 0, vendaDiaGalpao: 10, vendidas30Galpao: 300 }, AGORA), "2026-12-22");
    expect(soGalpao).toMatchObject({ acaoTexto: "comprar", agirAteTexto: "até amanhã, quarta, 23/12", consequencia: "Senão fica sem estoque a partir de sexta, 01/01." });
    const paraOFull = descreverPrazo(calcularDataLimite({ ...base, saldoGalpao: 0 }, AGORA), "2026-12-22");
    expect(paraOFull).toMatchObject({ acaoTexto: "comprar", agirAteTexto: "até quinta, 31/12", consequencia: "Senão o galpão não tem o que mandar e o Full zera a partir de sábado, 16/01." });
  });

  it("data aproximada diz perto de quando e o motivo", () => {
    const texto = descreverPrazo(calcularDataLimite({ ...base, saldoFull: 0, saldoGalpao: 50, vendaDiaFull: 0.1, vendidas30Full: 3 }, AGORA), "2026-12-22");
    expect(texto).toMatchObject({ aproximada: true, situacaoTexto: "Esta semana", agirAteTexto: "perto de quinta, 24/12" });
    expect(texto.motivoDaConfianca).toContain("menos de 5 unidades em 30 dias");
  });

  it("o exemplo de Ajustes sai da mesma conta: acaba em 16/01, agenda até 07/01", () => {
    expect(datasParaRuptura("2027-01-16", PRAZOS_PADRAO)).toEqual({ ruptura: "2027-01-16", disponivelAte: "2027-01-14", despacharAte: "2027-01-09", agendarAte: "2027-01-07" });
    expect(datasParaRuptura("2027-01-16", { ...PRAZOS_PADRAO, diasDeDespacho: [0, 1, 2, 3, 4, 5, 6], diasAgenda: 4 })).toMatchObject({ despacharAte: "2027-01-10", agendarAte: "2027-01-06" });
  });
});

describe("validação dos prazos da loja", () => {
  it("recusa valor fora do limite com mensagem em português", async () => {
    const { prazosDaLojaSchema } = await import("../prazosDaLoja");
    const base = { diasAgenda: 2, diasTransporte: 1, diasRecebimento: 3, diasFolga: 2, coberturaFullDias: 30, diasDeDespacho: [1, 2, 3, 4, 5, 6], modoEnvio: "COLETA" };
    const mensagem = (dados: unknown) => {
      const lido = prazosDaLojaSchema.safeParse(dados);
      return lido.success ? null : lido.error.issues[0]?.message;
    };
    expect(mensagem(base)).toBeNull();
    expect(mensagem({ ...base, diasAgenda: 99 })).toBe("Dias para conseguir agenda: use um número inteiro de 0 a 30.");
    expect(mensagem({ ...base, coberturaFullDias: 1.5 })).toBe("Cobertura alvo no Full: use um número inteiro de 7 a 120.");
    expect(mensagem({ ...base, diasFolga: "2" })).toBe("Dias de folga: use um número inteiro de 0 a 30.");
    expect(mensagem({ ...base, diasDeDespacho: [] })).toBe("Marque pelo menos um dia de despacho.");
    expect(mensagem({ ...base, modoEnvio: "MOTOBOY" })).toBe("Escolha coleta ou entrega própria.");
  });
});
