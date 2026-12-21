import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { PainelDaEquipe } from "@/modules/equipeIa/painel";
import { DiaDaLoja } from "../DiaDaLoja";
import { TempoDeResposta, TempoPoupado } from "../Graficos";
import { ListaDaEquipe } from "../ListaDaEquipe";

const semanasVazias: PainelDaEquipe["semanas"] = Array.from({ length: 8 }, (_, i) => ({ inicio: `2026-10-${String(19 + i).padStart(2, "0")}`, minutosPoupados: 0, custoCentavos: null }));
const semanasComTrabalho = (custo: number | null): PainelDaEquipe["semanas"] => semanasVazias.map((s, i) => ({ ...s, minutosPoupados: i * 30, custoCentavos: custo }));
const serieVazia: PainelDaEquipe["tempo"] = { serie: Array.from({ length: 7 }, (_, i) => ({ dia: `2026-12-0${i + 3}`, medianaMin: null })), hojeMin: null };

const painelBase: PainelDaEquipe = {
  agoraHora: 15.2,
  silencio: { inicioMin: 22 * 60, fimMin: 7 * 60 },
  pontos: [],
  totais: { feitos: 0, esperando: 0 },
  hoje: { nina: "Nenhuma pergunta respondida ainda hoje" },
  semanas: semanasVazias,
  tempo: serieVazia,
  reputacao: null,
  queVem: [{ id: "duda", nome: "Duda", papel: "Preço e concorrência", faz: "Cuida do preço", cor: "#F5A524", corEscura: "#C77F0A", encontraria: "6 anúncios vendendo abaixo do custo", plano: "Escala" }],
};


const html = (elemento: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(elemento);

describe("Sala de comando, direção A", () => {
  it("sem trabalho nas 8 semanas não desenha o gráfico, mostra o que vai aparecer", () => {
    const vazio = html(createElement(TempoPoupado, { semanas: semanasVazias }));
    expect(vazio).not.toContain("data-grafico");
    expect(vazio).toContain("Quando a equipe começar a responder");
    expect(html(createElement(TempoPoupado, { semanas: semanasComTrabalho(1840) }))).toContain('data-grafico="poupado"');
  });

  it("sem resposta em 7 dias não desenha a linha do tempo", () => {
    const vazio = html(createElement(TempoDeResposta, { tempo: serieVazia, cor: "#F06A8A" }));
    expect(vazio).not.toContain("data-grafico");
    expect(vazio).toContain("Sem respostas publicadas nos últimos 7 dias");
    const comDado = { ...serieVazia, serie: serieVazia.serie.map((d, i) => ({ ...d, medianaMin: i === 6 ? 3 : null })), hojeMin: 3 };
    expect(html(createElement(TempoDeResposta, { tempo: comDado, cor: "#F06A8A" }))).toContain('data-grafico="tempo"');
  });

  it("dia sem trabalho mostra o convite, não raias vazias", () => {
    const vazio = html(createElement(DiaDaLoja, { painel: painelBase, raias: [{ id: "nina", nome: "Nina", cor: "#F06A8A" }] }));
    expect(vazio).not.toContain("data-grafico");
    expect(vazio).toContain("Nenhum trabalho ainda hoje");
    const comPonto = { ...painelBase, pontos: [{ agente: "nina", hora: 10, esperando: false }], totais: { feitos: 1, esperando: 0 } };
    expect(html(createElement(DiaDaLoja, { painel: comPonto, raias: [{ id: "nina", nome: "Nina", cor: "#F06A8A" }] }))).toContain('data-grafico="dia"');
  });

  it("quem não vê custo não recebe nenhum real no gráfico de trabalho poupado", () => {
    expect(html(createElement(TempoPoupado, { semanas: semanasComTrabalho(null) }))).not.toContain("R$");
    expect(html(createElement(TempoPoupado, { semanas: semanasComTrabalho(1840) }))).toContain("R$");
  });

  it("a escalação mostra os 7, só quem trabalha anima, e quem está fora do plano diz isso", () => {
    const lista = html(
      createElement(ListaDaEquipe, {
        membros: [
          { id: "kubo", nome: "Kubo", papel: "Gerente", cor: "#5B3DF5", estado: "LIVRE", detalhe: "Nenhum pedido hoje ainda" },
          { id: "nina", nome: "Nina", papel: "Atendimento", cor: "#F06A8A", estado: "TRABALHANDO", detalhe: "12 respondidas" },
          { id: "duda", nome: "Duda", papel: "Preço e concorrência", cor: "#E5484D", estado: "FORA_DO_PLANO", detalhe: "Encontraria hoje: 6 anúncios vendendo abaixo do custo" },
        ],
        loja: { nome: "Aurora Casa", logoUrl: null },
        plano: "Essencial",
        selecionado: null,
        aoEscolher: () => undefined,
      })
    );
    expect(lista.match(/eq-trabalhando/g)?.length).toBe(1);
    expect(lista).toContain('aria-label="Nina, Atendimento, trabalhando"');
    expect(lista).toContain("Encontraria hoje: 6 anúncios vendendo abaixo do custo");
    expect(lista).toContain("fora do plano");
    expect(lista).toContain("Aurora Casa");
    expect(lista).toContain("Duda também pode trabalhar na sua loja");
    expect(lista).toContain('href="/equipe-ia/planos"');
  });
});
