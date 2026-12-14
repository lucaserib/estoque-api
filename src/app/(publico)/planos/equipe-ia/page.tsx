import type { Metadata } from "next";
import { obterConfiguracaoComercial } from "@/modules/comercial/configuracao";
import { equipeIaLigadaNoServidor } from "@/modules/equipeIa/config";
import { obterConfiguracaoPlataforma } from "@/modules/equipeIa/configuracao";
import { montarVitrine } from "@/modules/equipeIa/vitrine";
import { Vitrine } from "@/components/equipeIa/vitrine/Vitrine";
import { destinoDoCadastro } from "../destino";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Equipe IA | Skubo",
  description: "Sete agentes de IA trabalham no seu Mercado Livre: perguntas, reclamações, preço, Mercado Ads, anúncios e estoque, com a sua aprovação.",
};

export default async function PaginaVitrineEquipe({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [configuracao, parametros] = await Promise.all([obterConfiguracaoComercial(), searchParams]);
  const aberta = equipeIaLigadaNoServidor() && (await obterConfiguracaoPlataforma().then((p) => p.ligada && p.liberarTodas).catch(() => false));
  return <Vitrine vitrine={montarVitrine(configuracao.equipeIa, aberta)} destino={destinoDoCadastro(parametros)} />;
}
