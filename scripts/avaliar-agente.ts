import fs from "node:fs";
import path from "node:path";
import { obterProvedorIa, lerJsonDaResposta } from "@/modules/ia/cliente";
import { modeloRapido, usarProvedorFalso } from "@/modules/ia/config";
import { estimarCustoCentavos } from "@/modules/ia/uso";
import { FORNECEDORES_DE_EXEMPLO, FRASES, perguntaDeExemplo, type FraseAvaliacao } from "@/modules/agente/avaliacao/frases";
import { tipoDaPergunta } from "@/modules/agente/perguntas";
import { acharFornecedor } from "@/modules/agente/interpretacao/regras";
import {
  VERSAO_PROMPT_INTERPRETACAO,
  camposParaModelo,
  converterCamposDoModelo,
  lerSaida,
  requisitarInterpretacao,
} from "@/modules/agente/interpretacao/modelo";

const PASTA = path.join(process.cwd(), "docs", "avaliacoes");
const PRECO_PADRAO_HAIKU_DOLAR_MTOK = { entrada: 0.1, saida: 0.5 };

interface Contagem {
  certos: number;
  total: number;
}

function somar(mapa: Map<string, Contagem>, chave: string, certo: boolean) {
  const atual = mapa.get(chave) ?? { certos: 0, total: 0 };
  mapa.set(chave, { certos: atual.certos + (certo ? 1 : 0), total: atual.total + 1 });
}

function percentual(c: Contagem): string {
  return c.total === 0 ? "-" : `${((c.certos / c.total) * 100).toFixed(1)}%`;
}

function igual(esperado: unknown, lido: unknown): boolean {
  if (typeof esperado === "string" && typeof lido === "string") return esperado.trim().toLowerCase() === lido.trim().toLowerCase();
  return JSON.stringify(esperado) === JSON.stringify(lido);
}

function intencaoEquivalente(esperada: string, lida: string): boolean {
  if (esperada === "NAO_SEI") return lida === "PULAR";
  return esperada === lida;
}

function acertoAnterior(): { arquivo: string; acerto: number } | null {
  if (!fs.existsSync(PASTA)) return null;
  const arquivos = fs.readdirSync(PASTA).filter((a) => /^agente-\d{4}-\d{2}-\d{2}\.md$/.test(a)).sort();
  const ultimo = arquivos[arquivos.length - 1];
  if (!ultimo) return null;
  const marca = /<!-- acerto-geral: ([\d.]+) -->/.exec(fs.readFileSync(path.join(PASTA, ultimo), "utf8"));
  return marca ? { arquivo: ultimo, acerto: Number(marca[1]) } : null;
}

async function avaliar(frase: FraseAvaliacao) {
  const pergunta = perguntaDeExemplo(frase.tipo);
  const tipo = tipoDaPergunta(frase.tipo)!;
  const campos = camposParaModelo(pergunta, tipo.campos(pergunta));
  const modelo = modeloRapido();
  const inicio = Date.now();
  const resposta = await requisitarInterpretacao(
    obterProvedorIa(),
    {
      contexto: { contaId: "avaliacao", userId: "avaliacao", papel: "ADMIN" },
      pergunta,
      textoDaPergunta: tipo.textoPadrao,
      texto: frase.texto,
      campos,
      fornecedores: FORNECEDORES_DE_EXEMPLO,
    },
    modelo
  );
  const saida = lerSaida(lerJsonDaResposta(resposta));
  const lidos = saida ? converterCamposDoModelo(saida.campos, campos, frase.tipo) : {};
  if (typeof lidos.fornecedorNome === "string" && !lidos.fornecedorId) {
    const achado = acharFornecedor(lidos.fornecedorNome, FORNECEDORES_DE_EXEMPLO, true);
    if (achado?.valor.fornecedorId) lidos.fornecedorId = achado.valor.fornecedorId;
  }
  const custoConfigurado = estimarCustoCentavos(modelo, resposta.usage);
  const custoDolar =
    (resposta.usage.input_tokens * PRECO_PADRAO_HAIKU_DOLAR_MTOK.entrada + resposta.usage.output_tokens * PRECO_PADRAO_HAIKU_DOLAR_MTOK.saida) /
    1_000_000;
  return {
    intencao: saida?.intencao ?? "INVALIDA",
    lidos,
    tokensEntrada: resposta.usage.input_tokens,
    tokensSaida: resposta.usage.output_tokens,
    cacheLeitura: resposta.usage.cache_read_input_tokens ?? 0,
    custoCentavos: custoConfigurado,
    custoDolar,
    duracaoMs: Date.now() - inicio,
  };
}

