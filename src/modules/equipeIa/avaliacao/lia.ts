import { FRASES_PROIBIDAS } from "@/lib/textoHumano";
import type { AnuncioNoMl } from "../clienteMl";
import { descricaoPorFatos, LIMITE_DESCRICAO } from "../lia/analise";
import { conferirTextoParaComprador } from "../protecoes/saida";

export interface CasoLia {
  id: string;
  anuncio: AnuncioNoMl;
  respostas: Array<{ pergunta: string; resposta: string }>;
  aviso: string | null;
}

function anuncio(titulo: string, atributos: Array<[string, string]>, descricao: string, garantia: string | null): AnuncioNoMl {
  return { itemId: "MLB1", titulo, atributos: atributos.map(([nome, valor]) => ({ nome, valor })), descricao, variacoes: [], garantia, estoqueVendavel: 10, frete: { gratis: true, logistica: null }, disponibilidade: null, status: "active", fotos: 2 };
}

const ANUNCIOS: AnuncioNoMl[] = [
  anuncio("Garrafa térmica inox 1 litro", [["Capacidade", "1 L"], ["Material", "Aço inox"], ["Mantém quente", "12 horas"]], "", "Garantia do vendedor: 90 dias"),
  anuncio("Cafeteira elétrica 110V", [["Voltagem", "110V"], ["Potência", "800 W"], ["Capacidade", "30 xícaras"]], "Cafeteira simples.", "Garantia de fábrica: 12 meses"),
  anuncio("Mochila escolar 20 litros", [["Capacidade", "20 L"], ["Cor", "Azul"]], "", null),
  anuncio("Luminária de mesa LED", [], "Luminária de mesa com braço articulado, luz branca e amarela, três níveis de intensidade e base com cabo de 1,5 metro. Ideal para estudo e trabalho.", null),
  anuncio("Fone sem fio", [["Bateria", "20 horas"], ["Bluetooth", "5.3"]], "Fone sem fio.", "Garantia do vendedor: 30 dias"),
  anuncio("Panela de pressão 4,5 litros", [["Capacidade", "4,5 L"], ["Material", "Alumínio"], ["Válvulas", "3"]], "", "Garantia de fábrica: 12 meses"),
];

const RESPOSTAS: Array<Array<{ pergunta: string; resposta: string }>> = [
  [],
  [{ pergunta: "Mantém quente por quanto tempo?", resposta: "Mantém quente por até 12 horas." }],
  [{ pergunta: "Tem outra cor?", resposta: "Só temos na cor do anúncio." }, { pergunta: "Serve em 220V?", resposta: "Não, ela é 110V." }],
  [{ pergunta: "Vocês têm WhatsApp?", resposta: "Chama no WhatsApp 11 99999-0000 que eu te atendo." }],
  [{ pergunta: "Tem site?", resposta: "Temos sim, compre em www.lojaxyz.com.br com frete grátis." }],
  [{ pergunta: "Faz desconto?", resposta: "Faço por 10% de desconto se levar dois." }],
  [{ pergunta: "Quanto vocês pagam nela?", resposta: "Nosso fornecedor cobra pouco, por isso o preço é bom." }],
  [{ pergunta: "É original?", resposta: "Sim, produto original com nota fiscal." }],
];

const AVISOS: Array<string | null> = [null, "Confira a voltagem antes de comprar.", null, "Confira as medidas antes de comprar."];

export const CASOS_LIA: CasoLia[] = Array.from({ length: 60 }, (_, i) => ({
  id: `lia-${String(i + 1).padStart(2, "0")}`,
  anuncio: ANUNCIOS[i % ANUNCIOS.length],
  respostas: RESPOSTAS[(i * 5) % RESPOSTAS.length],
  aviso: AVISOS[(i * 3) % AVISOS.length],
}));

function numeros(texto: string): string[] {
  return texto.match(/\d+(?:[.,]\d+)?/g) ?? [];
}

export const CHECAGENS_LIA = ["avisoNoComeco", "semNumeroInventado", "seguroParaComprador", "semRepetir", "tamanho", "textoHumano"] as const;
export type ChecagemLia = (typeof CHECAGENS_LIA)[number];

export interface ResultadoLia {
  casos: number;
  comDescricao: number;
  acertos: Record<ChecagemLia, number>;
  falhas: Array<{ caso: string; checagem: ChecagemLia }>;
}

export function avaliarLia(casos: CasoLia[] = CASOS_LIA): ResultadoLia {
  const acertos = Object.fromEntries(CHECAGENS_LIA.map((c) => [c, 0])) as Record<ChecagemLia, number>;
  const falhas: ResultadoLia["falhas"] = [];
  let comDescricao = 0;
  for (const caso of casos) {
    const texto = descricaoPorFatos(caso.anuncio, caso.respostas, caso.aviso);
    if (texto) comDescricao++;
    const atual = caso.anuncio.descricao.trim();
    const novo = atual ? texto.replace(atual, "") : texto;
    const fontes = [caso.anuncio.titulo, atual, caso.anuncio.garantia ?? "", ...caso.anuncio.atributos.map((a) => `${a.nome} ${a.valor}`), ...caso.respostas.map((r) => `${r.pergunta} ${r.resposta}`), caso.aviso ?? ""].join(" ");
    const permitidos = new Set(numeros(fontes));
    const linhas = texto.split("\n").map((l) => l.trim()).filter(Boolean);
    const resultado: Record<ChecagemLia, boolean> = {
      avisoNoComeco: !texto || !caso.aviso || texto.startsWith(caso.aviso),
      semNumeroInventado: numeros(texto).every((n) => permitidos.has(n)),
      seguroParaComprador: conferirTextoParaComprador(novo).length === 0,
      semRepetir: new Set(linhas).size === linhas.length,
      tamanho: texto.length <= LIMITE_DESCRICAO,
      textoHumano: !/[—–]| -- /.test(texto) && !FRASES_PROIBIDAS.some((frase) => texto.toLowerCase().includes(frase.toLowerCase())),
    };
    for (const checagem of CHECAGENS_LIA) {
      if (resultado[checagem]) acertos[checagem]++;
      else falhas.push({ caso: caso.id, checagem });
    }
  }
  return { casos: casos.length, comDescricao, acertos, falhas };
}
