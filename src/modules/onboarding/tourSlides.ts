import type { LucideIcon } from "lucide-react";
import { Boxes, Link2, Compass, LayoutGrid, AlertTriangle, Rocket, Users } from "lucide-react";
import { FRASE_DO_PRODUTO } from "@/modules/comercial/comunicacao";
import { contarCreditos, creditosPorMes } from "@/modules/equipeIa/frases";

export interface SlideTour {
  icon: LucideIcon;
  titulo: string;
  texto: string;
}

export const SLIDES_TOUR: SlideTour[] = [
  {
    icon: Boxes,
    titulo: "O estoque e o lucro da sua loja, num cubo só",
    texto:
      "O Skubo junta Mercado Livre, Bling e estoque num lugar só, pra você saber o que vender, repor e quanto sobra no fim do mês.",
  },
  {
    icon: Link2,
    titulo: "De onde vêm os números",
    texto:
      "Preço e estoque vêm direto do Mercado Livre e do Bling, sincronizados sozinhos. Custo vem das suas compras confirmadas. Nada aqui é estimado sem avisar.",
  },
  {
    icon: Compass,
    titulo: "O passo a passo da configuração",
    texto:
      "A tela \"Configurar minha loja\" conduz você passo a passo: conectar, trazer o catálogo, vincular anúncios, preencher custo. Cada passo libera o próximo.",
  },
  {
    icon: LayoutGrid,
    titulo: "Onde fica cada coisa",
    texto:
      "Vendas e lucro, Estoque e compras, Anúncios e Ajustes: os 4 grupos do menu lateral. No celular, a mesma coisa numa barra embaixo.",
  },
  {
    icon: AlertTriangle,
    titulo: "Pendências que avisam antes de um prejuízo",
    texto:
      "Produto sem custo, margem negativa, venda sem vínculo. O Skubo mostra isso antes de virar um problema maior, com um botão que resolve.",
  },
  {
    icon: Rocket,
    titulo: "Pronto pra começar",
    texto: "Vamos deixar sua loja configurada. Leva menos de 15 minutos.",
  },
];

export interface EquipeNoTour {
  nomes: string;
  plural: boolean;
  creditosMes: number;
  gastoResposta: number;
  gastoOrdem: number;
}

export function slideDaEquipe(equipe: EquipeNoTour): SlideTour {
  return {
    icon: Users,
    titulo: `${equipe.nomes} já ${equipe.plural ? "fazem" : "faz"} parte da sua assinatura`,
    texto: `A equipe de IA deixa o trabalho pronto e espera o seu ok: nada vai para o comprador sem passar por você. São ${creditosPorMes(equipe.creditosMes)}: uma resposta gasta ${contarCreditos(equipe.gastoResposta)} e um pedido ao Kubo gasta ${contarCreditos(equipe.gastoOrdem)}. Para começar, abra Equipe IA no menu.`,
  };
}

export function slidesDoTour(equipe: EquipeNoTour | null): SlideTour[] {
  if (!equipe) return SLIDES_TOUR;
  const [primeiro, ...resto] = SLIDES_TOUR;
  return [{ ...primeiro, titulo: FRASE_DO_PRODUTO.slice(0, -1) }, slideDaEquipe(equipe), ...resto];
}
