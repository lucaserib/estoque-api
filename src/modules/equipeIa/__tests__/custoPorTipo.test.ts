import { describe, expect, it } from "vitest";
import { custoMedioPorTipoDeGasto, TIPO_DE_GASTO_DO_TRABALHO } from "../custoPorTipo";

describe("custo medido por tipo de trabalho", () => {
  it("cada tipo de trabalho dos agentes tem um tipo de gasto", () => {
    for (const tipo of ["responder_pergunta", "responder_mensagem", "dossie_reclamacao", "prazos_reclamacoes", "revisao_fichas", "ficha_pedida", "precos_do_dia", "ads_do_dia", "ads_semanal", "ordem", "resumo_do_dia", "estoque_e_full"]) {
      expect(TIPO_DE_GASTO_DO_TRABALHO[tipo]).toBeDefined();
    }
  });

  it("a média é por trabalho, em centavos, e tipo sem trabalho fica de fora", () => {
    const medido = custoMedioPorTipoDeGasto([
      { tipo: "responder_pergunta", trabalhos: 10, custoMicroCentavos: 10_000_000n },
      { tipo: "responder_mensagem", trabalhos: 10, custoMicroCentavos: 30_000_000n },
      { tipo: "dossie_reclamacao", trabalhos: 2, custoMicroCentavos: 9_000_000n },
      { tipo: "desconhecido", trabalhos: 5, custoMicroCentavos: 99_000_000n },
    ]);
    expect(medido.custoPorTrabalhoCentavos).toEqual({ resposta: 2, dossie: 4.5 });
    expect(medido.trabalhos).toEqual({ resposta: 20, dossie: 2 });
  });
});
