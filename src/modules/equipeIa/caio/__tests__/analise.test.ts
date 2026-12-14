import { describe, expect, it } from "vitest";
import { lerReclamacaoDoMl } from "../../clienteMl";
import { categoriaDoMotivo, horasAtePrazo, mensagemPronta, padraoQueSeRepete } from "../analise";
import { conferirTextoParaComprador } from "../../protecoes/saida";

const BRUTO = {
  id: 5123456789,
  resource: "order",
  resource_id: 2000001234567,
  status: "opened",
  stage: "claim",
  reason_id: "PDD9939",
  date_created: "2026-12-09T10:00:00.000-03:00",
  players: [
    { role: "complainant", type: "buyer", user_id: 111, available_actions: [] },
    {
      role: "respondent",
      type: "seller",
      user_id: 999,
      available_actions: [
        { action: "send_message_to_complainant", due_date: "2026-12-11T14:00:00.000-03:00", mandatory: true },
        { action: "refund", due_date: null, mandatory: false },
        { action: "open_dispute", due_date: "2026-12-12T10:00:00.000-03:00", mandatory: false },
      ],
    },
  ],
};

describe("Caio lê a reclamação", () => {
  it("traz pedido, motivo, ações do vendedor com prazo e o prazo mais curto entre as obrigatórias", () => {
    const r = lerReclamacaoDoMl(BRUTO, [{ sender_role: "complainant", receiver_role: "respondent", message: "Veio quebrada", date_created: "2026-12-09T10:05:00.000-03:00" }], [{ player_role: "complainant", expected_resolution: "refund" }]);
    expect(r).toMatchObject({ id: "5123456789", pedidoId: "2000001234567", status: "opened", motivoId: "PDD9939", podeEnviarMensagem: true, resolucoes: ["refund"] });
    expect(r?.prazoEm).toBe(new Date("2026-12-11T14:00:00.000-03:00").toISOString());
    expect(r?.acoes.map((a) => a.acao)).toEqual(["send_message_to_complainant", "refund", "open_dispute"]);
    expect(r?.mensagens).toEqual([{ de: "COMPRADOR", texto: "Veio quebrada", em: new Date("2026-12-09T10:05:00.000-03:00").toISOString() }]);
  });

  it("sem ação de mensagem ao comprador, o Caio não propõe mensagem", () => {
    const sem = { ...BRUTO, players: [{ role: "respondent", type: "seller", user_id: 999, available_actions: [{ action: "refund", due_date: null, mandatory: false }] }] };
    expect(lerReclamacaoDoMl(sem, [], [])?.podeEnviarMensagem).toBe(false);
    expect(lerReclamacaoDoMl({}, [], [])).toBeNull();
  });
});

describe("o que o Caio decide por código", () => {
  it("motivo PNR é não recebido, PDD é diferente ou com defeito, o resto é outro", () => {
    expect(categoriaDoMotivo("PNR3430")).toBe("NAO_RECEBIDO");
    expect(categoriaDoMotivo("PDD9939")).toBe("DIFERENTE_OU_DEFEITO");
    expect(categoriaDoMotivo("XYZ")).toBe("OUTRO");
    expect(categoriaDoMotivo(null)).toBe("OUTRO");
  });

  it("horas até o prazo, e sem prazo não há conta", () => {
    expect(horasAtePrazo("2026-12-10T12:00:00.000Z", new Date("2026-12-09T16:00:00.000Z"))).toBe(20);
    expect(horasAtePrazo(null, new Date())).toBeNull();
  });

  it("a mensagem pronta nunca promete reembolso, troca, prazo nem contato por fora", () => {
    for (const categoria of ["NAO_RECEBIDO", "DIFERENTE_OU_DEFEITO", "OUTRO"] as const) {
      const texto = mensagemPronta(categoria, "Garrafa térmica inox");
      expect(texto.length).toBeLessThanOrEqual(350);
      expect(conferirTextoParaComprador(texto)).toEqual([]);
      expect(texto).not.toMatch(/reembols|devolv|troca|dias? út|whats|telefone|e-mail/i);
    }
  });

  it("padrão é o mesmo produto e o mesmo motivo 3 vezes em 30 dias", () => {
    const agora = new Date("2026-12-09T12:00:00Z");
    const dia = (n: number) => new Date(agora.getTime() - n * 86_400_000);
    const lista = [
      { produtoId: "p1", motivoId: "PDD1", createdAt: dia(1) },
      { produtoId: "p1", motivoId: "PDD1", createdAt: dia(10) },
      { produtoId: "p1", motivoId: "PDD1", createdAt: dia(29) },
      { produtoId: "p1", motivoId: "PDD1", createdAt: dia(40) },
      { produtoId: "p2", motivoId: "PDD1", createdAt: dia(2) },
    ];
    expect(padraoQueSeRepete(lista, "p1", "PDD1", agora)).toBe(3);
    expect(padraoQueSeRepete(lista, "p2", "PDD1", agora)).toBe(1);
  });
});
