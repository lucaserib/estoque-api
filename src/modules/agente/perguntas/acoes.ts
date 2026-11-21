import { z } from "zod";
import type { DadosFila } from "../dados";
import { PAPEIS_DONO, PAPEIS_TODOS, type ChaveTipoPergunta, type TipoPergunta } from "../tipos";
import { perguntaDaConta } from "./comum";
import type { UserRole } from "@prisma/client";

interface DefinicaoAcao {
  chave: ChaveTipoPergunta;
  titulo: string;
  papeis: UserRole[];
  pesoPadrao: number;
  textoPadrao: string;
  rotulo: string;
  href: string;
  critica: boolean;
  relevancia: number;
  contar(dados: DadosFila): number;
}

function produtosCom(dados: DadosFila, codigos: string[]): number {
  return dados.produtos.filter((p) => p.pendencias.some((c) => codigos.includes(c))).length;
}

function etapaPendente(dados: DadosFila, id: number): number {
  const etapa = dados.etapas.find((e) => e.id === id);
  return etapa && etapa.status !== "feito" ? 1 : 0;
}

function criarTipoDeAcao(definicao: DefinicaoAcao): TipoPergunta {
  return {
    chave: definicao.chave,
    titulo: definicao.titulo,
    papeis: definicao.papeis,
    pesoPadrao: definicao.pesoPadrao,
    textoPadrao: definicao.textoPadrao,
    botoesPadrao: { abrir: definicao.rotulo, pular: "Depois" },
    variaveisDisponiveis: ["n"],
    somenteAcao: true,
    gerar(dados) {
      const n = definicao.contar(dados);
      if (n === 0) return [];
      return [perguntaDaConta(definicao.chave, { critica: definicao.critica, relevancia: definicao.relevancia, variaveis: { n }, apoio: { href: definicao.href } })];
    },
    botoes(pergunta, rotulos) {
      return [
        { id: "abrir", rotulo: rotulos.abrir ?? definicao.rotulo, acao: "ABRIR", href: String(pergunta.apoio.href ?? definicao.href) },
        { id: "pular", rotulo: rotulos.pular ?? "Depois", acao: "PULAR" },
      ];
    },
    campos() {
      return [];
    },
    esquema: z.object({}),
  };
}

export const tipoConectarMercadoLivre = criarTipoDeAcao({
  chave: "conectar-mercado-livre",
  titulo: "Conectar o Mercado Livre",
  papeis: PAPEIS_DONO,
  pesoPadrao: 10,
  textoPadrao: "Sua conta do Mercado Livre ainda não está conectada. Sem ela eu não enxergo anúncios, preços nem vendas.",
  rotulo: "Conectar agora",
  href: "/integracoes",
  critica: true,
  relevancia: 1,
  contar: (dados) => etapaPendente(dados, 1),
});

export const tipoConectarBling = criarTipoDeAcao({
  chave: "conectar-bling",
  titulo: "Conectar o Bling",
  papeis: PAPEIS_DONO,
  pesoPadrao: 6,
  textoPadrao: "O Bling ainda não está conectado ou pediu atenção. É de lá que vêm estoque e custo dos produtos.",
  rotulo: "Abrir integrações",
  href: "/integracoes",
  critica: false,
  relevancia: 0.8,
  contar: (dados) => etapaPendente(dados, 2),
});

export const tipoSincronizarAnuncios = criarTipoDeAcao({
  chave: "sincronizar-anuncios",
  titulo: "Sincronizar anúncios",
  papeis: ["ADMIN", "COMPRAS", "VENDAS"],
  pesoPadrao: 5,
  textoPadrao: "{n} produtos têm anúncio sem tarifa ou frete atualizado. Sincronizando os anúncios eu calculo a margem certa.",
  rotulo: "Sincronizar anúncios agora",
  href: "/integracoes?sincronizar=1",
  critica: false,
  relevancia: 0.5,
  contar: (dados) => produtosCom(dados, ["SEM_FRETE", "SEM_TARIFA"]),
});

export const tipoEstoqueDivergente = criarTipoDeAcao({
  chave: "estoque-divergente",
  titulo: "Estoque diferente do Bling",
  papeis: ["ADMIN", "COMPRAS", "ESTOQUE"],
  pesoPadrao: 3,
  textoPadrao: "{n} produtos estão com o estoque local diferente do último saldo do Bling. Vale conferir antes de comprar.",
  rotulo: "Ver os produtos",
  href: "/produtos?pendencia=ESTOQUE_DIVERGENTE",
  critica: false,
  relevancia: 0.4,
  contar: (dados) => produtosCom(dados, ["ESTOQUE_DIVERGENTE"]),
});

export const tipoVendaIncompleta = criarTipoDeAcao({
  chave: "venda-incompleta",
  titulo: "Vendas incompletas",
  papeis: PAPEIS_TODOS.filter((p) => p === "ADMIN"),
  pesoPadrao: 3,
  textoPadrao: "{n} produtos tiveram venda sem custo, frete ou vínculo nos últimos 30 dias. As respostas daqui completam essas vendas.",
  rotulo: "Ver no Financeiro",
  href: "/financeiro/conferencia",
  critica: false,
  relevancia: 0.3,
  contar: (dados) => produtosCom(dados, ["VENDA_INCOMPLETA"]),
});
