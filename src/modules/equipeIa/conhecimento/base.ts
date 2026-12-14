import fs from "node:fs";
import path from "node:path";
import type { CamadaConhecimento } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { artigosDasPerguntasFrequentes, artigosDoManual } from "@/modules/agente/ajuda";
import { indexarDocumento } from "./busca";

const PASTA_REGRAS_ML = "docs/equipe-ia/regras-ml";

function lerArquivo(relativo: string): string {
  try {
    return fs.readFileSync(path.join(process.cwd(), relativo), "utf8");
  } catch {
    return "";
  }
}

function secoesDasRegras(): Array<{ origemId: string; titulo: string; texto: string }> {
  let arquivos: string[] = [];
  try {
    arquivos = fs.readdirSync(path.join(process.cwd(), PASTA_REGRAS_ML)).filter((nome) => nome.endsWith(".md"));
  } catch {
    return [];
  }
  return arquivos.flatMap((arquivo) => {
    const conteudo = lerArquivo(`${PASTA_REGRAS_ML}/${arquivo}`);
    const tema = /^# (.+)$/m.exec(conteudo)?.[1]?.trim() ?? arquivo;
    return conteudo
      .split(/^## /m)
      .slice(1)
      .map((bloco) => {
        const [titulo, ...linhas] = bloco.trim().split("\n");
        return { origemId: `${arquivo}#${titulo.trim().toLowerCase()}`, titulo: `${tema}: ${titulo.trim()}`, texto: linhas.join("\n").trim() };
      })
      .filter((secao) => secao.texto.length > 0);
  });
}

async function substituirCamada(camada: CamadaConhecimento, origemTipo: string, documentos: Array<{ origemId: string; titulo: string; texto: string }>): Promise<number> {
  for (const documento of documentos) await indexarDocumento({ contaId: null, camada, origemTipo, ...documento });
  await prisma.documentoConhecimento.deleteMany({ where: { contaId: null, origemTipo, origemId: { notIn: documentos.map((d) => d.origemId) } } });
  return documentos.length;
}

export async function sincronizarBaseDeConhecimento(): Promise<{ regrasMl: number; baseSkubo: number }> {
  const regras = secoesDasRegras();
  const artigos = [...artigosDasPerguntasFrequentes(lerArquivo("docs/ajuda/perguntas-frequentes.md")), ...artigosDoManual(lerArquivo("docs/MANUAL-DO-USUARIO.md"))];
  const regrasMl = regras.length ? await substituirCamada("REGRA_ML", "REGRA_ML", regras) : 0;
  const baseSkubo = artigos.length
    ? await substituirCamada("BASE_SKUBO", "BASE_SKUBO", artigos.map((a) => ({ origemId: a.id, titulo: a.titulo, texto: a.texto })))
    : 0;
  return { regrasMl, baseSkubo };
}
