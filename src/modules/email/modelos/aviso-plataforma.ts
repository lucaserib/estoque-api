import { definirModelo } from "./tipos";

export type DadosAvisoPlataforma = { titulo: string; texto: string; link: string | null; rotuloLink: string | null };

export const avisoPlataforma = definirModelo<DadosAvisoPlataforma>({
  chave: "aviso-plataforma",
  categoria: "TRANSACIONAL",
  urgente: true,
  montar: (dados) => ({
    assunto: dados.titulo,
    preCabecalho: dados.texto.slice(0, 120),
    corpo: dados.texto,
    ...(dados.link ? { botao: { rotulo: dados.rotuloLink ?? "Abrir o admin", url: dados.link } } : {}),
    motivo: "Você recebeu este e-mail porque administra a plataforma Skubo.",
  }),
});
