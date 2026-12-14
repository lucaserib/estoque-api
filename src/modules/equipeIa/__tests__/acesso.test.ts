import { afterEach, describe, expect, it } from "vitest";
import { contaEstaLiberada, decidirAcesso } from "../acesso";
import { emSilencio } from "../configuracao";
import { publicarEvento } from "../eventos";

const TUDO_CERTO = {
  ligadaNoServidor: true,
  interruptorAdmin: true,
  contaLiberada: true,
  assinaturaSkuboAtiva: true,
  precoDoModeloRapido: true,
};

describe("acesso à Equipe IA", () => {
  const original = process.env.EQUIPE_IA_CONTAS_LIBERADAS;
  afterEach(() => {
    process.env.EQUIPE_IA_CONTAS_LIBERADAS = original;
  });

  it("precisa do servidor, do interruptor do admin, da lista, da assinatura e do preço do modelo", () => {
    expect(decidirAcesso(TUDO_CERTO)).toBeNull();
    expect(decidirAcesso({ ...TUDO_CERTO, ligadaNoServidor: false })).toBe("SERVIDOR");
    expect(decidirAcesso({ ...TUDO_CERTO, interruptorAdmin: false })).toBe("ADMIN");
    expect(decidirAcesso({ ...TUDO_CERTO, contaLiberada: false })).toBe("CONTA_NAO_LIBERADA");
    expect(decidirAcesso({ ...TUDO_CERTO, assinaturaSkuboAtiva: false })).toBe("ASSINATURA_SKUBO");
    expect(decidirAcesso({ ...TUDO_CERTO, precoDoModeloRapido: false })).toBe("SEM_PRECO");
  });

  it("conta entra pela variável, pela lista do admin ou pela liberação geral", () => {
    process.env.EQUIPE_IA_CONTAS_LIBERADAS = "loja@x.com";
    const vazia = { liberarTodas: false, contasLiberadas: [] };
    expect(contaEstaLiberada("c1", "LOJA@x.com", vazia)).toBe(true);
    expect(contaEstaLiberada("c2", "outra@x.com", vazia)).toBe(false);
    expect(contaEstaLiberada("c2", null, { liberarTodas: false, contasLiberadas: ["C2"] })).toBe(true);
    expect(contaEstaLiberada("c3", null, { liberarTodas: true, contasLiberadas: [] })).toBe(true);
  });
});

describe("horário de silêncio", () => {
  it("vale dentro da janela, inclusive a que passa da meia-noite", () => {
    const config = { silencioInicioMin: 22 * 60, silencioFimMin: 7 * 60 };
    expect(emSilencio(config, new Date("2026-12-08T02:00:00.000Z"))).toBe(true);
    expect(emSilencio(config, new Date("2026-12-08T13:00:00.000Z"))).toBe(false);
    expect(emSilencio({ silencioInicioMin: null, silencioFimMin: null }, new Date())).toBe(false);
  });
});

describe("evento para quem não vê custo", () => {
  const linha = {
    id: BigInt(7),
    agente: "nina",
    tipo: "PROPOSTA",
    texto: "trouxe uma proposta de preço.",
    trabalhoId: null,
    propostaId: "p1",
    dados: { custoTexto: "sobram R$ 9,12 por venda", margem: 0.19, item: "MLB1" },
    createdAt: new Date("2026-12-08T12:00:00.000Z"),
  };

  it("quem tem VER_CUSTO lê a versão com custo", () => {
    const evento = publicarEvento(linha, true);
    expect(evento.texto).toBe("sobram R$ 9,12 por venda");
    expect(evento.seq).toBe("7");
  });

  it("sem VER_CUSTO o texto e os dados saem sem custo nem margem", () => {
    const evento = publicarEvento(linha, false);
    expect(evento.texto).toBe("trouxe uma proposta de preço.");
    expect(evento.dados).toEqual({ item: "MLB1" });
    expect(JSON.stringify(evento)).not.toContain("9,12");
  });
});
