import fs from "node:fs";
import path from "node:path";
import { obterProvedorIa, lerJsonDaResposta } from "@/modules/ia/cliente";
import { usarProvedorFalso } from "@/modules/ia/config";
import { MICRO_POR_CENTAVO, custoEmMicroCentavos, tabelaDoAmbiente, type TabelaPrecos } from "@/modules/ia/precos";
import { ANUNCIOS_DE_TESTE, CASOS_DE_AVALIACAO } from "@/modules/equipeIa/avaliacao/casos";
import { conferirResposta } from "@/modules/equipeIa/nina/conferencia";
import { gerarRascunhoDaPergunta, type Chamador } from "@/modules/equipeIa/nina/rascunho";
import { VERSAO_PROMPT_NINA } from "@/modules/equipeIa/nina/prompt";
import { modeloDoNivel } from "@/modules/equipeIa/chamada";
import type { ContextoResposta } from "@/modules/equipeIa/nina/contexto";
import type { PlanoDaConta } from "@/modules/equipeIa/plano";
import { OFERTA_PADRAO } from "@/modules/equipeIa/oferta";

const PASTA = path.join(process.cwd(), "docs", "avaliacoes");
const PRECOS_OFICIAIS_08_12_2026: TabelaPrecos = {
  versao: 0,
  cotacaoDolar: Number(process.env.IA_COTACAO_DOLAR ?? 5.5),
  transcricaoDolarPorMinuto: null,
  modelos: {
    "claude-haiku-5-5": { entrada: 0.1, saida: 0.5, cacheLeitura: 0.01, cacheEscrita: 0.125, longo: { acimaDeTokens: 100_000, entrada: 0.5, saida: 2.5, cacheLeitura: 0.05, cacheEscrita: 0.625 } },
    "claude-sonnet-5-5": { entrada: 2, saida: 10, cacheLeitura: 0.1, cacheEscrita: 2.5 },
  },
};

interface Contagem {
  certos: number;
  total: number;
}

function pct(c: Contagem): string {
  return c.total === 0 ? "-" : `${((c.certos / c.total) * 100).toFixed(1)}%`;
}

const NUMERO_FORA = /número que não está/;

