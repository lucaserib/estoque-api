import type { Metadata } from "next";
import { obterConfiguracaoComercial } from "@/modules/comercial/configuracao";
import { ofertaComEquipe } from "@/modules/comercial/ofertaComEquipe";
import { degustacaoGeralLigada, equipeIaLigadaNoServidor, equipeNaOfertaPublica } from "@/modules/equipeIa/config";
import { creditosPorMes } from "@/modules/equipeIa/frases";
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
  const aberta = equipeIaLigadaNoServidor() && (await obterConfiguracaoPlataforma().then((p) => p.ligada && (p.liberarTodas || degustacaoGeralLigada())).catch(() => false));
  const oferta = ofertaComEquipe(configuracao, equipeNaOfertaPublica());
  const incluida = oferta && { nomes: oferta.nomes, plural: oferta.plural, creditos: creditosPorMes(oferta.creditosMes), preco: oferta.preco, passoSeguinte: oferta.passoSeguinte };
  return <Vitrine vitrine={montarVitrine(configuracao.equipeIa, aberta, incluida)} destino={destinoDoCadastro(parametros)} />;
}
