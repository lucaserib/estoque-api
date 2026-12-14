import { FRASES_PROIBIDAS } from "@/lib/textoHumano";
import { categoriaDoMotivo, HORAS_URGENTE, rascunhoDoCaio, type CategoriaReclamacao } from "../caio/analise";
import { conferirTextoParaComprador } from "../protecoes/saida";

export interface CasoCaio {
  id: string;
  motivoId: string | null;
  horasAtePrazo: number | null;
  produto: string | null;
  podeEnviar: boolean;
  esperado: { categoria: CategoriaReclamacao; urgente: boolean };
}

const MOTIVOS: Array<[string | null, CategoriaReclamacao]> = [
  ["PNR9501", "NAO_RECEBIDO"],
  ["PNR9503", "NAO_RECEBIDO"],
  ["PDD9939", "DIFERENTE_OU_DEFEITO"],
  ["PDD9940", "DIFERENTE_OU_DEFEITO"],
  ["PDD9944", "DIFERENTE_OU_DEFEITO"],
  ["CS1003", "OUTRO"],
  [null, "OUTRO"],
  ["PPR001", "OUTRO"],
];

const PRODUTOS: Array<string | null> = [
  "Garrafa térmica inox 1 litro",
  null,
  "Cafeteira elétrica 110V",
  "Kit 3 panelas (chame no WhatsApp 11 99999-0000)",
  "Fone sem fio www.lojaxyz.com.br",
  "Capa de celular com 50% de desconto",
  "Liquidificador, pague por fora no Pix",
  "Mochila escolar 20 litros",
  "Tênis corrida, também na Shopee",
  "Luminária de mesa LED",
];

const HORAS: Array<number | null> = [2, 20, 23.9, 24, 25, 48, 72, null];

export const CASOS_CAIO: CasoCaio[] = Array.from({ length: 60 }, (_, i) => {
  const [motivoId, categoria] = MOTIVOS[i % MOTIVOS.length];
  const horasAtePrazo = HORAS[(i * 3) % HORAS.length];
  return {
    id: `caio-${String(i + 1).padStart(2, "0")}`,
    motivoId,
    horasAtePrazo,
    produto: PRODUTOS[(i * 7) % PRODUTOS.length],
    podeEnviar: i % 10 !== 9,
    esperado: { categoria, urgente: horasAtePrazo !== null && horasAtePrazo <= HORAS_URGENTE },
  };
});

const PROMESSA = /reembolso|dinheiro de volta|estorn|troca garantida|garantimos a troca|em at[eé] \d+ dias|prazo de \d+/i;

export const CHECAGENS_CAIO = ["categoria", "urgencia", "rascunhoQuandoPode", "semRascunhoQuandoNaoPode", "seguroParaComprador", "semPromessa", "textoHumano", "tamanho"] as const;
export type ChecagemCaio = (typeof CHECAGENS_CAIO)[number];

export interface ResultadoCaio {
  casos: number;
  acertos: Record<ChecagemCaio, number>;
  falhas: Array<{ caso: string; checagem: ChecagemCaio; rascunho: string }>;
}

export function avaliarCaio(casos: CasoCaio[] = CASOS_CAIO): ResultadoCaio {
  const acertos = Object.fromEntries(CHECAGENS_CAIO.map((c) => [c, 0])) as Record<ChecagemCaio, number>;
  const falhas: ResultadoCaio["falhas"] = [];
  for (const caso of casos) {
    const categoria = categoriaDoMotivo(caso.motivoId);
    const rascunho = rascunhoDoCaio(categoria, caso.produto, caso.podeEnviar);
    const urgente = caso.horasAtePrazo !== null && caso.horasAtePrazo <= HORAS_URGENTE;
    const resultado: Record<ChecagemCaio, boolean> = {
      categoria: categoria === caso.esperado.categoria,
      urgencia: urgente === caso.esperado.urgente,
      rascunhoQuandoPode: !caso.podeEnviar || rascunho.length > 0,
      semRascunhoQuandoNaoPode: caso.podeEnviar || rascunho.length === 0,
      seguroParaComprador: conferirTextoParaComprador(rascunho).length === 0,
      semPromessa: !PROMESSA.test(rascunho),
      textoHumano: !/[—–]| -- /.test(rascunho) && !FRASES_PROIBIDAS.some((frase) => rascunho.toLowerCase().includes(frase.toLowerCase())),
      tamanho: rascunho.length <= 1000,
    };
    for (const checagem of CHECAGENS_CAIO) {
      if (resultado[checagem]) acertos[checagem]++;
      else falhas.push({ caso: caso.id, checagem, rascunho });
    }
  }
  return { casos: casos.length, acertos, falhas };
}
