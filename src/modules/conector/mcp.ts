import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { podeEditar, podeVer } from "@/lib/permissoes";
import { prisma } from "@/lib/prisma";
import { obterSituacaoContaEmCache } from "@/modules/conta/situacao";
import { obterAcessoEquipe } from "@/modules/equipeIa/acesso";
import { registrarEvento } from "@/modules/equipeIa/eventos";
import { avisarAprovadores } from "@/modules/equipeIa/propostas";
import { detectarComandoEscondido } from "@/modules/equipeIa/protecoes/entrada";
import { zodParaJsonSchema } from "@/modules/ia/ferramentas/esquema";
import { executarFerramenta, ferramentasDoPapel } from "@/modules/ia/ferramentas/registro";
import type { SessaoDoConector } from "./oauth";

export const VERSOES_DO_PROTOCOLO = ["2025-11-25", "2025-06-18", "2025-03-26"] as const;
const VERSAO_PADRAO = "2025-06-18";
const VALIDADE_PROPOSTA_MS = 7 * 86_400_000;

type Id = string | number;

interface PedidoJsonRpc {
  jsonrpc?: unknown;
  id?: Id | null;
  method?: unknown;
  params?: unknown;
}

export type RespostaJsonRpc =
  | { jsonrpc: "2.0"; id: Id | null; result: unknown }
  | { jsonrpc: "2.0"; id: Id | null; error: { code: number; message: string } };

interface FerramentaMcp {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: { readOnlyHint: boolean; destructiveHint: boolean; openWorldHint: boolean };
}

const entradaDaProposta = z.object({
  titulo: z.string().trim().min(3).max(120).describe("Título curto da sugestão, como aparece em Aprovações."),
  texto: z.string().trim().min(10).max(2000).describe("O que fazer e por quê, com os números que você leu nas outras ferramentas."),
});

const CRIAR_PROPOSTA: FerramentaMcp = {
  name: "criar_proposta",
  title: "Deixar uma sugestão em Aprovações",
  description:
    "Deixa uma sugestão para a equipe da loja em Aprovações do Skubo. Nada é feito no Mercado Livre: uma pessoa lê, marca como feito ou dispensa. Use depois de consultar os dados, com o motivo e os números.",
  inputSchema: zodParaJsonSchema(entradaDaProposta),
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
};

function ok(id: Id | null, result: unknown): RespostaJsonRpc {
  return { jsonrpc: "2.0", id, result };
}

