import { prisma } from "@/lib/prisma";

import { ROTULO_ESTADO, type EstadoProduto } from "./estadosProduto";

export { ROTULO_ESTADO, type EstadoProduto };

export const ESTADOS_VIVOS: EstadoProduto[] = ["NOVO", "ATIVO"];
export const DIAS_PARA_PARADO_PADRAO = 90;
export const DIAS_DE_PRODUTO_NOVO = 30;
const DIA_MS = 24 * 60 * 60 * 1000;

export interface ProdutoParaCiclo {
  foraDeLinha: boolean;
  inativoNoBling: boolean;
  criadoEm: Date;
}

export interface VendasParaCiclo {
  ultimaVendaEm: Date | null;
}

export interface AnunciosParaCiclo {
  ativos: number;
  componenteDeKitComAnuncioAtivo: boolean;
}

export interface ConfigCiclo {
  diasParaParado: number;
}

export interface EstadoDoProduto {
  estado: EstadoProduto;
  avisoBlingInativo: boolean;
  motivo: string;
}

function dias(n: number): string {
  return `${n} ${n === 1 ? "dia" : "dias"}`;
}

export function estadoDoProduto(
  produto: ProdutoParaCiclo,
  vendas: VendasParaCiclo,
  anuncios: AnunciosParaCiclo,
  config: ConfigCiclo,
  agora: Date
): EstadoDoProduto {
  const jaVendeu = vendas.ultimaVendaEm != null;
  const avisoBlingInativo = produto.inativoNoBling;
  if (produto.foraDeLinha) {
    return { estado: "FORA_DE_LINHA", avisoBlingInativo, motivo: "Você marcou este produto como fora de linha." };
  }
  if (agora.getTime() - produto.criadoEm.getTime() < DIAS_DE_PRODUTO_NOVO * DIA_MS) {
    return { estado: "NOVO", avisoBlingInativo, motivo: `Cadastrado há menos de ${dias(DIAS_DE_PRODUTO_NOVO)}.` };
  }
  if (anuncios.ativos === 0 && !anuncios.componenteDeKitComAnuncioAtivo) {
    return {
      estado: "SEM_ANUNCIO",
      avisoBlingInativo,
      motivo: "Nenhum anúncio ativo vende este produto (pausado ou finalizado conta como sem anúncio).",
    };
  }
  const referencia = vendas.ultimaVendaEm ?? produto.criadoEm;
  const diasSemVender = Math.floor((agora.getTime() - referencia.getTime()) / DIA_MS);
  if (diasSemVender >= config.diasParaParado) {
    return {
      estado: "PARADO",
      avisoBlingInativo,
      motivo: jaVendeu
        ? `Sem venda há ${dias(diasSemVender)} (o limite é ${dias(config.diasParaParado)}).`
        : `Nunca vendeu e está cadastrado há mais de ${dias(config.diasParaParado)}.`,
    };
  }
  return { estado: "ATIVO", avisoBlingInativo, motivo: "Tem anúncio ativo e vendeu dentro do prazo." };
}

export function estaVivo(estado: EstadoProduto | undefined): boolean {
  return estado != null && ESTADOS_VIVOS.includes(estado);
}

export interface EstadoComData extends EstadoDoProduto {
  ultimaVendaEm: Date | null;
}

export async function calcularEstadosDaConta(
  contaId: string,
  agora: Date = new Date()
): Promise<Map<string, EstadoComData>> {
  const [config, produtos, vendasPorProduto] = await Promise.all([
    prisma.configuracaoGeral.findUnique({ where: { userId: contaId }, select: { diasParaParado: true } }),
    prisma.produto.findMany({
      where: { userId: contaId },
      select: {
        id: true,
        foraDeLinha: true,
        inativoNoBling: true,
        createdAt: true,
        ProdutoMercadoLivre: { where: { mlStatus: "active" }, select: { id: true } },
        componentes: { select: { produtoId: true } },
      },
    }),
    ultimaVendaPorProduto(contaId),
  ]);

  const kitsComAnuncio = new Set(produtos.filter((p) => p.componentes.length > 0 && p.ProdutoMercadoLivre.length > 0).map((p) => p.id));
  const componenteDeKitAtivo = new Set<string>();
  const ultimaVenda = new Map(vendasPorProduto);
  for (const kit of produtos.filter((p) => p.componentes.length > 0)) {
    const vendaDoKit = vendasPorProduto.get(kit.id) ?? null;
    for (const c of kit.componentes) {
      if (kitsComAnuncio.has(kit.id)) componenteDeKitAtivo.add(c.produtoId);
      if (vendaDoKit) {
        const atual = ultimaVenda.get(c.produtoId) ?? null;
        if (!atual || vendaDoKit > atual) ultimaVenda.set(c.produtoId, vendaDoKit);
      }
    }
  }

  const diasParaParado = config?.diasParaParado ?? DIAS_PARA_PARADO_PADRAO;
  const resultado = new Map<string, EstadoComData>();
  for (const produto of produtos) {
    const ultimaVendaEm = ultimaVenda.get(produto.id) ?? null;
    const estado = estadoDoProduto(
      { foraDeLinha: produto.foraDeLinha, inativoNoBling: produto.inativoNoBling, criadoEm: produto.createdAt },
      { ultimaVendaEm },
      { ativos: produto.ProdutoMercadoLivre.length, componenteDeKitComAnuncioAtivo: componenteDeKitAtivo.has(produto.id) },
      { diasParaParado },
      agora
    );
    resultado.set(produto.id, { ...estado, ultimaVendaEm });
  }
  return resultado;
}

async function ultimaVendaPorProduto(contaId: string): Promise<Map<string, Date>> {
  const linhas = await prisma.$queryRaw<Array<{ produtoId: string; ultima: Date }>>`
    SELECT i."produtoId" AS "produtoId", MAX(v."dataVenda") AS ultima
    FROM vendas_canal_itens i
    JOIN vendas_canal v ON v.id = i."vendaId"
    WHERE v."userId" = ${contaId}
      AND i."produtoId" IS NOT NULL
      AND v.status IN ('PAGA', 'DEVOLVIDA_PARCIAL', 'EM_MEDIACAO')
    GROUP BY i."produtoId"`;
  return new Map(linhas.map((l) => [l.produtoId, new Date(l.ultima)]));
}
