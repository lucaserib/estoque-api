"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatBRL } from "@/lib/format";
import { loadPDF } from "@/utils/pdfHelper";
import type { DadosDaReuniao } from "@/modules/equipeIa/reuniao";
import { textoDoCartao } from "@/modules/equipeIa/cartaoDaSemana";
import { MenuEquipe } from "./MenuEquipe";

interface Resposta {
  semanas: string[];
  atual: DadosDaReuniao | null;
  loja: { nome: string | null; logoUrl: string | null };
  podeVerCusto: boolean;
  linkIndicacao: string | null;
}

function data(iso: string): string {
  return new Date(`${iso.slice(0, 10)}T15:00:00Z`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function minutos(total: number): string {
  if (total < 60) return `${total} min`;
  const horas = Math.floor(total / 60);
  return total % 60 ? `${horas} h ${total % 60} min` : `${horas} h`;
}

function Secao({ titulo, id, link, rotuloLink, children }: { titulo: string; id: string; link?: string; rotuloLink?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-card border border-border/80 bg-card p-5 shadow-card">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={id} className="font-display text-base font-semibold text-foreground">
          {titulo}
        </h2>
        {link && (
          <Link href={link} className="text-sm font-medium text-primary hover:underline">
            {rotuloLink ?? "Ver"}
          </Link>
        )}
      </div>
      <div className="mt-3 text-sm text-foreground">{children}</div>
    </section>
  );
}

async function imagemComoDataUrl(url: string): Promise<string | null> {
  try {
    const resposta = await fetch(url);
    if (!resposta.ok) return null;
    const blob = await resposta.blob();
    return await new Promise((resolver) => {
      const leitor = new FileReader();
      leitor.onload = () => resolver(typeof leitor.result === "string" ? leitor.result : null);
      leitor.onerror = () => resolver(null);
      leitor.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function colocarLogo(doc: Awaited<ReturnType<typeof loadPDF>>, logo: string, x: number, y: number): boolean {
  try {
    doc.addImage(logo, x, y, 14, 14);
    return true;
  } catch {
    return false;
  }
}

async function baixarPdf(reuniao: DadosDaReuniao, loja: Resposta["loja"], incluirLucro: boolean) {
  const doc = await loadPDF();
  const margem = 16;
  const largura = doc.internal.pageSize.getWidth() - margem * 2;
  let y = 18;
  const logo = loja.logoUrl ? await imagemComoDataUrl(loja.logoUrl) : null;
  const comLogo = logo ? colocarLogo(doc, logo, margem, y - 6) : false;
  const x = comLogo ? margem + 18 : margem;
  doc.setFontSize(16);
  doc.text(`Reunião da semana${loja.nome ? `: ${loja.nome}` : ""}`, x, y);
  doc.setFontSize(10);
  doc.text(`De ${data(reuniao.semana)} a ${data(reuniao.ate)}`, x, y + 6);
  y += 18;
  const bloco = (titulo: string, linhas: string[]) => {
    if (y > 260) {
      doc.addPage();
      y = 18;
    }
    doc.setFontSize(12);
    doc.text(titulo, margem, y);
    y += 6;
    doc.setFontSize(10);
    for (const linha of linhas.length ? linhas : ["Nada nesta semana."]) {
      const partes = doc.splitTextToSize(linha, largura) as string[];
      doc.text(partes, margem, y);
      y += partes.length * 5;
    }
    y += 4;
  };
  bloco("O que a equipe fez", reuniao.feito.map((f) => `${f.nome}: ${f.feitos} trabalhos, ${f.aprovadas} aprovados, ${minutos(f.minutosPoupados)} poupados`));
  bloco("O que você decidiu", [`${reuniao.decisoes.aprovadas} aprovadas, ${reuniao.decisoes.ajustadas} com ajuste, ${reuniao.decisoes.recusadas} recusadas, ${reuniao.decisoes.juntadas} juntadas pelo Kubo`, ...reuniao.decisoes.motivos.map((m) => `Motivo de recusa: ${m}`)]);
  if (incluirLucro && reuniao.lucro && reuniao.lucro.semanaCentavos !== null) {
    bloco("O que mudou no lucro", [`Lucro da semana: ${formatBRL(reuniao.lucro.semanaCentavos)}${reuniao.lucro.anteriorCentavos !== null ? `, na semana anterior: ${formatBRL(reuniao.lucro.anteriorCentavos)}` : ""}`]);
  }
  bloco("O que falhou", reuniao.falhas.itens.map((f) => `${f.nome}: ${f.titulo}`));
  bloco("Três decisões para a próxima semana", reuniao.proximas.map((p, i) => `${i + 1}. ${p.texto}`));
  doc.save(`reuniao-${reuniao.semana}.pdf`);
}

async function carregarImagem(url: string): Promise<HTMLImageElement | null> {
  try {
    const resposta = await fetch(url);
    if (!resposta.ok) return null;
    const endereco = URL.createObjectURL(await resposta.blob());
    return await new Promise((resolver) => {
      const imagem = new Image();
      imagem.onload = () => resolver(imagem);
      imagem.onerror = () => resolver(null);
      imagem.src = endereco;
    });
  } catch {
    return null;
  }
}

function CartaoDaSemana({ reuniao, loja, linkIndicacao }: { reuniao: DadosDaReuniao; loja: Resposta["loja"]; linkIndicacao: string | null }) {
  const tela = useRef<HTMLCanvasElement | null>(null);
  const texto = textoDoCartao(reuniao, loja.nome, linkIndicacao);
  const linhasDoCartao = texto.linhas.join("\n");

  useEffect(() => {
    let vivo = true;
    const desenhar = async () => {
      const canvas = tela.current;
      const contexto = canvas?.getContext("2d");
      if (!canvas || !contexto) return;
      const lado = 1080;
      canvas.width = lado;
      canvas.height = lado;
      contexto.fillStyle = "#FFFFFF";
      contexto.fillRect(0, 0, lado, lado);
      contexto.fillStyle = "#5B3DF5";
      contexto.fillRect(0, 0, lado, 300);
      const logo = loja.logoUrl ? await carregarImagem(loja.logoUrl) : null;
      if (!vivo) return;
      let x = 80;
      if (logo) {
        contexto.fillStyle = "#FFFFFF";
        contexto.fillRect(80, 80, 140, 140);
        contexto.drawImage(logo, 92, 92, 116, 116);
        x = 260;
      }
      contexto.fillStyle = "#FFFFFF";
      contexto.font = "700 56px system-ui, sans-serif";
      contexto.fillText(texto.titulo.slice(0, 26), x, 160);
      contexto.font = "500 34px system-ui, sans-serif";
      contexto.fillText(texto.periodo, x, 214);
      contexto.fillStyle = "#16132B";
      contexto.font = "600 44px system-ui, sans-serif";
      let y = 400;
      for (const linha of linhasDoCartao.split("\n").filter(Boolean)) {
        contexto.fillText(linha, 80, y);
        y += 72;
      }
      if (texto.destaque) {
        contexto.fillStyle = "#14936A";
        contexto.font = "700 48px system-ui, sans-serif";
        contexto.fillText(texto.destaque, 80, Math.min(y + 40, 900));
      }
      contexto.fillStyle = "#5F5A7A";
      contexto.font = "500 30px system-ui, sans-serif";
      contexto.fillText(texto.rodape.slice(0, 60), 80, 1010);
    };
    desenhar();
    return () => {
      vivo = false;
    };
  }, [texto.titulo, texto.periodo, texto.destaque, texto.rodape, linhasDoCartao, loja.logoUrl]);

  const baixar = () => {
    try {
      const link = document.createElement("a");
      link.download = `semana-${reuniao.semana}.png`;
      link.href = tela.current?.toDataURL("image/png") ?? "";
      link.click();
    } catch {
      toast.error("Não consegui gerar a imagem.");
    }
  };

  return (
    <section aria-labelledby="reuniao-cartao" className="rounded-card border border-border/80 bg-card p-5 shadow-card">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="reuniao-cartao" className="font-display text-base font-semibold text-foreground">
          Cartão da semana para compartilhar
        </h2>
        <button type="button" onClick={baixar} className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-foreground hover:bg-muted">
          <Download className="h-4 w-4" /> Baixar imagem
        </button>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Leva a logo, os agentes e o que fizeram, sem faturamento, custo ou dado de comprador{linkIndicacao ? ", com o seu link de indicação" : ""}.</p>
      <canvas ref={tela} aria-label={`${texto.titulo}. ${texto.linhas.join(". ")}`} role="img" className="mt-3 aspect-square w-full max-w-[360px] rounded-xl border border-border" />
    </section>
  );
}

export function Reuniao() {
  const [semana, setSemana] = useState<string | null>(null);
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [montando, setMontando] = useState(false);
  const [incluirLucro, setIncluirLucro] = useState(false);

  const carregar = useCallback(async () => {
    const resposta = await fetch(`/api/equipe-ia/reuniao${semana ? `?semana=${semana}` : ""}`, { cache: "no-store" });
    const corpo = await resposta.json().catch(() => ({}));
    if (!resposta.ok) return setErro(corpo.error ?? "Não consegui abrir a reunião.");
    setDados(corpo);
    setErro(null);
  }, [semana]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const montar = async () => {
    setMontando(true);
    const resposta = await fetch("/api/equipe-ia/reuniao", { method: "POST" });
    const corpo = await resposta.json().catch(() => ({}));
    setMontando(false);
    if (!resposta.ok) return toast.error(corpo.error ?? "Não consegui montar agora.");
    setSemana(null);
    carregar();
  };

  if (erro && !dados) return <ErrorState title="Não abriu a reunião" description={erro} onRetry={carregar} />;
  if (!dados) return <Skeleton className="h-96 w-full rounded-card" />;
  const r = dados.atual;

  return (
    <div className="space-y-5">
      <MenuEquipe />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.02em] text-foreground">Reunião da semana</h1>
          <p className="mt-1 max-w-[62ch] text-sm text-muted-foreground">Toda sexta às 17h o Kubo junta a semana numa página. Cada número leva à tela de onde ele vem.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {dados.semanas.length > 1 && (
            <label className="text-sm">
              <span className="sr-only">Semana</span>
              <select value={r?.semana ?? ""} onChange={(e) => setSemana(e.target.value)} className="h-11 rounded-xl border border-input bg-background px-3 text-sm">
                {dados.semanas.map((s) => (
                  <option key={s} value={s}>
                    Semana de {data(s)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button type="button" onClick={montar} disabled={montando} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border px-4 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50">
            {montando && <Loader2 className="h-4 w-4 animate-spin" />} Montar agora
          </button>
          {r && (
            <button type="button" onClick={() => baixarPdf(r, dados.loja, incluirLucro).catch(() => toast.error("Não consegui gerar o PDF."))} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">
              <Download className="h-4 w-4" /> Baixar PDF
            </button>
          )}
        </div>
      </div>

      {!r ? (
        <p className="rounded-card border border-dashed border-border p-6 text-sm text-muted-foreground">A primeira reunião sai na sexta às 17h. Para ver como fica, toque em Montar agora.</p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            De {data(r.semana)} a {data(r.ate)}.{dados.podeVerCusto && (
              <label className="ml-3 inline-flex items-center gap-2">
                <input type="checkbox" checked={incluirLucro} onChange={(e) => setIncluirLucro(e.target.checked)} /> Incluir o lucro no PDF
              </label>
            )}
          </p>
          <div className="grid gap-4 lg:grid-cols-2">
            <Secao titulo="O que a equipe fez" id="reuniao-feito" link="/equipe-ia" rotuloLink="Abrir a Sala">
              {r.feito.length === 0 ? (
                <p className="text-muted-foreground">A equipe não trabalhou nesta semana.</p>
              ) : (
                <ul className="divide-y divide-divider">
                  {r.feito.map((f) => (
                    <li key={f.agente} className="flex flex-wrap justify-between gap-2 py-2">
                      <Link href={f.link} className="font-medium hover:underline">
                        {f.nome}
                      </Link>
                      <span className="text-muted-foreground">
                        {f.feitos} {f.feitos === 1 ? "trabalho" : "trabalhos"}, {f.aprovadas} {f.aprovadas === 1 ? "aprovado" : "aprovados"}, {minutos(f.minutosPoupados)} poupados
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Secao>
            <Secao titulo="O que você decidiu" id="reuniao-decidiu" link={r.decisoes.link} rotuloLink="Abrir as Aprovações">
              <p>
                {r.decisoes.aprovadas} aprovadas, {r.decisoes.ajustadas} com ajuste, {r.decisoes.recusadas} recusadas
                {r.decisoes.juntadas ? `, ${r.decisoes.juntadas} juntadas pelo Kubo` : ""}.
              </p>
              {r.decisoes.motivos.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                  {r.decisoes.motivos.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              )}
            </Secao>
            {r.lucro && (
              <Secao titulo="O que mudou no lucro" id="reuniao-lucro" link={r.lucro.link} rotuloLink="Abrir o Financeiro">
                {r.lucro.semanaCentavos === null ? (
                  <p className="text-muted-foreground">Sem dado de venda para fechar a conta desta semana.</p>
                ) : (
                  <p>
                    Lucro da semana: <strong>{formatBRL(r.lucro.semanaCentavos)}</strong>
                    {r.lucro.anteriorCentavos !== null && <span className="text-muted-foreground"> (na semana anterior, {formatBRL(r.lucro.anteriorCentavos)})</span>}.
                  </p>
                )}
              </Secao>
            )}
            <Secao titulo="O que falhou" id="reuniao-falhou" link={r.falhas.link} rotuloLink="Abrir a Sala">
              {r.falhas.itens.length === 0 ? (
                <p className="text-muted-foreground">Nada falhou nesta semana.</p>
              ) : (
                <ul className="divide-y divide-divider">
                  {r.falhas.itens.map((f, i) => (
                    <li key={`${f.titulo}-${i}`} className="py-2">
                      <span className="font-medium">{f.nome}:</span> {f.titulo}
                    </li>
                  ))}
                </ul>
              )}
            </Secao>
          </div>
          <section aria-labelledby="reuniao-proximas" className="rounded-card border-2 border-primary/40 bg-card p-5 shadow-card">
            <h2 id="reuniao-proximas" className="font-display text-base font-semibold text-foreground">
              Três decisões para a próxima semana
            </h2>
            <ol className="mt-3 space-y-2 text-sm">
              {r.proximas.map((p, i) => (
                <li key={p.texto} className="flex gap-3">
                  <span className="font-display font-bold text-primary">{i + 1}</span>
                  <Link href={p.link} className="text-foreground hover:underline">
                    {p.texto}
                  </Link>
                </li>
              ))}
            </ol>
          </section>
          <CartaoDaSemana reuniao={r} loja={dados.loja} linkIndicacao={dados.linkIndicacao} />
        </>
      )}
    </div>
  );
}
