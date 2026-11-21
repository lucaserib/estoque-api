"use client";

import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PainelAdmin, TabelaAdmin } from "@/components/admin/ui";
import { formatBRL } from "@/lib/format";
import type { visaoGeralAgente } from "@/modules/admin/agente";

type Visao = Awaited<ReturnType<typeof visaoGeralAgente>>;

function Numero({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string }) {
  return (
    <div className="rounded-card border border-border/80 bg-card p-4 shadow-card">
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{valor}</p>
      {detalhe && <p className="mt-0.5 text-xs text-muted-foreground">{detalhe}</p>}
    </div>
  );
}

const porcento = (valor: number | null) => (valor === null ? "sem dados" : `${valor.toLocaleString("pt-BR")}%`);
const reais = (centavos: number | null) => (centavos === null ? "sem dados" : formatBRL(centavos));

export default function VisaoGeralAgentePage() {
  const [dados, setDados] = useState<Visao | null>(null);
  const [dias, setDias] = useState(30);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    setDados(null);
    fetch(`/api/admin/agente/visao-geral?dias=${dias}`)
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? "Falhou");
        return r.json();
      })
      .then(setDados)
      .catch((e: Error) => setErro(e.message));
  }, [dias]);

  if (erro) return <p className="text-sm text-destructive">{erro}</p>;
  if (!dados) return <Skeleton className="h-96 rounded-card" />;

  const ultimosDias = dados.respostasPorDia.slice(-14).reverse();

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Período:</span>
        {[7, 30, 90].map((d) => (
          <button key={d} type="button" onClick={() => setDias(d)} className={d === dias ? "rounded-lg bg-primary/10 px-2 py-1 font-semibold text-primary" : "rounded-lg px-2 py-1 text-fg2 hover:bg-muted"}>
            {d} dias
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero rotulo="Contas atendidas" valor={String(dados.contasAtendidas)} />
        <Numero rotulo="Configuração média" valor={dados.percentualMedio === null ? "sem dados" : `${dados.percentualMedio}%`} />
        <Numero rotulo="Tempo até 100% (mediana)" valor={dados.tempoMedianoAte100Dias === null ? "sem dados" : `${dados.tempoMedianoAte100Dias.toFixed(1).replace(".", ",")} dias`} />
        <Numero rotulo="Respostas" valor={String(dados.respostas)} detalhe={dados.alteracoes === 1 ? "1 alteração proposta" : `${dados.alteracoes} alterações propostas`} />
        <Numero rotulo="Resolvidas sem IA" valor={porcento(dados.resolvidasSemModeloPercentual)} detalhe="botão, formulário ou regra local" />
        <Numero rotulo="Corrigidas pelo cliente" valor={porcento(dados.corrigidasPercentual)} detalhe="qualidade da interpretação" />
        <Numero rotulo="Custo do Kubo no mês" valor={reais(dados.custoMesCentavos)} detalhe={`${dados.lojasConcluidasNoMes} lojas chegaram a 100%`} />
        <Numero rotulo="Custo por loja configurada" valor={reais(dados.custoPorLojaConcluidaCentavos)} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <PainelAdmin titulo="Conversão do teste para pago (contas de 7 a 90 dias)">
          <TabelaAdmin
            colunas={[{ titulo: "Grupo" }, { titulo: "Contas", alinhar: "direita" }, { titulo: "Pagaram", alinhar: "direita" }, { titulo: "Conversão", alinhar: "direita" }]}
            linhas={[
              ["Usaram o Kubo", dados.conversao.comAgente.contas, dados.conversao.comAgente.pagas, porcento(dados.conversao.comAgente.taxa)],
              ["Não usaram", dados.conversao.semAgente.contas, dados.conversao.semAgente.pagas, porcento(dados.conversao.semAgente.taxa)],
            ]}
          />
        </PainelAdmin>
        <PainelAdmin titulo="Taxa de correção por versão do prompt">
          <TabelaAdmin
            colunas={[{ titulo: "Versão" }, { titulo: "Lidas pela IA", alinhar: "direita" }, { titulo: "Corrigidas", alinhar: "direita" }, { titulo: "Taxa", alinhar: "direita" }]}
            linhas={dados.correcaoPorVersao.map((v) => [<code key={v.versao} className="text-xs">{v.versao}</code>, v.total, v.corrigidas, porcento(v.taxa)])}
            vazio="Nenhuma resposta lida pela IA no período."
          />
        </PainelAdmin>
        <PainelAdmin titulo="Respostas por dia e canal (últimos 14 dias)">
          <TabelaAdmin
            colunas={[{ titulo: "Dia" }, { titulo: "Botão", alinhar: "direita" }, { titulo: "Texto", alinhar: "direita" }, { titulo: "Áudio", alinhar: "direita" }, { titulo: "Formulário", alinhar: "direita" }]}
            linhas={ultimosDias.map((d) => [d.dia.split("-").reverse().join("/"), d.BOTAO, d.TEXTO, d.AUDIO, d.FORMULARIO])}
          />
        </PainelAdmin>
        <PainelAdmin titulo="Perguntas mais puladas">
          <TabelaAdmin
            colunas={[{ titulo: "Pergunta" }, { titulo: "Pulos", alinhar: "direita" }]}
            linhas={dados.maisPuladas.map((p) => [p.titulo, p.quantidade])}
            vazio="Ninguém pulou pergunta no período."
          />
          <div className="mt-4 space-y-1 text-xs text-muted-foreground">
            {dados.custoPorRecurso.map((r) => (
              <p key={r.recurso}>
                {r.recurso}: {r.chamadas} chamadas, {formatBRL(r.custoCentavos)}
              </p>
            ))}
          </div>
        </PainelAdmin>
      </div>
    </div>
  );
}
