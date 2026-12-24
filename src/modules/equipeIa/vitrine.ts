import { AGENTES, IDS_AGENTES, type IdAgente } from "./agentes";
import { equipeDoPlano, planoQueInclui, type MembroDoPlano } from "./agentesDoPlano";
import type { OfertaEquipeIa } from "./oferta";
import type { EstadoAgente } from "./sala";

export interface LojaDeDemonstracao {
  id: string;
  nome: string;
  segmento: string;
  cor: string;
  logoUrl: string;
}

export interface AgenteDaVitrine {
  id: IdAgente;
  nome: string;
  papel: string;
  faz: string;
  nunca: string;
  cor: string;
  corEscura: string;
  soSugere: boolean;
  estado: EstadoAgente;
  detalhe: string;
}

export interface PlanoDaVitrine {
  id: string;
  nome: string;
  descricao: string;
  precoCentavos: number;
  creditosMes: number;
  contasMl: number;
  equipe: MembroDoPlano[];
}

export interface IncluidaNaVitrine {
  nomes: string;
  plural: boolean;
  creditos: string;
  preco: string;
  passoSeguinte: string | null;
}

export interface DadosDaVitrine {
  aberta: boolean;
  incluida: IncluidaNaVitrine | null;
  agentes: AgenteDaVitrine[];
  planos: PlanoDaVitrine[];
  teste: { dias: number; creditos: number };
  semanas: number[];
}

