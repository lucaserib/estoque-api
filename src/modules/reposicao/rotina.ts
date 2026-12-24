import { prisma } from "@/lib/prisma";
import { calcularReposicaoConta, type SugestaoReposicao } from "@/services/reposicaoService";
import { conferirRecebimentos, type ResumoDoAcompanhamento } from "./acompanhamento";
import { avisarPrazosNoSino, DIAS_PARA_ESPERANDO_VOCE, proporPrazosVencendo, type PrazoParaPropor } from "./avisosDaEquipe";
import { sincronizarComprasPlanejadas, type ResumoDasCompras } from "./compras";
import { prazosEfetivos } from "./dominio/prazosDaLoja";
import { fraseDaRuptura } from "./dominio/textos";
import { conferirAgendamento, prazosAbertos, sincronizarEnviosPlanejados, type ResumoDosEnvios } from "./envios";
import { aposentarTarefasDiariasDoFull, ordenarCartoesParaFazer, quadroDeReposicaoAtual, realocarCartoesDeQuadroArquivado } from "./quadro";

export interface ResumoDaRotina {
  envios: ResumoDosEnvios;
  compras: ResumoDasCompras;
  acompanhamento: ResumoDoAcompanhamento;
  enviosParaAgendar: number;
  prazosNaSemana: number;
  prazosAteAmanha: number;
  propostasDePrazo: number;
  tarefasAposentadas: number;
  sugestoes: SugestaoReposicao[];
}

export async function rodarRotinaDeReposicao(contaId: string, agora: Date = new Date(), sugestoesIniciais?: SugestaoReposicao[]): Promise<ResumoDaRotina> {
  const prazos = prazosEfetivos(await prisma.configuracaoGeral.findUnique({ where: { userId: contaId } }));
  await realocarCartoesDeQuadroArquivado(contaId);
  const acompanhamento = await conferirRecebimentos(contaId, prazos, agora);
  const mexeuNoEstoque = acompanhamento.fechados > 0 || acompanhamento.recebendo > 0;
  const sugestoes = sugestoesIniciais && !mexeuNoEstoque ? sugestoesIniciais : (await calcularReposicaoConta(contaId, agora)).sugestoes;
  const prazosDepois = mexeuNoEstoque ? prazosEfetivos(await prisma.configuracaoGeral.findUnique({ where: { userId: contaId } })) : prazos;

  const envios = await sincronizarEnviosPlanejados(contaId, sugestoes, prazosDepois, agora);
  const marcados = await prisma.envioFull.findMany({ where: { contaId, situacao: { in: ["AGENDADO", "A_CAMINHO"] } }, select: { id: true } });
  for (const envio of marcados) await conferirAgendamento(contaId, envio.id, agora, sugestoes);
  const compras = await sincronizarComprasPlanejadas(contaId, sugestoes, agora);
  await ordenarCartoesParaFazer(contaId);
  const tarefasAposentadas = await aposentarTarefasDiariasDoFull(contaId, agora);

  const abertos = await prazosAbertos(contaId, agora, 7);
  const prazosAteAmanha = abertos.filter((p) => p.dias <= 1).length;
  const enviosVencendo = abertos.filter((p) => p.tipo === "ENVIO" && p.dias <= DIAS_PARA_ESPERANDO_VOCE);
  const detalhes = enviosVencendo.length
    ? await prisma.envioFull.findMany({ where: { id: { in: enviosVencendo.map((p) => p.id) } }, select: { id: true, itens: { select: { quantidadePlanejada: true, rupturaPrevista: true } } } })
    : [];
  const paraPropor: PrazoParaPropor[] = enviosVencendo.map((prazo) => {
    const itens = detalhes.find((d) => d.id === prazo.id)?.itens ?? [];
    return {
      envioId: prazo.id,
      titulo: prazo.titulo,
      limite: prazo.limite,
      produtos: itens.length,
      unidades: itens.reduce((total, item) => total + item.quantidadePlanejada, 0),
      frase: fraseDaRuptura(itens.flatMap((item) => (item.rupturaPrevista ? [item.rupturaPrevista] : []))),
    };
  });
  const propostasDePrazo = await proporPrazosVencendo(contaId, paraPropor, agora);
  const quadro = await quadroDeReposicaoAtual(contaId);
  await avisarPrazosNoSino(contaId, prazosAteAmanha, quadro ? `/operacao/quadros/${quadro.id}` : "/operacao/quadros", agora);

  return {
    envios,
    compras,
    acompanhamento,
    enviosParaAgendar: abertos.filter((p) => p.tipo === "ENVIO").length,
    prazosNaSemana: abertos.length,
    prazosAteAmanha,
    propostasDePrazo,
    tarefasAposentadas,
    sugestoes,
  };
}
