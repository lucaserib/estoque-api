import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AGENTES, AGENTES_DISPONIVEIS, nomeDoAgente } from "../agentes";
import { agentesImplementados, implementacaoDe } from "../agentes/registro";
import {
  ACOES_PROIBIDAS,
  acaoProibida,
  decidirCaminho,
  ofereceFazComLimite,
  registrarDecisao,
  type ContadoresAgente,
} from "../politica";
import { DEPENDENCIAS_CICLO_20, MODULOS_DO_CICLO_20_NO_CODIGO, nivelMaximoPermitido } from "../prontidao";

const BASE: ContadoresAgente = {
  aprovadosTotal: 0,
  aprovadosSemMudanca: 0,
  aprovadosSeguidos: 0,
  recusadosSeguidos: 0,
  correcoesDeFato: [],
  nivel: "SUGERE",
};

describe("registro dos agentes", () => {
  it("tem os sete da decisão 3, e só fica disponível quem tem implementação registrada", () => {
    expect(Object.keys(AGENTES).sort()).toEqual(["beto", "caio", "duda", "kubo", "lia", "nina", "teo"]);
    expect(AGENTES_DISPONIVEIS).toEqual(expect.arrayContaining(["kubo", "nina"]));
    for (const id of AGENTES_DISPONIVEIS) expect(implementacaoDe(id)?.id).toBe(id);
    for (const agente of agentesImplementados()) expect(AGENTES[agente.id].disponivel).toBe(true);
  });

  it("a loja troca o nome e o padrão volta quando o nome fica vazio", () => {
    expect(nomeDoAgente("nina", { nina: "Bia" })).toBe("Bia");
    expect(nomeDoAgente("nina", { nina: "  " })).toBe("Nina");
    expect(nomeDoAgente("teo", {})).toBe("Téo");
  });
});

describe("ações proibidas (decisão 6)", () => {
  it("nenhuma é executada em nenhum nível", () => {
    for (const acao of ACOES_PROIBIDAS) {
      expect(acaoProibida(acao)).toBe(true);
      for (const nivel of ["OBSERVA", "SUGERE", "FAZ_COM_LIMITE"] as const) {
        expect(decidirCaminho({ nivel, tipoAcao: acao, dentroDoLimite: true })).toBe("PESSOA_FORA_DO_SKUBO");
      }
    }
  });

  it("resposta de pergunta segue o nível: observa só mostra, sugere espera, faz com limite executa dentro do limite", () => {
    expect(decidirCaminho({ nivel: "OBSERVA", tipoAcao: "RESPONDER_PERGUNTA", dentroDoLimite: true })).toBe("SO_MOSTRAR");
    expect(decidirCaminho({ nivel: "SUGERE", tipoAcao: "RESPONDER_PERGUNTA", dentroDoLimite: true })).toBe("PESSOA");
    expect(decidirCaminho({ nivel: "FAZ_COM_LIMITE", tipoAcao: "RESPONDER_PERGUNTA", dentroDoLimite: true })).toBe("EXECUTAR");
    expect(decidirCaminho({ nivel: "FAZ_COM_LIMITE", tipoAcao: "RESPONDER_PERGUNTA", dentroDoLimite: false })).toBe("PESSOA");
  });
});

describe("nível Faz com limite", () => {
  it("só é oferecido depois de 20 aprovadas com pelo menos 90% sem mudança", () => {
    expect(ofereceFazComLimite({ ...BASE, aprovadosTotal: 19, aprovadosSemMudanca: 19 })).toBe(false);
    expect(ofereceFazComLimite({ ...BASE, aprovadosTotal: 20, aprovadosSemMudanca: 17 })).toBe(false);
    expect(ofereceFazComLimite({ ...BASE, aprovadosTotal: 20, aprovadosSemMudanca: 18 })).toBe(true);
    expect(ofereceFazComLimite({ ...BASE, nivel: "FAZ_COM_LIMITE", aprovadosTotal: 30, aprovadosSemMudanca: 30 })).toBe(false);
  });

  it("três recusas seguidas voltam para Sugere", () => {
    let contadores: ContadoresAgente = { ...BASE, nivel: "FAZ_COM_LIMITE" };
    let rebaixar = false;
    for (let i = 0; i < 3; i++) ({ contadores, rebaixar } = registrarDecisao(contadores, { aprovada: false, mudou: false, correcaoDeFato: false }, new Date()));
    expect(rebaixar).toBe(true);
    expect(contadores.nivel).toBe("SUGERE");
  });

  it("duas correções de fato em 24 horas voltam para Sugere; espaçadas, não", () => {
    const agora = new Date("2026-12-08T12:00:00.000Z");
    const ontem = new Date(agora.getTime() - 30 * 60 * 60 * 1000);
    const espacada = registrarDecisao({ ...BASE, nivel: "FAZ_COM_LIMITE", correcoesDeFato: [ontem] }, { aprovada: true, mudou: true, correcaoDeFato: true }, agora);
    expect(espacada.rebaixar).toBe(false);
    const seguida = registrarDecisao(espacada.contadores, { aprovada: true, mudou: true, correcaoDeFato: true }, new Date(agora.getTime() + 60_000));
    expect(seguida.rebaixar).toBe(true);
  });

  it("aprovação sem mudança soma no total e zera as recusas seguidas", () => {
    const { contadores } = registrarDecisao({ ...BASE, recusadosSeguidos: 2 }, { aprovada: true, mudou: false, correcaoDeFato: false }, new Date());
    expect(contadores).toMatchObject({ aprovadosTotal: 1, aprovadosSemMudanca: 1, recusadosSeguidos: 0, aprovadosSeguidos: 1 });
  });
});

describe("dependência do Ciclo 20 (decisão 11)", () => {
  it("Duda e Téo ficam em Observa enquanto o Ciclo 20 não está no código", () => {
    const pronto = DEPENDENCIAS_CICLO_20.every((d) => d.presente());
    if (!pronto) {
      expect(nivelMaximoPermitido("duda")).toBe("OBSERVA");
      expect(nivelMaximoPermitido("teo")).toBe("OBSERVA");
    }
    expect(nivelMaximoPermitido("nina")).toBe("FAZ_COM_LIMITE");
  });

  it("a trava por código acompanha os arquivos do Ciclo 20 de verdade", () => {
    const raiz = process.cwd();
    for (const [modulo, caminho] of Object.entries({
      freteEstimado: "src/modules/financeiro/dominio/freteEstimado.ts",
      liquido: "src/modules/financeiro/dominio/liquido.ts",
    })) {
      expect(MODULOS_DO_CICLO_20_NO_CODIGO[modulo as keyof typeof MODULOS_DO_CICLO_20_NO_CODIGO]).toBe(fs.existsSync(path.join(raiz, caminho)));
    }
  });
});
