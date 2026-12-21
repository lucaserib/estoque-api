"use client";

import { useState } from "react";
import { ErrorState } from "@/components/ui/error-state";
import Link from "next/link";
import { ArrowLeft, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { DialogoAcaoAdmin, PainelAdmin, TabelaAdmin, chamarAdmin } from "@/components/admin/ui";
import type { detalharContaDaEquipe, revelarTextosDoTrabalho } from "@/modules/admin/equipeIa/contas";
import { NOME_DO_NIVEL, Numero, dataHora, reais, useAdminJson } from "./comum";

type Detalhe = Awaited<ReturnType<typeof detalharContaDaEquipe>>;
type Textos = Awaited<ReturnType<typeof revelarTextosDoTrabalho>>;
type Acao = "pausar" | "retomar" | "teto" | "creditos" | "revelar" | "tentar";

const TOM_STATUS: Record<string, "success" | "warning" | "critical" | "neutral" | "info"> = {
  CONCLUIDO: "success",
  CONFERIDA: "success",
  SIMULADA: "info",
  ESPERANDO_PESSOA: "warning",
  NA_FILA: "neutral",
  EM_ANDAMENTO: "info",
  FALHOU: "critical",
  CANCELADO: "neutral",
  SUBSTITUIDA: "neutral",
  DEVOLVIDA: "warning",
  SEM_CONFERENCIA: "warning",
  ENVIANDO: "info",
};

export function ContaEquipe({ contaId }: { contaId: string }) {
  const { dados, erro, recarregar } = useAdminJson<Detalhe>(`/api/admin/equipe-ia/contas/${contaId}`);
  const [acao, setAcao] = useState<Acao | null>(null);
  const [tetoReais, setTetoReais] = useState("");
  const [quantidade, setQuantidade] = useState("100");
  const [validade, setValidade] = useState("30");
  const [alvo, setAlvo] = useState<string | null>(null);
  const [textos, setTextos] = useState<{ trabalhoId: string; textos: Textos } | null>(null);

  if (erro) return <ErrorState title={erro} onRetry={recarregar} />;
  if (!dados) return <Skeleton className="h-96 rounded-card" />;

  const pausadaPeloAdmin = Boolean(dados.config?.pausadaPeloAdminEm);
  const fechar = () => {
    setAcao(null);
    setAlvo(null);
  };

  const confirmar = async (motivo: string) => {
    const url = `/api/admin/equipe-ia/contas/${contaId}`;
    if (acao === "pausar" || acao === "retomar") await chamarAdmin(url, "POST", { acao, motivo });
    if (acao === "teto") await chamarAdmin(url, "POST", { acao, motivo, tetoCentavos: tetoReais.trim() === "" ? null : Math.round(Number(tetoReais.replace(",", ".")) * 100) });
    if (acao === "creditos") await chamarAdmin(url, "POST", { acao, motivo, quantidade: Number(quantidade), validadeDias: Number(validade) });
    if (acao === "revelar" && alvo) {
      const resultado = await chamarAdmin<Textos>(`${url}/revelar`, "POST", { trabalhoId: alvo, motivo });
      setTextos({ trabalhoId: alvo, textos: resultado });
      return "Texto aberto. O acesso ficou na auditoria.";
    }
    if (acao === "tentar" && alvo) {
      const resultado = await chamarAdmin<{ mensagem: string }>(`/api/admin/equipe-ia/execucoes/${alvo}`, "POST", { motivo });
      await recarregar();
      return resultado.mensagem;
    }
    await recarregar();
    return "Feito.";
  };

  const tituloDoDialogo: Record<Acao, string> = {
    pausar: "Pausar a equipe desta loja",
    retomar: "Retomar a equipe desta loja",
    teto: "Mudar o teto de custo",
    creditos: "Dar créditos",
    revelar: "Ver o texto do comprador",
    tentar: "Tentar de novo no Mercado Livre",
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/admin/equipe-ia/contas" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Contas
          </Link>
          <h2 className="mt-1 font-display text-xl font-semibold text-foreground">{dados.conta.loja}</h2>
          <p className="text-sm text-muted-foreground">
            {dados.conta.email} ·{" "}
            <Link href={`/admin/contas/${contaId}`} className="hover:underline">
              ficha da conta
            </Link>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant={pausadaPeloAdmin ? "default" : "outline"} onClick={() => setAcao(pausadaPeloAdmin ? "retomar" : "pausar")}>
            {pausadaPeloAdmin ? "Retomar a equipe" : "Pausar a equipe"}
          </Button>
          <Button variant="outline" onClick={() => setAcao("creditos")}>
            Dar créditos
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setTetoReais(dados.config?.tetoManualCentavos === null || dados.config?.tetoManualCentavos === undefined ? "" : String(dados.config.tetoManualCentavos / 100));
              setAcao("teto");
            }}
          >
            Mudar o teto
          </Button>
        </div>
      </div>

      {pausadaPeloAdmin && (
        <p className="rounded-lg bg-destructive/[0.08] p-3 text-sm text-destructive-text">
          Pausada pelo admin em {dataHora(dados.config?.pausadaPeloAdminEm)}: {dados.config?.pausadaPeloAdminMotivo}
        </p>
      )}

      <section aria-label="Resumo da conta" className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        <Numero rotulo="Plano" valor={dados.plano.nome} detalhe={dados.plano.testeAte ? `teste até ${dataHora(dados.plano.testeAte)}` : `${dados.plano.creditosDoCiclo.toLocaleString("pt-BR")} créditos no ciclo`} />
        <Numero rotulo="Créditos" valor={dados.saldo.toLocaleString("pt-BR")} detalhe={`${dados.lotes.length} lote(s) válidos`} />
        <Numero
          rotulo="Custo de IA no ciclo"
          valor={reais(dados.consumo.gastoCentavos)}
          detalhe={`${dados.consumo.percentual}% de ${reais(dados.consumo.tetoCentavos)}${dados.config?.tetoManualCentavos !== null && dados.config?.tetoManualCentavos !== undefined ? " (teto manual)" : ""}`}
          tom={dados.consumo.percentual >= 100 ? "ruim" : dados.consumo.percentual >= 80 ? "alerta" : "neutro"}
        />
        <Numero rotulo="Novo ciclo em" valor={new Date(dados.plano.cicloFim).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })} />
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <PainelAdmin titulo="Agentes">
          <TabelaAdmin
            colunas={[{ titulo: "Agente" }, { titulo: "Situação" }, { titulo: "Nível" }, { titulo: "Máximo" }, { titulo: "Aprovados", alinhar: "direita" }, { titulo: "Sem mudança", alinhar: "direita" }]}
            linhas={dados.agentes.map((a) => [
              a.nome,
              a.ligado ? <StatusPill key="s" tone="success">Ligado</StatusPill> : <StatusPill key="s">Desligado</StatusPill>,
              NOME_DO_NIVEL[a.nivel] ?? a.nivel,
              NOME_DO_NIVEL[a.nivelMaximo] ?? a.nivelMaximo,
              String(a.aprovadosTotal),
              String(a.aprovadosSemMudanca),
            ])}
          />
        </PainelAdmin>
        <PainelAdmin titulo="Custo de IA no ciclo por tipo">
          <TabelaAdmin
            colunas={[{ titulo: "Tipo" }, { titulo: "Chamadas", alinhar: "direita" }, { titulo: "Custo", alinhar: "direita" }]}
            linhas={dados.custoPorRecurso.map((c) => [c.rotulo, String(c.chamadas), reais(c.custoCentavos)])}
            vazio="Nenhuma chamada de IA neste ciclo."
          />
        </PainelAdmin>
      </div>

      <PainelAdmin titulo="Trilha de trabalhos">
        <TabelaAdmin
          colunas={[{ titulo: "Quando" }, { titulo: "Agente" }, { titulo: "Trabalho" }, { titulo: "Situação" }, { titulo: "Créditos", alinhar: "direita" }, { titulo: "Erro" }]}
          linhas={dados.trabalhos.map((t) => [
            dataHora(t.criadoEm),
            t.agente,
            <div key="t" className="max-w-[360px]">
              <p className={t.oculto ? "italic text-muted-foreground" : "text-foreground"}>{t.titulo}</p>
              {t.oculto && (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="mt-1 h-auto gap-1 p-0 text-xs"
                  onClick={() => {
                    setAlvo(t.id);
                    setAcao("revelar");
                  }}
                >
                  <Eye className="h-3.5 w-3.5" /> Ver texto (fica na auditoria)
                </Button>
              )}
              {textos?.trabalhoId === t.id && (
                <div className="mt-2 space-y-1 rounded-lg bg-muted p-2 text-xs">
                  <p>
                    <strong>Comprador:</strong> {textos.textos.textoDoComprador}
                  </p>
                  {textos.textos.propostas.map((p) => (
                    <p key={p.id}>
                      <strong>Resposta ({p.status.toLowerCase()}):</strong> {p.textoAjustado ?? p.texto ?? "-"}
                      {p.motivoRecusa ? ` · recusa: ${p.motivoRecusa}` : ""}
                    </p>
                  ))}
                </div>
              )}
            </div>,
            <div key="s" className="flex flex-col items-start gap-1">
              <StatusPill tone={TOM_STATUS[t.status] ?? "neutral"}>{t.status.toLowerCase().replace(/_/g, " ")}</StatusPill>
              <Link href={`/admin/equipe-ia/rastro/${t.id}`} className="text-xs font-medium text-primary hover:underline">
                Rastro
              </Link>
            </div>,
            String(t.creditosGastos),
            <span key="e" className="text-xs text-muted-foreground">
              {t.erro ?? ""}
            </span>,
          ])}
          vazio="Nenhum trabalho ainda."
        />
      </PainelAdmin>

      <PainelAdmin titulo="Execuções no Mercado Livre">
        <TabelaAdmin
          colunas={[{ titulo: "Quando" }, { titulo: "Tipo" }, { titulo: "Situação" }, { titulo: "HTTP", alinhar: "direita" }, { titulo: "Texto", alinhar: "direita" }, { titulo: "Erro" }, { titulo: "" }]}
          linhas={dados.execucoes.map((e) => [
            dataHora(e.criadoEm),
            e.tipo === "PERGUNTA" ? "Resposta" : e.tipo === "MENSAGEM" ? "Pós-venda" : e.tipo,
            <StatusPill key="s" tone={TOM_STATUS[e.status] ?? "neutral"}>
              {e.status.toLowerCase().replace(/_/g, " ")}
            </StatusPill>,
            e.httpStatus ? String(e.httpStatus) : "-",
            `${e.tamanhoTexto} car.`,
            <span key="e" className="text-xs text-muted-foreground">
              {e.erro ?? ""}
            </span>,
            e.podeTentarDeNovo ? (
              <Button
                key="b"
                size="sm"
                variant="outline"
                onClick={() => {
                  setAlvo(e.id);
                  setAcao("tentar");
                }}
              >
                Tentar de novo
              </Button>
            ) : (
              ""
            ),
          ])}
          vazio="Nada foi enviado ao Mercado Livre por esta loja."
        />
      </PainelAdmin>

      <DialogoAcaoAdmin
        aberto={acao !== null}
        aoFechar={fechar}
        titulo={acao ? tituloDoDialogo[acao] : ""}
        descricao={
          acao === "pausar"
            ? "Nenhum agente trabalha nesta loja até você retomar. A loja vê que a equipe está pausada e as perguntas vão para ela."
            : acao === "revelar"
              ? "O texto do comprador é dado pessoal. O motivo e o acesso ficam na auditoria."
              : acao === "tentar"
                ? "O Skubo relê o Mercado Livre antes. Se a resposta já estiver lá, só acerta o registro; se o ML recusou o conteúdo, devolve para a loja."
                : acao === "teto"
                  ? "Vazio volta ao teto do plano. O novo teto vale para as próximas chamadas."
                  : undefined
        }
        perigoso={acao === "pausar"}
        aoConfirmar={confirmar}
      >
        {acao === "teto" && (
          <div className="space-y-1.5">
            <Label htmlFor="teto-reais">Teto manual em reais por ciclo</Label>
            <Input id="teto-reais" type="number" step="0.01" min={0} placeholder="Teto do plano" value={tetoReais} onChange={(e) => setTetoReais(e.target.value)} />
          </div>
        )}
        {acao === "creditos" && (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="qtd-creditos">Créditos</Label>
              <Input id="qtd-creditos" type="number" min={1} value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="validade-creditos">Validade (dias)</Label>
              <Input id="validade-creditos" type="number" min={1} max={730} value={validade} onChange={(e) => setValidade(e.target.value)} />
            </div>
          </div>
        )}
      </DialogoAcaoAdmin>
    </div>
  );
}