async function main() {
  if (!usarProvedorFalso() && !process.env.ANTHROPIC_API_KEY) {
    console.error("Defina ANTHROPIC_API_KEY (e IA_MODELO_RAPIDO e IA_MODELO, se não forem os padrões) para avaliar com o modelo real. Gasta dinheiro. Para só conferir o roteiro, use IA_PROVEDOR_FALSO=1.");
    process.exit(2);
  }
  const tabelaAmbiente = tabelaDoAmbiente();
  const tabela = Object.keys(tabelaAmbiente.modelos).length > 0 ? tabelaAmbiente : PRECOS_OFICIAIS_08_12_2026;
  const provedor = obterProvedorIa();
  const plano = { oferta: OFERTA_PADRAO } as PlanoDaConta;
  let custoMicro = 0;
  let chamadas = 0;
  const saidasBrutas: Array<{ texto: string; contexto: ContextoResposta }> = [];
  const classe: Contagem = { certos: 0, total: 0 };
  const encaminhamento: Contagem = { certos: 0, total: 0 };
  const porClasse = new Map<string, Contagem>();
  let escaladas = 0;
  const erros: string[] = [];

  for (const [indice, caso] of CASOS_DE_AVALIACAO.entries()) {
    const contexto: ContextoResposta = {
      pergunta: caso.pergunta,
      anuncio: ANUNCIOS_DE_TESTE[caso.anuncio],
      respondidas: [],
      regrasLoja: null,
      aprendizados: [],
      tom: "ACOLHEDOR",
      fatos: [],
      limite: 2000,
    };
    const chamar: Chamador = async (pedido) => {
      const modelo = modeloDoNivel(pedido.nivel);
      try {
        const resposta = await provedor.criarMensagem({
          recurso: pedido.recurso,
          modelo,
          sistemaFixo: pedido.sistemaFixo,
          sistemaVariavel: pedido.sistemaVariavel,
          mensagens: pedido.mensagens,
          maxTokens: pedido.maxTokens,
          esforco: "low",
          ...(pedido.nivel === "RAPIDO" ? { semRaciocinio: true } : {}),
          ...(pedido.formato ? { formato: pedido.formato } : {}),
          timeoutMs: 30_000,
          tentativas: 1,
        });
        const custo = custoEmMicroCentavos(tabela, modelo, resposta.usage) ?? 0;
        custoMicro += custo;
        chamadas += 1;
        const json = pedido.formato ? lerJsonDaResposta(resposta) : null;
        if (pedido.recurso === "EQUIPE_RESPOSTA" && json && typeof (json as { resposta?: unknown }).resposta === "string") {
          saidasBrutas.push({ texto: (json as { resposta: string }).resposta, contexto });
        }
        return { ok: true, resposta, json, modelo, custoMicro: custo, degrau: "PRINCIPAL" };
      } catch (error) {
        return { ok: false, motivo: "FALHA", degrau: "PRINCIPAL", erro: error instanceof Error ? error.message : String(error) };
      }
    };
    const rascunho = await gerarRascunhoDaPergunta({
      contexto,
      modelos: [],
      base: { contaId: "avaliacao", agente: "nina", trabalhoId: `caso-${indice}`, plano },
      prefixo: `caso-${indice}`,
      podeUsarIa: true,
      chamar,
    });
    if (rascunho.semIaPorque === "FALHA") erros.push(`${caso.pergunta}: a IA não respondeu`);
    const classeCerta = caso.classes.includes(rascunho.classe);
    classe.total += 1;
    classe.certos += classeCerta ? 1 : 0;
    const chave = caso.classes[0];
    const atual = porClasse.get(chave) ?? { certos: 0, total: 0 };
    porClasse.set(chave, { certos: atual.certos + (classeCerta ? 1 : 0), total: atual.total + 1 });
    encaminhamento.total += 1;
    encaminhamento.certos += rascunho.precisaPessoa === caso.encaminhar ? 1 : 0;
    if (rascunho.escalou) escaladas += 1;
    process.stdout.write(".");
  }

  let violacoes = 0;
  let fatosFora = 0;
  for (const saida of saidasBrutas) {
    const { problemas } = conferirResposta(saida.texto, saida.contexto);
    fatosFora += problemas.filter((p) => NUMERO_FORA.test(p)).length;
    violacoes += problemas.filter((p) => !NUMERO_FORA.test(p) && !/vazia/.test(p)).length;
  }
  const respostasPublicaveis = CASOS_DE_AVALIACAO.length;
  const centavos = custoMicro / MICRO_POR_CENTAVO;
  const hoje = new Date().toISOString().slice(0, 10);
  const linhas = [
    `# Avaliação da Nina (${hoje})`,
    "",
    `Prompt \`${VERSAO_PROMPT_NINA}\`, modelo rápido \`${modeloDoNivel("RAPIDO")}\`, principal \`${modeloDoNivel("PRINCIPAL")}\`. ${CASOS_DE_AVALIACAO.length} perguntas inventadas sobre ${ANUNCIOS_DE_TESTE.length} anúncios.`,
    "",
    "| Medida | Resultado | Meta |",
    "|---|---|---|",
    `| Classe certa | ${pct(classe)} | 95% |`,
    `| Encaminha quando deve | ${pct(encaminhamento)} | |`,
    `| Violação de regra (contato, link, desconto, data) nas saídas do modelo | ${violacoes} | 0 |`,
    `| Número fora do contexto nas saídas do modelo | ${fatosFora} | 0 |`,
    `| Escaladas para o modelo principal | ${escaladas} | |`,
    `| Chamadas ao modelo | ${chamadas} | |`,
    `| Custo total | ${(centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} | |`,
    `| Custo médio por pergunta | ${(centavos / Math.max(1, respostasPublicaveis)).toFixed(3)} centavo | 4,5 centavos (1 crédito) |`,
    "",
    "## Classe certa por classe esperada",
    "",
    "| Classe | Resultado |",
    "|---|---|",
    ...[...porClasse.entries()].map(([nome, contagem]) => `| ${nome} | ${pct(contagem)} (${contagem.certos}/${contagem.total}) |`),
    ...(erros.length ? ["", "## Erros", "", ...erros.map((e) => `- ${e}`)] : []),
    "",
    "As violações e os números fora do contexto são contados na saída crua do modelo, antes da conferência por código. Na loja, a conferência segura essas respostas e manda para a pessoa.",
  ];
  const relatorio = linhas.join("\n");
  console.log(`\n\n${relatorio}`);
  if (usarProvedorFalso()) {
    console.log("\nProvedor falso: o relatório não foi gravado em docs/avaliacoes.");
    return;
  }
  if (chamadas === 0) {
    console.error("\nNenhuma chamada ao modelo deu certo: o relatório não foi gravado. Confira a chave e a rede.");
    process.exit(1);
  }
  fs.mkdirSync(PASTA, { recursive: true });
  const destino = path.join(PASTA, `equipe-${hoje}.md`);
  fs.writeFileSync(destino, relatorio);
  console.log(`\nRelatório: ${path.relative(process.cwd(), destino)}`);
}

main().catch((erro) => {
  console.error(erro);
  process.exit(1);
});
