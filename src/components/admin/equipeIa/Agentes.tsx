"use client";

import { useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { Switch } from "@/components/ui/switch";
import { DialogoAcaoAdmin, PainelAdmin, TabelaAdmin, chamarAdmin } from "@/components/admin/ui";
import type { metricasDosAgentes } from "@/modules/admin/equipeIa/agentes";
import type { AgentePlataforma } from "@/modules/equipeIa/configuracao";
import { NOME_DO_NIVEL, SeletorPeriodo, porcento, reais, useAdminJson } from "./comum";
import { CACHE_DO_RECURSO, ESFORCO_DO_RECURSO } from "@/modules/equipeIa/configDasTarefas";

const NOME_DO_ESFORCO: Record<string, string> = { low: "baixo", medium: "médio", high: "alto", max: "máximo" };

type Dados = Awaited<ReturnType<typeof metricasDosAgentes>>;

interface Mudanca {
  agente: string;
  nome: string;
  atual: AgentePlataforma;
  nova: AgentePlataforma;
  descricao: string;
}

const NIVEIS = ["OBSERVA", "SUGERE", "FAZ_COM_LIMITE"] as const;
const ORDEM_NIVEL: Record<string, number> = { OBSERVA: 0, SUGERE: 1, FAZ_COM_LIMITE: 2 };
const classeSelect = "h-9 rounded-lg border border-border bg-card px-2 text-sm text-foreground disabled:opacity-60";

function minutos(valor: number | null): string {
  if (valor === null) return "-";
  if (valor < 60) return `${Math.round(valor)} min`;
  return `${(valor / 60).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h`;
}

export function Agentes() {
  const [periodo, setPeriodo] = useState("mes");
  const { dados, erro, recarregar } = useAdminJson<Dados>(`/api/admin/equipe-ia/agentes?periodo=${periodo}`);
  const [mudanca, setMudanca] = useState<Mudanca | null>(null);

  if (erro) return <p className="text-sm text-destructive-text">{erro}</p>;
  if (!dados) return <Skeleton className="h-96 rounded-card" />;

  const pedir = (agente: Dados["agentes"][number], nova: AgentePlataforma, descricao: string) =>
    setMudanca({ agente: agente.agente, nome: agente.nome, atual: agente.plataforma, nova, descricao });
  const nomeDoModelo = (nivel: "RAPIDO" | "PRINCIPAL") => (nivel === "PRINCIPAL" ? `Principal (${dados.modelos.principal})` : `Rápido (${dados.modelos.rapido})`);

  return (
    <div className="space-y-5">
      <SeletorPeriodo valor={periodo} aoMudar={setPeriodo} />

      <PainelAdmin titulo="Desempenho por agente">
        <TabelaAdmin
          colunas={[
            { titulo: "Agente" },
            { titulo: "Lojas", alinhar: "direita" },
            { titulo: "Trabalhos", alinhar: "direita" },
            { titulo: "Custo", alinhar: "direita" },
            { titulo: "Custo médio", alinhar: "direita" },
            { titulo: "Aceitos sem mudar", alinhar: "direita" },
            { titulo: "Ajustados", alinhar: "direita" },
            { titulo: "Recusados", alinhar: "direita" },
            { titulo: "Até concluir", alinhar: "direita" },
            { titulo: "No principal", alinhar: "direita" },
          ]}
          linhas={dados.agentes.map((a) => [
            <div key="n">
              <p className="font-semibold text-foreground">{a.nome}</p>
              <p className="text-xs text-muted-foreground">{a.papel}</p>
            </div>,
            String(a.lojasLigadas),
            a.trabalhos.toLocaleString("pt-BR"),
            reais(a.custoCentavos),
            reais(a.custoMedioCentavos),
            porcento(a.aceitosSemMudar),
            porcento(a.ajustados),
            porcento(a.recusados),
            minutos(a.minutosAteConcluirMediana),
            porcento(a.chamadasNoPrincipal),
          ])}
        />
        <p className="mt-3 text-xs text-muted-foreground">Trabalhos do Kubo incluem os pedidos (ordens) e os resumos. No principal = chamadas que usaram o modelo principal, inclusive quando a Nina reescreveu depois da conferência.</p>
      </PainelAdmin>

      <PainelAdmin titulo="Controles globais">
        <div className="space-y-4">
          {dados.agentes.map((a) => {
            const travado = ORDEM_NIVEL[a.nivelMaximoPorCodigo] < 2;
            const usaModelo = dados.tarefas.some((t) => t.agente === a.agente && t.modelo === "DO_AGENTE");
            return (
              <div key={a.agente} className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-divider pb-4 last:border-0 last:pb-0">
                <p className="w-28 font-semibold text-foreground">{a.nome}</p>
                <label className="flex items-center gap-2 text-sm">
                  <Switch
                    checked={a.plataforma.ligado}
                    onCheckedChange={(ligado) => pedir(a, { ...a.plataforma, ligado }, ligado ? `Ligar ${a.nome} em todas as lojas` : `Desligar ${a.nome} em todas as lojas`)}
                    aria-label={`${a.nome} ligado em todas as lojas`}
                  />
                  {a.plataforma.ligado ? "Ligado" : "Desligado"}
                </label>
                {a.agente !== "kubo" && (
                  <label className="flex items-center gap-2 text-sm">
                    <span className="text-muted-foreground">Nível máximo</span>
                    <select
                      className={classeSelect}
                      value={a.plataforma.nivelMaximo}
                      onChange={(e) => pedir(a, { ...a.plataforma, nivelMaximo: e.target.value as AgentePlataforma["nivelMaximo"] }, `Nível máximo de ${a.nome}: ${NOME_DO_NIVEL[e.target.value]}`)}
                    >
                      {NIVEIS.map((nivel) => (
                        <option key={nivel} value={nivel} disabled={ORDEM_NIVEL[nivel] > ORDEM_NIVEL[a.nivelMaximoPorCodigo]}>
                          {NOME_DO_NIVEL[nivel]}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {usaModelo && (
                  <label className="flex items-center gap-2 text-sm">
                    <span className="text-muted-foreground">Modelo da tarefa principal</span>
                    <select
                      className={classeSelect}
                      value={a.plataforma.modelo}
                      onChange={(e) => pedir(a, { ...a.plataforma, modelo: e.target.value as AgentePlataforma["modelo"] }, `Modelo de ${a.nome}: ${nomeDoModelo(e.target.value as "RAPIDO" | "PRINCIPAL")}`)}
                    >
                      <option value="RAPIDO">{nomeDoModelo("RAPIDO")}</option>
                      <option value="PRINCIPAL">{nomeDoModelo("PRINCIPAL")}</option>
                    </select>
                  </label>
                )}
                {travado && <StatusPill tone="warning">{a.motivosDaTrava.join(" ") || `Travado em ${NOME_DO_NIVEL[a.nivelMaximoPorCodigo]}`}</StatusPill>}
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">O nível máximo vale para todas as lojas; cada loja escolhe o seu até esse limite. Faz com limite só aparece para a loja depois de 20 aprovações com 90% sem mudança.</p>
      </PainelAdmin>

      <PainelAdmin titulo="Modelo e versão do prompt por tarefa">
        <TabelaAdmin
          colunas={[{ titulo: "Tarefa" }, { titulo: "Agente" }, { titulo: "Modelo" }, { titulo: "Versão do prompt" }, { titulo: "Créditos", alinhar: "direita" }, { titulo: "Como funciona" }]}
          linhas={dados.tarefas.map((t) => {
            const agente = dados.agentes.find((a) => a.agente === t.agente);
            const modelo = t.modelo === "DO_AGENTE" && agente ? nomeDoModelo(agente.plataforma.modelo) : nomeDoModelo("RAPIDO");
            return [
              t.rotulo,
              agente?.nome ?? t.agente,
              modelo,
              <code key="v" className="text-xs">
                {t.versaoPrompt}
              </code>,
              t.gasto ? String(dados.gastoPorTrabalho[t.gasto]) : "incluída",
              <span key="o" className="text-xs text-muted-foreground">
                {t.observacao} Esforço {NOME_DO_ESFORCO[ESFORCO_DO_RECURSO[t.recurso] ?? "low"]}, cache de {CACHE_DO_RECURSO[t.recurso] === "1h" ? "1 hora" : "5 minutos"} no começo do pedido.
              </span>,
            ];
          })}
        />
      </PainelAdmin>

      <div className="grid gap-5 xl:grid-cols-2">
        <PainelAdmin titulo="Resultado por versão do prompt">
          <TabelaAdmin
            colunas={[{ titulo: "Agente" }, { titulo: "Versão" }, { titulo: "Chamadas", alinhar: "direita" }, { titulo: "Custo", alinhar: "direita" }, { titulo: "Aceitos sem mudar", alinhar: "direita" }]}
            linhas={dados.agentes.flatMap((a) =>
              a.porVersao.map((v) => [
                a.nome,
                <code key="v" className="text-xs">
                  {v.versao}
                </code>,
                v.chamadas.toLocaleString("pt-BR"),
                reais(v.custoCentavos),
                porcento(v.aceitosSemMudar),
              ])
            )}
            vazio="Nenhuma chamada no período."
          />
        </PainelAdmin>
        <PainelAdmin titulo="Por que recusaram">
          <TabelaAdmin
            colunas={[{ titulo: "Agente" }, { titulo: "Motivo" }, { titulo: "Vezes", alinhar: "direita" }]}
            linhas={dados.agentes.flatMap((a) => a.motivosDeRecusa.map((m) => [a.nome, m.motivo, String(m.vezes)]))}
            vazio="Nenhuma recusa no período."
          />
        </PainelAdmin>
      </div>

      <PainelAdmin titulo="Custo medido por tipo de trabalho">
        <TabelaAdmin
          colunas={[
            { titulo: "Trabalho" },
            { titulo: "Trabalhos", alinhar: "direita" },
            { titulo: "Chamadas", alinhar: "direita" },
            { titulo: "Custo", alinhar: "direita" },
            { titulo: "Médio por trabalho", alinhar: "direita" },
            { titulo: "Créditos cobrados", alinhar: "direita" },
            { titulo: "Teto desses créditos", alinhar: "direita" },
            { titulo: "Do teto", alinhar: "direita" },
            { titulo: "Lido do cache", alinhar: "direita" },
          ]}
          linhas={dados.custoPorTipo.map((c) => [
            c.rotulo,
            c.trabalhos.toLocaleString("pt-BR"),
            c.chamadas.toLocaleString("pt-BR"),
            reais(c.custoCentavos),
            reais(c.medioPorTrabalhoCentavos),
            c.creditosCobrados.toLocaleString("pt-BR"),
            reais(c.previstoMaximoCentavos),
            c.previstoMaximoCentavos > 0 ? (
              <StatusPill key="p" tone={c.custoCentavos > c.previstoMaximoCentavos ? "critical" : "success"}>
                {porcento(c.custoCentavos / c.previstoMaximoCentavos)}
              </StatusPill>
            ) : (
              "-"
            ),
            porcento(c.acertoDoCache),
          ])}
          vazio="Nenhum custo de IA da equipe no período."
        />
        <p className="mt-3 text-xs text-muted-foreground">Teto desses créditos = créditos cobrados × fator do teto. Acima de 100%, o tipo de trabalho custa mais do que o plano prevê.</p>
      </PainelAdmin>

      <DialogoAcaoAdmin
        aberto={Boolean(mudanca)}
        aoFechar={() => setMudanca(null)}
        titulo={mudanca?.descricao ?? ""}
        descricao="Vale para todas as lojas na hora."
        aoConfirmar={async (motivo) => {
          if (!mudanca) return;
          await chamarAdmin("/api/admin/equipe-ia/plataforma", "PATCH", { agentes: { [mudanca.agente]: mudanca.nova }, motivo });
          await recarregar();
          return "Salvo.";
        }}
      />
    </div>
  );
}
