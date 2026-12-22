import { afterEach, describe, expect, it } from "vitest";
import { TEXTO_DO_MOTIVO, contaEstaLiberada, decidirAcesso, vemNaAssinatura } from "../acesso";
import { degustacaoGeralLigada, equipeNaOfertaPublica } from "../config";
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
    expect(TEXTO_DO_MOTIVO.CONTA_NAO_LIBERADA).not.toMatch(/lista|em breve|convidad|espera/i);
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

describe("degustação para todo assinante", () => {
  const originais = { geral: process.env.EQUIPE_IA_DEGUSTACAO_GERAL, servidor: process.env.EQUIPE_IA, lista: process.env.EQUIPE_IA_CONTAS_LIBERADAS };
  const vazia = { liberarTodas: false, contasLiberadas: [] };
  const definir = (nome: string, valor: string | undefined) => {
    if (valor === undefined) delete process.env[nome];
    else process.env[nome] = valor;
  };
  afterEach(() => {
    definir("EQUIPE_IA_DEGUSTACAO_GERAL", originais.geral);
    definir("EQUIPE_IA", originais.servidor);
    definir("EQUIPE_IA_CONTAS_LIBERADAS", originais.lista);
  });

  it("vem desligada: sem a variável, só entra quem está na lista", () => {
    definir("EQUIPE_IA_DEGUSTACAO_GERAL", undefined);
    definir("EQUIPE_IA_CONTAS_LIBERADAS", "");
    expect(degustacaoGeralLigada()).toBe(false);
    expect(contaEstaLiberada("c1", "loja@x.com", vazia)).toBe(false);
  });

  it("ligada, toda conta entra sem estar na lista", () => {
    definir("EQUIPE_IA_DEGUSTACAO_GERAL", "1");
    definir("EQUIPE_IA_CONTAS_LIBERADAS", "");
    expect(degustacaoGeralLigada()).toBe(true);
    expect(contaEstaLiberada("c1", "loja@x.com", vazia)).toBe(true);
    expect(contaEstaLiberada("c2", null, vazia)).toBe(true);
  });

  it("ligada, não passa por cima do servidor, do interruptor do admin, da assinatura nem do preço", () => {
    const comAFlag = { ligadaNoServidor: true, interruptorAdmin: true, contaLiberada: true, assinaturaSkuboAtiva: true, precoDoModeloRapido: true };
    expect(decidirAcesso({ ...comAFlag, ligadaNoServidor: false })).toBe("SERVIDOR");
    expect(decidirAcesso({ ...comAFlag, interruptorAdmin: false })).toBe("ADMIN");
    expect(decidirAcesso({ ...comAFlag, assinaturaSkuboAtiva: false })).toBe("ASSINATURA_SKUBO");
    expect(decidirAcesso({ ...comAFlag, precoDoModeloRapido: false })).toBe("SEM_PRECO");
  });

  it("o site só fala da equipe incluída com a Equipe IA e a degustação geral ligadas", () => {
    definir("EQUIPE_IA", "1");
    definir("EQUIPE_IA_DEGUSTACAO_GERAL", undefined);
    expect(equipeNaOfertaPublica()).toBe(false);
    definir("EQUIPE_IA_DEGUSTACAO_GERAL", "1");
    expect(equipeNaOfertaPublica()).toBe(true);
    definir("EQUIPE_IA", undefined);
    expect(equipeNaOfertaPublica()).toBe(false);
  });

  it("a equipe vem na assinatura de quem teria acesso com o Skubo em dia, mesmo com o teste vencido", () => {
    const vencida = { ligadaNoServidor: true, interruptorAdmin: true, contaLiberada: true, assinaturaSkuboAtiva: false, precoDoModeloRapido: true };
    expect(decidirAcesso(vencida)).toBe("ASSINATURA_SKUBO");
    expect(vemNaAssinatura(vencida)).toBe(true);
    expect(vemNaAssinatura({ ...vencida, contaLiberada: false })).toBe(false);
    expect(vemNaAssinatura({ ...vencida, interruptorAdmin: false })).toBe(false);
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
