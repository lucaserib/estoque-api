import type { CamadaConhecimento } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AGORA_UTC } from "../sql";
import type { Trecho } from "./tipos";

export interface NovoDocumento {
  contaId: string | null;
  camada: CamadaConhecimento;
  origemTipo: string;
  origemId: string;
  titulo: string;
  texto: string;
  validoAte?: Date | null;
}

export async function indexarDocumento(documento: NovoDocumento): Promise<void> {
  const dados = {
    contaId: documento.contaId,
    camada: documento.camada,
    titulo: documento.titulo.slice(0, 300),
    texto: documento.texto.slice(0, 8_000),
    validoAte: documento.validoAte ?? null,
  };
  await prisma.documentoConhecimento.upsert({
    where: { origemTipo_origemId: { origemTipo: documento.origemTipo, origemId: documento.origemId } },
    create: { ...dados, origemTipo: documento.origemTipo, origemId: documento.origemId },
    update: dados,
  });
}

export async function indexarPoliticas(contaId: string): Promise<void> {
  const politicas = await prisma.politicaLoja.findMany({ where: { contaId } });
  for (const politica of politicas) {
    await indexarDocumento({ contaId, camada: "MEMORIA_LOJA", origemTipo: "POLITICA", origemId: `${contaId}:${politica.tipo}`, titulo: `Política da loja: ${politica.tipo.toLowerCase()}`, texto: politica.texto });
  }
  await prisma.documentoConhecimento.deleteMany({
    where: { contaId, origemTipo: "POLITICA", origemId: { notIn: politicas.map((p) => `${contaId}:${p.tipo}`) } },
  });
}

const SINONIMOS: Array<[RegExp, string]> = [
  [/devolv/i, "devolução troca"],
  [/\b(nf|nfe|nota)\b/i, "nota fiscal"],
  [/quebr|estrag|parou de funcionar|com defeito/i, "defeito garantia"],
  [/\b(zap|whats|wpp)\b/i, "whatsapp contato"],
  [/reembols|estorn/i, "reembolso devolução"],
];

export function expandirConsulta(consulta: string): string {
  const extras = SINONIMOS.filter(([padrao]) => padrao.test(consulta)).map(([, termos]) => termos);
  return [consulta, ...extras].join(" ");
}

export async function buscar(contaId: string, consulta: string, camadas: CamadaConhecimento[], limite = 6): Promise<Trecho[]> {
  const texto = expandirConsulta(consulta.trim().slice(0, 500));
  if (!texto || camadas.length === 0) return [];
  const linhas = await prisma.$queryRaw<Array<Omit<Trecho, "nota"> & { nota: number }>>`
    WITH consulta AS (
      SELECT
        NULLIF(array_to_string(tsvector_to_array(to_tsvector('portuguese', skubo_sem_acento(${texto}))), ' | '), '') AS termos,
        skubo_sem_acento(${texto}) AS limpa
    )
    SELECT d."id", d."camada"::text AS "camada", d."origemTipo", d."origemId", d."titulo", d."texto",
      (COALESCE(ts_rank_cd(d."busca", to_tsquery('simple', c.termos)), 0) + similarity(skubo_sem_acento(d."titulo"), c.limpa))::float8 AS "nota"
    FROM "documentos_conhecimento" d, consulta c
    WHERE (d."contaId" = ${contaId} OR d."contaId" IS NULL)
      AND d."camada"::text IN (${Prisma.join(camadas)})
      AND (d."validoAte" IS NULL OR d."validoAte" > ${AGORA_UTC})
      AND ((c.termos IS NOT NULL AND d."busca" @@ to_tsquery('simple', c.termos)) OR similarity(skubo_sem_acento(d."titulo"), c.limpa) > 0.3)
    ORDER BY "nota" DESC, d."updatedAt" DESC
    LIMIT ${limite}`;
  return linhas.map((linha) => ({ ...linha, nota: Number(linha.nota) }));
}
