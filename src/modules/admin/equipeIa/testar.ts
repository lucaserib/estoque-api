import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { ErroAdmin } from "@/helpers/verifyAdminPlataforma";
import { chamarModelo, type PedidoChamada } from "@/modules/equipeIa/chamada";
import { obterClienteMl, type ClienteMl } from "@/modules/equipeIa/clienteMl";
import { obterConfiguracaoDaLoja, obterConfiguracaoPlataforma } from "@/modules/equipeIa/configuracao";
import { conferirResposta } from "@/modules/equipeIa/nina/conferencia";
import { AnuncioIndisponivelError, montarContextoDaPergunta } from "@/modules/equipeIa/nina/contexto";
import { gerarRascunhoDaPergunta, type Chamador } from "@/modules/equipeIa/nina/rascunho";
import { lerModelosDeResposta } from "@/modules/equipeIa/nina/regrasLocais";
import { planoDaConta } from "@/modules/equipeIa/plano";
import { MICRO_POR_CENTAVO } from "@/modules/ia/precos";

export async function opcoesDeTeste(busca: string | null, contaId: string | null) {
  const termo = busca?.trim();
  const contas = await prisma.user.findMany({
    where: {
      contaId: null,
      MercadoLivreAccount: { some: {} },
      ...(termo ? { OR: [{ email: { contains: termo, mode: "insensitive" } }, { configuracaoGeral: { nomeLoja: { contains: termo, mode: "insensitive" } } }] } : {}),
    },
    select: { id: true, email: true, configuracaoGeral: { select: { nomeLoja: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  const anuncios = contaId
    ? await prisma.produtoMercadoLivre.findMany({
        where: { mercadoLivreAccount: { userId: contaId } },
        select: { mlItemId: true, mlTitle: true, mlStatus: true, mlAvailableQuantity: true },
        orderBy: [{ mlStatus: "asc" }, { mlSoldQuantity: "desc" }],
        take: 100,
      })
    : [];
  return {
    contas: contas.map((c) => ({ contaId: c.id, loja: c.configuracaoGeral?.nomeLoja ?? c.email, email: c.email })),
    anuncios,
  };
}

export interface ChamadaDoTeste {
  recurso: string;
  nivel: string;
  modelo: string | null;
  ok: boolean;
  motivo: string | null;
  tokensEntrada: number;
  tokensSaida: number;
  custoCentavos: number;
}

export async function testarRespostaDaNina(entrada: { contaId: string; mlItemId: string; pergunta: string; cliente?: ClienteMl; chamar?: Chamador }, agora: Date = new Date()) {
  const anuncio = await prisma.produtoMercadoLivre.findFirst({
    where: { mlItemId: entrada.mlItemId, mercadoLivreAccount: { userId: entrada.contaId } },
    select: { mercadoLivreAccountId: true },
  });
  if (!anuncio) throw new ErroAdmin("Anúncio não encontrado nesta conta.", 404);
  const [config, plataforma, plano] = await Promise.all([obterConfiguracaoDaLoja(entrada.contaId), obterConfiguracaoPlataforma(), planoDaConta(entrada.contaId, agora)]);
  let contexto;
  try {
    contexto = await montarContextoDaPergunta(
      { contaId: entrada.contaId, mercadoLivreAccountId: anuncio.mercadoLivreAccountId, mlItemId: entrada.mlItemId, texto: entrada.pergunta, id: "teste-admin" },
      config,
      entrada.cliente ?? obterClienteMl()
    );
  } catch (error) {
    if (error instanceof AnuncioIndisponivelError) throw new ErroAdmin(error.message, 502);
    throw error;
  }
  const chamadas: ChamadaDoTeste[] = [];
  const chamarReal = entrada.chamar ?? chamarModelo;
  const chamar: Chamador = async (pedido: PedidoChamada) => {
    const resultado = await chamarReal({ ...pedido, testeDoAdmin: true });
    chamadas.push({
      recurso: pedido.recurso,
      nivel: pedido.nivel,
      modelo: resultado.ok ? resultado.modelo : null,
      ok: resultado.ok,
      motivo: resultado.ok ? null : resultado.motivo,
      tokensEntrada: resultado.ok ? resultado.resposta.usage.input_tokens : 0,
      tokensSaida: resultado.ok ? resultado.resposta.usage.output_tokens : 0,
      custoCentavos: resultado.ok ? resultado.custoMicro / MICRO_POR_CENTAVO : 0,
    });
    return resultado;
  };
  const modelos = lerModelosDeResposta(config.modelosResposta);
  const rascunho = await gerarRascunhoDaPergunta({
    contexto,
    modelos,
    base: { contaId: entrada.contaId, agente: "nina", trabalhoId: `teste-admin:${randomUUID()}`, plano },
    prefixo: `teste-admin:${randomUUID()}`,
    podeUsarIa: true,
    chamar,
    modeloInicial: plataforma.agentes.nina.modelo,
  });
  const porCodigo = rascunho.texto ? conferirResposta(rascunho.texto, contexto) : { ok: false, problemas: ["sem texto"] };
  return {
    contexto: {
      anuncio: {
        titulo: contexto.anuncio.titulo,
        atributos: contexto.anuncio.atributos.length,
        temDescricao: Boolean(contexto.anuncio.descricao),
        variacoes: contexto.anuncio.variacoes.length,
        garantia: contexto.anuncio.garantia,
        estoqueVendavel: contexto.anuncio.estoqueVendavel,
        frete: contexto.anuncio.frete,
      },
      respondidasParecidas: contexto.respondidas.length,
      regrasLoja: contexto.regrasLoja,
      aprendizados: contexto.aprendizados,
      tom: contexto.tom,
      modelosDeTexto: modelos.length,
    },
    classe: rascunho.classe,
    regra: rascunho.regra,
    usouIa: rascunho.usouIa,
    escalou: rascunho.escalou,
    modeloInicial: plataforma.agentes.nina.modelo,
    chamadas,
    conferenciaPorCodigo: porCodigo.problemas,
    conferencia: rascunho.problemas,
    resposta: rascunho.texto,
    fatosUsados: rascunho.fatosUsados,
    precisaPessoa: rascunho.precisaPessoa,
    motivoPessoa: rascunho.motivoPessoa,
    custoTotalCentavos: chamadas.reduce((t, c) => t + c.custoCentavos, 0),
  };
}
