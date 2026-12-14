import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { obterConfiguracaoComercial } from "@/modules/comercial/configuracao";
import { AGENTES } from "@/modules/equipeIa/agentes";
import { AGENTES_PUBLICOS, paginaPublicaDoAgente } from "@/modules/equipeIa/vitrine";
import { PaginaPublicaDoAgente } from "@/components/equipeIa/vitrine/PaginaPublicaDoAgente";
import { destinoDoCadastro } from "../../destino";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ agente: string }> }): Promise<Metadata> {
  const { agente } = await params;
  const id = AGENTES_PUBLICOS.find((a) => a === agente);
  if (!id) return { title: "Equipe IA | Skubo" };
  return { title: `${AGENTES[id].nome}, ${AGENTES[id].papel.toLowerCase()} com IA para o Mercado Livre | Skubo`, description: AGENTES[id].faz };
}

export default async function PaginaPublicaAgente({ params, searchParams }: { params: Promise<{ agente: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ agente }, parametros, configuracao] = await Promise.all([params, searchParams, obterConfiguracaoComercial()]);
  const dados = paginaPublicaDoAgente(configuracao.equipeIa, agente);
  if (!dados) notFound();
  return <PaginaPublicaDoAgente dados={dados} destino={destinoDoCadastro(parametros)} />;
}
