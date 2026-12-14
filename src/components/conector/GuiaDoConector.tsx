"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateBR, formatRelativeTime } from "@/lib/format";

interface Conexao {
  id: string;
  clienteNome: string;
  escopos: string[];
  pessoa: string;
  minha: boolean;
  createdAt: string;
  ultimoUsoEm: string | null;
  chamadas30Dias: number;
}

type Dados = { ligado: false } | { ligado: true; endereco: string; equipe: boolean; administra: boolean; conexoes: Conexao[] };

const PERGUNTAS = [
  "Quanto a loja faturou este mês e qual foi a margem? Compare com o mês passado.",
  "Quais produtos acabam nos próximos 15 dias e quanto devo pedir de cada um?",
  "Quais anúncios do Mercado Livre estão vendendo abaixo do custo?",
  "Onde está o dinheiro parado no estoque? Liste os 10 maiores.",
  "Monte um resumo da semana da loja para eu mandar para a equipe.",
];

const PERGUNTA_COM_EQUIPE = "Olhe os anúncios com margem baixa e deixe em Aprovações uma sugestão para cada um que vale mudar.";

const NOME_DO_ESCOPO: Record<string, string> = { "loja:ler": "lê os dados", "equipe:propor": "deixa sugestões" };

function BotaoCopiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch {
      toast.error("Não consegui copiar. Selecione o texto e copie à mão.");
    }
  };
  return (
    <button type="button" onClick={copiar} aria-label={rotulo} className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {copiado ? <Check aria-hidden className="h-4 w-4 text-primary" /> : <Copy aria-hidden className="h-4 w-4" />}
      {copiado ? "Copiado" : "Copiar"}
    </button>
  );
}