function logo(fundo: string, desenho: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="12" fill="${fundo}"/>${desenho}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const LOJAS_DE_DEMONSTRACAO: LojaDeDemonstracao[] = [
  {
    id: "aurora",
    nome: "Aurora Casa",
    segmento: "Casa e cozinha",
    cor: "#0E7C66",
    logoUrl: logo("#0E7C66", '<path d="M10 25 24 12l14 13" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 24v13h18V24" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><circle cx="24" cy="29" r="3" fill="#FFD66B"/>'),
  },
  {
    id: "pedal",
    nome: "Pedal Sul",
    segmento: "Ciclismo",
    cor: "#1F5BD6",
    logoUrl: logo("#1F5BD6", '<circle cx="15" cy="30" r="7" fill="none" stroke="#fff" stroke-width="3.5"/><circle cx="33" cy="30" r="7" fill="none" stroke="#fff" stroke-width="3.5"/><path d="M15 30l7-12h8l3 12M22 18l5 12" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'),
  },
  {
    id: "bela",
    nome: "Bela Flor",
    segmento: "Beleza",
    cor: "#C2185B",
    logoUrl: logo("#C2185B", '<g fill="#fff"><circle cx="24" cy="15" r="6"/><circle cx="33" cy="22" r="6"/><circle cx="29" cy="32" r="6"/><circle cx="19" cy="32" r="6"/><circle cx="15" cy="22" r="6"/></g><circle cx="24" cy="24" r="5" fill="#FFD66B"/>'),
  },
  {
    id: "norte",
    nome: "Ferragem Norte",
    segmento: "Ferramentas",
    cor: "#B45309",
    logoUrl: logo("#B45309", '<path d="M24 9l13 7.5v15L24 39l-13-7.5v-15z" fill="#fff"/><circle cx="24" cy="24" r="6" fill="#B45309"/>'),
  },
];

const ESTADO_DE_DEMONSTRACAO: Record<IdAgente, { estado: EstadoAgente; detalhe: string }> = {
  kubo: { estado: "TRABALHANDO", detalhe: "Montando o resumo das 8h" },
  nina: { estado: "TRABALHANDO", detalhe: "Respondendo sobre voltagem" },
  caio: { estado: "ESPERANDO", detalhe: "Resposta pronta, prazo em 20 h" },
  duda: { estado: "LIVRE", detalhe: "3 preços revisados hoje" },
  teo: { estado: "TRABALHANDO", detalhe: "Comparando Ads com o lucro" },
  lia: { estado: "ESPERANDO", detalhe: "Descrição nova para aprovar" },
  beto: { estado: "LIVRE", detalhe: "Pedido de compra em rascunho" },
};

export const SEMANAS_DE_DEMONSTRACAO = [140, 210, 260, 330, 390, 455, 520, 610];

export interface PropostaDeExemplo {
  agente: IdAgente;
  titulo: string;
  horasAtePrazo: number | null;
}

export const ESPERANDO_DE_EXEMPLO: PropostaDeExemplo[] = [
  { agente: "caio", titulo: "Reclamação 4182 vence amanhã, 14h.", horasAtePrazo: 20 },
  { agente: "lia", titulo: "Descrição nova do kit potes.", horasAtePrazo: null },
];

export interface PassoDoCicloDeExemplo {
  agente: IdAgente;
  tipo: "TRABALHANDO" | "TRABALHO_CRIADO" | "RESUMO";
  texto: string;
  de?: IdAgente;
}

export const CICLO_DE_EXEMPLO: PassoDoCicloDeExemplo[] = [
  { agente: "nina", tipo: "RESUMO", texto: "Respondi: cabe no porta-copo do carro." },
  { agente: "beto", tipo: "TRABALHANDO", texto: "Garrafa: 8 no local, acaba no Full em 6 dias." },
  { agente: "duda", tipo: "TRABALHO_CRIADO", de: "kubo", texto: "Duda, confere o preço do organizador?" },
  { agente: "nina", tipo: "RESUMO", texto: "Respondi a voltagem da luminária." },
  { agente: "teo", tipo: "TRABALHANDO", texto: "Este anúncio gasta mais do que lucra." },
  { agente: "duda", tipo: "TRABALHANDO", texto: "Comparando com a referência do Mercado Livre." },
  { agente: "beto", tipo: "TRABALHO_CRIADO", de: "kubo", texto: "Beto, quando chega a compra?" },
  { agente: "nina", tipo: "RESUMO", texto: "Respondi o prazo para Recife." },
];

export function montarVitrine(oferta: Pick<OfertaEquipeIa, "planos" | "teste">, aberta: boolean, incluida: IncluidaNaVitrine | null = null): DadosDaVitrine {
  return {
    aberta,
    incluida,
    agentes: IDS_AGENTES.map((id) => {
      const a = AGENTES[id];
      return { id, nome: a.nome, papel: a.papel, faz: a.faz, nunca: a.nunca, cor: a.cor, corEscura: a.corEscura, soSugere: a.dependeDoCiclo20, ...ESTADO_DE_DEMONSTRACAO[id] };
    }),
    planos: oferta.planos
      .filter((p) => p.ativo && !p.incluido)
      .map((p) => ({ id: p.id, nome: p.nome, descricao: p.descricao, precoCentavos: p.precoCentavos, creditosMes: p.creditosMes, contasMl: p.contasMl, equipe: equipeDoPlano(oferta, p.id) })),
    teste: { dias: oferta.teste.dias, creditos: oferta.teste.creditos },
    semanas: SEMANAS_DE_DEMONSTRACAO,
  };
}

export const AGENTES_PUBLICOS: IdAgente[] = ["nina", "caio", "duda", "teo", "lia", "beto"];

const QUANDO_TRABALHA: Record<IdAgente, string> = {
  kubo: "Recebe seus pedidos a qualquer hora e monta o resumo do dia às 8h e a reunião da semana na sexta às 17h.",
  nina: "Confere as perguntas sem resposta e as mensagens de pós-venda ao longo do dia. Quando o Mercado Livre avisa uma pergunta nova, ela entra na fila da Nina.",
  caio: "Às 8h e às 16h confere os prazos das reclamações. Quando o Mercado Livre avisa uma reclamação nova, ela entra na fila do Caio.",
  duda: "Todo dia às 6h revê os preços, com no máximo 5 sugestões por dia.",
  teo: "Todo dia às 6h30 compara o gasto do Ads com o lucro, e na segunda às 7h faz a análise da semana.",
  lia: "Todo domingo às 22h revisa as fichas dos anúncios. Também atende os pedidos da Nina e do Caio durante a semana.",
  beto: "Todo dia às 7h confere estoque, Full e compras, e avisa a Duda e o Téo quando um produto vai acabar.",
};

export interface PaginaPublicaDoAgenteDados {
  id: IdAgente;
  nome: string;
  papel: string;
  faz: string;
  nunca: string;
  cor: string;
  soSugere: boolean;
  quando: string;
  planoQueInclui: string | null;
}

export function paginaPublicaDoAgente(oferta: Pick<OfertaEquipeIa, "planos">, id: string): PaginaPublicaDoAgenteDados | null {
  const agente = AGENTES_PUBLICOS.find((a) => a === id);
  if (!agente) return null;
  const definicao = AGENTES[agente];
  return { id: agente, nome: definicao.nome, papel: definicao.papel, faz: definicao.faz, nunca: definicao.nunca, cor: definicao.cor, soSugere: definicao.dependeDoCiclo20, quando: QUANDO_TRABALHA[agente], planoQueInclui: planoQueInclui(oferta, agente) };
}