async function principal() {
  const forcar = process.argv.includes("--forcar");
  const falso = usarProvedorFalso();
  if (!falso && !process.env.ANTHROPIC_API_KEY) {
    console.error("Defina ANTHROPIC_API_KEY (e IA_MODELO_RAPIDO, se não for o padrão) para avaliar com o modelo real.");
    process.exit(2);
  }
  const frases = FRASES.filter((f) => f.esperado.intencao !== "CONFIRMAR");
  const porTipo = new Map<string, Contagem>();
  const porCampo = new Map<string, Contagem>();
  const intencoes: Contagem = { certos: 0, total: 0 };
  const erros: string[] = [];
  let tokensEntrada = 0;
  let tokensSaida = 0;
  let cacheLeitura = 0;
  let custoCentavos = 0;
  let custoDolar = 0;
  let duracao = 0;

  for (const frase of frases) {
    try {
      const resultado = await avaliar(frase);
      tokensEntrada += resultado.tokensEntrada;
      tokensSaida += resultado.tokensSaida;
      cacheLeitura += resultado.cacheLeitura;
      custoCentavos += resultado.custoCentavos ?? 0;
      custoDolar += resultado.custoDolar;
      duracao += resultado.duracaoMs;
      const intencaoCerta = intencaoEquivalente(frase.esperado.intencao, resultado.intencao);
      intencoes.certos += intencaoCerta ? 1 : 0;
      intencoes.total += 1;
      let fraseCerta = intencaoCerta;
      for (const [campo, valor] of Object.entries(frase.esperado.campos ?? {})) {
        const certo = igual(valor, resultado.lidos[campo]);
        somar(porCampo, `${frase.tipo}.${campo}`, certo);
        fraseCerta = fraseCerta && certo;
      }
      somar(porTipo, frase.tipo, fraseCerta);
      if (!fraseCerta) erros.push(`- \`${frase.id}\` "${frase.texto}": esperado ${JSON.stringify(frase.esperado)}, lido ${resultado.intencao} ${JSON.stringify(resultado.lidos)}`);
    } catch (error) {
      somar(porTipo, frase.tipo, false);
      intencoes.total += 1;
      erros.push(`- \`${frase.id}\`: falhou (${error instanceof Error ? error.message : String(error)})`);
    }
  }

  const geral = [...porTipo.values()].reduce((t, c) => ({ certos: t.certos + c.certos, total: t.total + c.total }), { certos: 0, total: 0 });
  const acertoGeral = geral.total === 0 ? 0 : geral.certos / geral.total;
  const anterior = acertoAnterior();
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const relatorio = [
    `# Avaliação do Kubo com o modelo real (${hoje})`,
    "",
    `<!-- acerto-geral: ${acertoGeral.toFixed(4)} -->`,
    "",
    `- Modelo: \`${modeloRapido()}\`${falso ? " (provedor falso, só para conferir o script)" : ""}`,
    `- Versão do prompt: \`${VERSAO_PROMPT_INTERPRETACAO}\``,
    `- Frases avaliadas: ${geral.total} (as de "Está certo", "Não tem" e "Só vendo no ML" são só de botão e regra e ficam fora)`,
    `- Acerto geral (intenção e todos os campos certos): **${percentual(geral)}**`,
    `- Acerto da intenção: ${percentual(intencoes)}`,
    `- Tokens: ${tokensEntrada} de entrada (${cacheLeitura} lidos do cache), ${tokensSaida} de saída`,
    `- Custo total: ${custoCentavos > 0 ? `R$ ${(custoCentavos / 100).toFixed(4)} pelos preços IA_PRECO_*` : "IA_PRECO_* não definidos"}; US$ ${custoDolar.toFixed(5)} pelo preço de tabela do Haiku 5.5 (US$ 0,10 / 0,50 por milhão)`,
    `- Custo médio por resposta: US$ ${(custoDolar / Math.max(1, geral.total)).toFixed(6)}; tempo médio ${Math.round(duracao / Math.max(1, geral.total))} ms`,
    anterior ? `- Avaliação anterior: ${anterior.arquivo}, acerto ${(anterior.acerto * 100).toFixed(1)}%` : "- Primeira avaliação registrada",
    "",
    "## Por tipo de pergunta",
    "",
    "| Tipo | Acerto | Frases |",
    "|---|---|---|",
    ...[...porTipo.entries()].map(([tipo, c]) => `| ${tipo} | ${percentual(c)} | ${c.total} |`),
    "",
    "## Por campo",
    "",
    "| Campo | Acerto | Casos |",
    "|---|---|---|",
    ...[...porCampo.entries()].sort().map(([campo, c]) => `| ${campo} | ${percentual(c)} | ${c.total} |`),
    "",
    "## Erros",
    "",
    ...(erros.length > 0 ? erros : ["Nenhum."]),
    "",
  ].join("\n");

  console.log(relatorio);
  if (falso && !forcar) {
    console.log("\nProvedor falso: o relatório não foi gravado em docs/avaliacoes.");
    return;
  }
  fs.mkdirSync(PASTA, { recursive: true });
  const destino = path.join(PASTA, `agente-${hoje}.md`);
  fs.writeFileSync(destino, relatorio);
  console.log(`\nGravado em ${path.relative(process.cwd(), destino)}`);
  if (anterior && acertoGeral + 1e-9 < anterior.acerto) {
    console.error(`\nO acerto caiu de ${(anterior.acerto * 100).toFixed(1)}% para ${(acertoGeral * 100).toFixed(1)}%. A troca de prompt ou modelo não deve entrar.`);
    process.exit(1);
  }
}

principal().catch((error) => {
  console.error(error);
  process.exit(1);
});