export function GuiaDoConector() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [saindo, setSaindo] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const resposta = await fetch("/api/conector/conexoes", { cache: "no-store" });
    const corpo = await resposta.json().catch(() => ({}));
    if (!resposta.ok) return setErro(corpo.error ?? "Não consegui abrir o conector.");
    setDados(corpo);
    setErro(null);
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const desconectar = async (conexao: Conexao) => {
    if (!window.confirm(`Desconectar ${conexao.clienteNome}${conexao.minha ? "" : ` de ${conexao.pessoa}`}? A leitura da loja para na hora.`)) return;
    setSaindo(conexao.id);
    const resposta = await fetch(`/api/conector/conexoes/${conexao.id}`, { method: "DELETE" });
    setSaindo(null);
    if (!resposta.ok) return toast.error("Não consegui desconectar.");
    toast.success("Desconectado.");
    carregar();
  };

  if (erro && !dados) return <ErrorState title="Não abriu o conector" description={erro} onRetry={carregar} />;
  if (!dados) return <Skeleton className="h-96 w-full rounded-card" />;

  return (
    <div className="space-y-8">
      <div className="max-w-[64ch]">
        <h1 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.02em] text-foreground">Skubo na Claude</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
          Converse com os números da loja na sua Claude. Ela consulta vendas, margem, estoque, reposição e anúncios direto do Skubo, com o seu papel: quem não vê custo aqui também não vê lá.
        </p>
      </div>

      {!dados.ligado ? (
        <p className="max-w-[64ch] rounded-card border border-dashed border-border p-5 text-sm text-muted-foreground">O conector da Claude ainda não está liberado nesta instalação do Skubo.</p>
      ) : (
        <>
          <section aria-labelledby="titulo-conectar" className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <div>
              <h2 id="titulo-conectar" className="font-display text-lg font-semibold text-foreground">
                Como conectar
              </h2>
              <ol className="mt-4 space-y-5">
                <li className="flex gap-3">
                  <span aria-hidden className="font-display text-base font-bold text-primary">1</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-foreground">Copie o endereço do Skubo</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <code className="min-w-0 break-all rounded-lg bg-muted px-3 py-2 font-mono text-sm text-foreground">{dados.endereco}</code>
                      <BotaoCopiar texto={dados.endereco} rotulo="Copiar o endereço do conector" />
                    </div>
                  </div>
                </li>
                <li className="flex gap-3">
                  <span aria-hidden className="font-display text-base font-bold text-primary">2</span>
                  <div>
                    <p className="font-medium text-foreground">Adicione na Claude</p>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Na Claude, abra Configurações, depois Conectores. Escolha Adicionar e então Adicionar conector personalizado. Dê o nome Skubo e cole o endereço.</p>
                  </div>
                </li>
                <li className="flex gap-3">
                  <span aria-hidden className="font-display text-base font-bold text-primary">3</span>
                  <div>
                    <p className="font-medium text-foreground">Permita no Skubo</p>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Ao clicar em Conectar, a Claude abre o Skubo. Entre com a sua conta e escolha Permitir. Dá para desconectar aqui a qualquer hora.</p>
                  </div>
                </li>
                <li className="flex gap-3">
                  <span aria-hidden className="font-display text-base font-bold text-primary">4</span>
                  <div>
                    <p className="font-medium text-foreground">Pergunte</p>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Ligue o Skubo na conversa e pergunte como perguntaria para alguém da loja.</p>
                  </div>
                </li>
              </ol>
              <p className="mt-5 text-[13px] leading-relaxed text-muted-foreground">
                Vale em todos os planos da Claude. No plano grátis, a Claude aceita um conector personalizado. Em Team e Enterprise, quem adiciona o conector é o dono da organização na Claude, e cada pessoa conecta a própria conta depois.
              </p>
            </div>

            <div className="rounded-card bg-primary/[0.06] p-5">
              <h2 className="font-display text-lg font-semibold text-foreground">O que fica combinado</h2>
              <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-foreground">
                <li>A Claude só lê. Nada muda no Mercado Livre, no Bling ou no cadastro.</li>
                <li>{dados.equipe ? "A única escrita é deixar uma sugestão em Aprovações, que uma pessoa da loja decide." : "Com a Equipe IA, ela também poderá deixar sugestões em Aprovações para uma pessoa decidir."}</li>
                <li>Quem responde é a sua Claude. O Skubo não cobra IA por essas conversas.</li>
                <li>Até 60 consultas por minuto e 1.000 por dia em cada conexão.</li>
              </ul>
            </div>
          </section>

          <section aria-labelledby="titulo-perguntas">
            <h2 id="titulo-perguntas" className="font-display text-lg font-semibold text-foreground">
              Perguntas para começar
            </h2>
            <ul className="mt-3 divide-y divide-divider border-y border-divider">
              {[...PERGUNTAS, ...(dados.equipe ? [PERGUNTA_COM_EQUIPE] : [])].map((pergunta) => (
                <li key={pergunta} className="flex items-center justify-between gap-3 py-3">
                  <p className="text-[15px] text-foreground">{pergunta}</p>
                  <BotaoCopiar texto={pergunta} rotulo={`Copiar a pergunta: ${pergunta}`} />
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="titulo-conexoes">
            <h2 id="titulo-conexoes" className="font-display text-lg font-semibold text-foreground">
              {dados.administra ? "Conexões da loja" : "Suas conexões"}
            </h2>
            {dados.conexoes.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">Nenhuma conexão ainda. Siga os passos acima e ela aparece aqui.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {dados.conexoes.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-border/80 bg-card px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-foreground">
                        {c.clienteNome}
                        {dados.administra && <span className="font-normal text-muted-foreground">, de {c.minha ? "você" : c.pessoa}</span>}
                      </p>
                      <p className="text-[13px] text-muted-foreground">
                        {c.escopos.map((e) => NOME_DO_ESCOPO[e] ?? e).join(" e ")}. Conectada em {formatDateBR(c.createdAt)}.{" "}
                        {c.ultimoUsoEm ? `Último uso ${formatRelativeTime(c.ultimoUsoEm)}` : "Ainda não usada"}, {c.chamadas30Dias.toLocaleString("pt-BR")} {c.chamadas30Dias === 1 ? "consulta" : "consultas"} em 30 dias.
                      </p>
                    </div>
                    <button type="button" onClick={() => desconectar(c)} disabled={saindo !== null} className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50">
                      {saindo === c.id && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} Desconectar
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