function erro(id: Id | null, code: number, message: string): RespostaJsonRpc {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function texto(conteudo: string, isError = false) {
  return { content: [{ type: "text", text: conteudo }], isError };
}

async function podePropor(sessao: SessaoDoConector, agora: Date): Promise<boolean> {
  if (!sessao.conexao.escopos.includes("equipe:propor") || !podeEditar(sessao.usuario.role, "EQUIPE_IA_VER")) return false;
  return (await obterAcessoEquipe(sessao.usuario.contaId, agora)).disponivel;
}

export async function ferramentasDaSessao(sessao: SessaoDoConector, agora: Date = new Date()): Promise<FerramentaMcp[]> {
  const leitura = sessao.conexao.escopos.includes("loja:ler")
    ? ferramentasDoPapel(sessao.usuario.role).map((f) => ({
        name: f.nome,
        title: f.rotulo,
        description: f.descricao,
        inputSchema: zodParaJsonSchema(f.esquema),
        annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
      }))
    : [];
  return (await podePropor(sessao, agora)) ? [...leitura, CRIAR_PROPOSTA] : leitura;
}

async function criarProposta(sessao: SessaoDoConector, argumentos: unknown, agora: Date) {
  if (!(await podePropor(sessao, agora))) return texto("Esta conexão não pode deixar sugestões: falta a permissão de propor ou a Equipe IA na loja.", true);
  const lidos = entradaDaProposta.safeParse(argumentos ?? {});
  if (!lidos.success) return texto(`Entrada inválida: ${lidos.error.issues.map((i) => `${i.path.join(".") || "entrada"} ${i.message}`).join("; ")}`, true);
  const comando = detectarComandoEscondido(`${lidos.data.titulo}\n${lidos.data.texto}`);
  if (comando.suspeito) return texto("A sugestão parece trazer instruções para um sistema, não para a loja. Escreva só o que a equipe deve fazer e por quê.", true);
  const { contaId } = sessao.usuario;
  const titulo = `Sugestão: ${lidos.data.titulo}`.slice(0, 200);
  const trabalho = await prisma.trabalhoEquipeIa.create({
    data: {
      contaId,
      agente: "kubo",
      tipo: "pedido_do_conector",
      origem: "ORDEM",
      chaveIdempotencia: `conector:${sessao.conexao.id}:${agora.getTime()}:${Math.random().toString(36).slice(2, 10)}`,
      titulo,
      status: "ESPERANDO_PESSOA",
    },
  });
  const proposta = await prisma.propostaEquipeIa.create({
    data: {
      contaId,
      trabalhoId: trabalho.id,
      agente: "kubo",
      tipoAcao: "PEDIDO_PARA_PESSOA",
      titulo,
      depois: { texto: lidos.data.texto, conector: { clienteNome: sessao.conexao.clienteNome, userId: sessao.usuario.id } } as Prisma.InputJsonValue,
      motivo: `Enviada por ${sessao.conexao.clienteNome}, conectada por uma pessoa da loja, a partir dos dados do Skubo. Nada foi mudado no Mercado Livre.`,
      expiraEm: new Date(agora.getTime() + VALIDADE_PROPOSTA_MS),
    },
  });
  await registrarEvento({ contaId, agente: "kubo", tipo: "ESPERANDO_PESSOA", texto: `recebeu uma sugestão de ${sessao.conexao.clienteNome}: ${lidos.data.titulo}`, trabalhoId: trabalho.id, propostaId: proposta.id });
  await avisarAprovadores(proposta, agora).catch(() => 0);
  return texto(`Sugestão deixada em Aprovações (${proposta.id}). Uma pessoa da loja decide se faz.`);
}

async function chamarFerramenta(sessao: SessaoDoConector, params: Record<string, unknown>, agora: Date) {
  const nome = typeof params.name === "string" ? params.name : "";
  const inicio = Date.now();
  let resultado: ReturnType<typeof texto>;
  const situacao = await obterSituacaoContaEmCache(sessao.usuario.contaId);
  if (!situacao.podeUsar) {
    resultado = texto("A assinatura do Skubo desta loja não está ativa. Os dados voltam quando a assinatura for regularizada.", true);
  } else if (nome === CRIAR_PROPOSTA.name) {
    resultado = await criarProposta(sessao, params.arguments, agora);
  } else if (!sessao.conexao.escopos.includes("loja:ler")) {
    resultado = texto("Esta conexão não pode ler os dados da loja.", true);
  } else {
    const saida = await executarFerramenta(nome, params.arguments ?? {}, {
      contaId: sessao.usuario.contaId,
      userId: sessao.usuario.id,
      papel: sessao.usuario.role,
      podeVerCusto: podeVer(sessao.usuario.role, "VER_CUSTO"),
      agora,
    });
    resultado = texto(saida.conteudo, saida.erro);
  }
  await prisma.chamadaConector.create({
    data: { conexaoId: sessao.conexao.id, contaId: sessao.usuario.contaId, userId: sessao.usuario.id, ferramenta: nome.slice(0, 80) || "?", ok: !resultado.isError, duracaoMs: Date.now() - inicio },
  });
  return resultado;
}

export async function responderMcp(corpo: unknown, sessao: SessaoDoConector, agora: Date = new Date()): Promise<RespostaJsonRpc | null> {
  const pedido = (corpo && typeof corpo === "object" ? corpo : {}) as PedidoJsonRpc;
  const id = typeof pedido.id === "string" || typeof pedido.id === "number" ? pedido.id : null;
  if (pedido.jsonrpc !== "2.0" || typeof pedido.method !== "string") return erro(id, -32600, "Pedido JSON-RPC inválido.");
  const ehNotificacao = pedido.id === undefined;
  const params = (pedido.params && typeof pedido.params === "object" ? pedido.params : {}) as Record<string, unknown>;

  switch (pedido.method) {
    case "initialize": {
      const pedida = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
      const versao = (VERSOES_DO_PROTOCOLO as readonly string[]).includes(pedida) ? pedida : VERSAO_PADRAO;
      return ok(id, {
        protocolVersion: versao,
        capabilities: { tools: {} },
        serverInfo: { name: "skubo", title: "Skubo", version: "1.0.0" },
        instructions:
          "Dados da loja no Skubo: vendas, margem, estoque, reposição, anúncios do Mercado Livre e tarefas. Tudo é só leitura; a única escrita é deixar uma sugestão em Aprovações, que uma pessoa da loja decide.",
      });
    }
    case "ping":
      return ehNotificacao ? null : ok(id, {});
    case "tools/list":
      return ok(id, { tools: await ferramentasDaSessao(sessao, agora) });
    case "tools/call":
      return ok(id, await chamarFerramenta(sessao, params, agora));
    default:
      if (ehNotificacao || pedido.method.startsWith("notifications/")) return null;
      return erro(id, -32601, `Método ${pedido.method} não existe neste servidor.`);
  }
}
