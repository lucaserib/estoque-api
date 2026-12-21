"use client";

import { useEffect, useMemo, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { ErrorState } from "@/components/ui/error-state";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { PainelAdmin, TabelaAdmin } from "@/components/admin/ui";
import { cn } from "@/lib/utils";
import type { OfertaEquipeIa, PlanoEquipe } from "@/modules/equipeIa/oferta";
import { agentesDoPlanoId } from "@/modules/equipeIa/agentesDoPlano";
import { simularPacote, simularPlano, type CenarioDeMargem } from "@/modules/equipeIa/simulador";
import { dataHora, porcento, reais, useAdminJson } from "./comum";

interface DadosPlanos {
  versao: number;
  oferta: OfertaEquipeIa;
  pacotes: Array<{ id: string; nome: string; creditos: number; precoCentavos: number }>;
  precoSkuboCentavos: number;
  custoMedido: { centavosPorCredito: number | null; creditos: number; custoCentavos: number };
  custoPorTipo: { custoPorTrabalhoCentavos: Partial<Record<keyof OfertaEquipeIa["gastoPorTrabalho"], number>>; trabalhos: Partial<Record<keyof OfertaEquipeIa["gastoPorTrabalho"], number>> };
  versoes: Array<{ versao: number; vigenteDesde: string; criadaPor: string; observacao: string | null }>;
}

const GASTOS_VISIVEIS: Array<[keyof OfertaEquipeIa["gastoPorTrabalho"], string]> = [
  ["resposta", "Resposta de pergunta ou pós-venda"],
  ["explicacao", "Explicação curta de uma proposta"],
  ["ordem", "Conversa ou pedido ao Kubo"],
  ["resumo", "Resumo diário e contas por código"],
];

function numero(valor: string, padrao = 0): number {
  const lido = Number(valor.replace(",", "."));
  return Number.isFinite(lido) ? lido : padrao;
}

function Cenario({ cenario }: { cenario: CenarioDeMargem }) {
  return (
    <span className={cn("tabular-nums", cenario.sobraCentavos < 0 && "font-semibold text-destructive-text")}>
      {reais(cenario.sobraCentavos)}
      <span className="block text-xs font-normal text-muted-foreground">{cenario.sobraPercentual === null ? "-" : porcento(cenario.sobraPercentual / 100)}</span>
    </span>
  );
}

function CampoNumero({ id, rotulo, valor, aoMudar, passo = "1", sufixo, ajuda }: { id: string; rotulo: string; valor: number; aoMudar: (v: number) => void; passo?: string; sufixo?: string; ajuda?: string }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {rotulo}
      </Label>
      <div className="flex items-center gap-2">
        <Input id={id} type="number" inputMode="decimal" step={passo} min={0} value={Number.isFinite(valor) ? valor : 0} onChange={(e) => aoMudar(numero(e.target.value))} className="h-9 tabular-nums" />
        {sufixo && <span className="whitespace-nowrap text-xs text-muted-foreground">{sufixo}</span>}
      </div>
      {ajuda && <p className="text-xs text-muted-foreground">{ajuda}</p>}
    </div>
  );
}

export function PlanosAdmin() {
  const { dados, erro, recarregar } = useAdminJson<DadosPlanos>("/api/admin/equipe-ia/planos");
  const [oferta, setOferta] = useState<OfertaEquipeIa | null>(null);
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [problemas, setProblemas] = useState<string[]>([]);

  useEffect(() => {
    if (dados) setOferta(structuredClone(dados.oferta));
  }, [dados]);

  const simulacoes = useMemo(() => (oferta ? oferta.planos.map((plano) => ({ plano, sim: simularPlano(plano, oferta, { agentes: agentesDoPlanoId(oferta, plano.id) }) })) : []), [oferta]);

  if (erro) return <ErrorState title={erro} onRetry={recarregar} />;
  if (!dados || !oferta) return <Skeleton className="h-96 rounded-card" />;

  const mudarPlano = (id: string, mudanca: Partial<PlanoEquipe>) => setOferta({ ...oferta, planos: oferta.planos.map((p) => (p.id === id ? { ...p, ...mudanca } : p)) });
  const mudarCustos = (mudanca: Partial<OfertaEquipeIa["custos"]>) => setOferta({ ...oferta, custos: { ...oferta.custos, ...mudanca } });
  const pagos = simulacoes.filter(({ plano }) => plano.ativo && !plano.incluido);
  const bloqueados = pagos.filter(({ plano, sim }) => sim.piorCaso.sobraCentavos < 0 && !(plano.aceitaPrejuizo && plano.motivoPrejuizo?.trim()));
  const alterado = JSON.stringify(oferta) !== JSON.stringify(dados.oferta);
  const medido = dados.custoMedido.centavosPorCredito;

  const salvar = async () => {
    if (motivo.trim().length < 3) {
      toast.error("Escreva o motivo da mudança.");
      return;
    }
    setSalvando(true);
    setProblemas([]);
    try {
      const resposta = await fetch("/api/admin/equipe-ia/planos", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ oferta, motivo }) });
      const corpo = await resposta.json().catch(() => null);
      if (!resposta.ok) {
        setProblemas(Array.isArray(corpo?.problemas) ? corpo.problemas.map((p: { mensagem: string }) => p.mensagem) : [corpo?.error ?? "Não foi possível salvar."]);
        return;
      }
      toast.success(`Versão ${corpo.versao} salva. Vale para novas assinaturas; quem já assina mantém o preço contratado.`);
      setMotivo("");
      await recarregar();
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-5">
      <PainelAdmin titulo="Planos e teto de custo" acao={<span className="text-xs text-muted-foreground">Versão {dados.versao} da configuração comercial</span>}>
        <TabelaAdmin
          colunas={[
            { titulo: "Plano" },
            { titulo: "Preço" },
            { titulo: "Créditos" },
            { titulo: "Contas ML" },
            { titulo: "Custo máximo", alinhar: "direita" },
            { titulo: "Sobra típica", alinhar: "direita" },
            { titulo: "Com 100% de uso", alinhar: "direita" },
            { titulo: "Pior caso", alinhar: "direita" },
            { titulo: "Ativo" },
          ]}
          linhas={simulacoes.map(({ plano, sim }) => [
            <div key="n" className="min-w-[120px]">
              <p className="font-semibold text-foreground">{plano.nome}</p>
              {plano.incluido && <p className="text-xs text-muted-foreground">Incluído no Skubo</p>}
            </div>,
            plano.incluido ? (
              <span key="p" className="text-muted-foreground">
                R$ 0,00
              </span>
            ) : (
              <Input
                key="p"
                aria-label={`Preço do ${plano.nome} em reais`}
                type="number"
                step="0.01"
                min={0}
                value={plano.precoCentavos / 100}
                onChange={(e) => mudarPlano(plano.id, { precoCentavos: Math.round(numero(e.target.value) * 100) })}
                className="h-9 w-28 tabular-nums"
              />
            ),
            <Input
              key="c"
              aria-label={`Créditos por mês do ${plano.nome}`}
              type="number"
              step="10"
              min={0}
              value={plano.creditosMes}
              onChange={(e) => mudarPlano(plano.id, { creditosMes: Math.round(numero(e.target.value)) })}
              className="h-9 w-24 tabular-nums"
            />,
            <Input
              key="m"
              aria-label={`Contas do Mercado Livre do ${plano.nome}`}
              type="number"
              min={1}
              max={50}
              value={plano.contasMl}
              onChange={(e) => mudarPlano(plano.id, { contasMl: Math.max(1, Math.round(numero(e.target.value, 1))) })}
              className="h-9 w-16 tabular-nums"
            />,
            reais(sim.tetoIaCentavos),
            plano.incluido ? <span key="t" className="text-xs text-muted-foreground">sai da mensalidade</span> : <Cenario key="t" cenario={sim.tipico} />,
            plano.incluido ? <span key="u" className="text-xs text-muted-foreground">-</span> : <Cenario key="u" cenario={sim.usoTotal} />,
            plano.incluido ? (
              <span key="w" className="text-xs text-muted-foreground">
                até {reais(sim.tetoIaCentavos)} de {reais(dados.precoSkuboCentavos)}
              </span>
            ) : (
              <Cenario key="w" cenario={sim.piorCaso} />
            ),
            <Switch key="a" checked={plano.ativo} onCheckedChange={(ativo) => mudarPlano(plano.id, { ativo })} aria-label={`${plano.nome} à venda`} />,
          ])}
        />

        {pagos.some(({ sim, plano }) => sim.piorCaso.sobraCentavos < 0 || plano.aceitaPrejuizo) && (
          <div className="mt-4 space-y-3">
            {pagos
              .filter(({ sim, plano }) => sim.piorCaso.sobraCentavos < 0 || plano.aceitaPrejuizo)
              .map(({ plano, sim }) => (
                <div key={plano.id} className="rounded-lg border border-destructive/30 bg-destructive/[0.06] p-3 text-sm">
                  <p className="font-medium text-destructive-text">
                    {plano.nome}: no pior caso, prejuízo de {reais(Math.max(0, -sim.piorCaso.sobraCentavos))} por loja.
                  </p>
                  <label className="mt-2 flex items-center gap-2">
                    <Checkbox checked={plano.aceitaPrejuizo} onCheckedChange={(marcado) => mudarPlano(plano.id, { aceitaPrejuizo: marcado === true })} />
                    Aceito prejuízo neste plano
                  </label>
                  {plano.aceitaPrejuizo && (
                    <Input
                      aria-label={`Motivo do prejuízo aceito no ${plano.nome}`}
                      className="mt-2 h-9"
                      placeholder="Motivo (por exemplo: lançamento para 10 lojas até março)"
                      maxLength={200}
                      value={plano.motivoPrejuizo ?? ""}
                      onChange={(e) => mudarPlano(plano.id, { motivoPrejuizo: e.target.value || null })}
                    />
                  )}
                </div>
              ))}
          </div>
        )}

        {pagos.length > 0 && (
          <p className={cn("mt-4 rounded-lg p-3 text-sm", bloqueados.length > 0 ? "bg-destructive/[0.08] text-destructive-text" : "bg-success/[0.1] text-success-text")}>
            No pior caso, com todos os créditos no custo máximo, sobram{" "}
            {pagos.map(({ plano, sim }, i) => (
              <span key={plano.id}>
                {i > 0 && (i === pagos.length - 1 ? " e " : ", ")}
                {sim.piorCaso.sobraPercentual === null
                  ? "-"
                  : sim.piorCaso.sobraPercentual < 0
                    ? `prejuízo de ${porcento(-sim.piorCaso.sobraPercentual / 100)}`
                    : porcento(sim.piorCaso.sobraPercentual / 100)}{" "}
                no {plano.nome}
              </span>
            ))}
            .
          </p>
        )}
      </PainelAdmin>

      <div className="grid gap-5 xl:grid-cols-2">
        <PainelAdmin titulo="Custos que entram na conta">
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoNumero id="fator" rotulo="Teto de custo por crédito" valor={oferta.fatorTetoCentavosPorCredito} passo="0.1" sufixo="centavos" aoMudar={(v) => setOferta({ ...oferta, fatorTetoCentavosPorCredito: v })} ajuda="Teto do plano = créditos × este valor." />
            <CampoNumero id="taxa" rotulo="Taxa do Mercado Pago" valor={oferta.custos.taxaPagamentoPercentual} passo="0.01" sufixo="% do preço" aoMudar={(v) => mudarCustos({ taxaPagamentoPercentual: v })} />
            <CampoNumero id="imposto" rotulo="Imposto sobre a receita" valor={oferta.custos.impostoPercentual} passo="0.1" sufixo="% do preço" aoMudar={(v) => mudarCustos({ impostoPercentual: v })} />
            <CampoNumero id="infra" rotulo="Infraestrutura por loja" valor={oferta.custos.infraCentavosPorLoja / 100} passo="0.1" sufixo="R$ por mês" aoMudar={(v) => mudarCustos({ infraCentavosPorLoja: Math.round(v * 100) })} />
            <CampoNumero id="uso" rotulo="Uso típico dos créditos" valor={oferta.custos.usoTipicoPercentual} passo="5" sufixo="%" aoMudar={(v) => mudarCustos({ usoTipicoPercentual: Math.min(100, v) })} />
            <div className="space-y-1">
              <CampoNumero id="tipico" rotulo="Custo típico por crédito" valor={oferta.custos.custoTipicoPorCreditoCentavos} passo="0.1" sufixo="centavos" aoMudar={(v) => mudarCustos({ custoTipicoPorCreditoCentavos: v })} />
              <p className="text-xs text-muted-foreground">
                Medido nos últimos 30 dias: {medido === null ? "sem créditos usados ainda" : `${medido.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} centavos (${dados.custoMedido.creditos.toLocaleString("pt-BR")} créditos)`}.
                {medido !== null && (
                  <Button type="button" variant="link" size="sm" className="ml-1 h-auto p-0 text-xs" onClick={() => mudarCustos({ custoTipicoPorCreditoCentavos: Math.round(medido * 1000) / 1000 })}>
                    Usar o medido
                  </Button>
                )}
              </p>
            </div>
          </div>
          <div className="mt-4 border-t border-divider pt-3 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">Custo por trabalho, medido nos últimos 30 dias</p>
            {Object.keys(dados.custoPorTipo.custoPorTrabalhoCentavos).length === 0 ? (
              <p className="mt-1">Sem trabalho com IA medido ainda. O pior caso de cada plano usa o teto.</p>
            ) : (
              <>
                <ul className="mt-1 grid gap-x-4 sm:grid-cols-2">
                  {Object.entries(dados.custoPorTipo.custoPorTrabalhoCentavos).map(([tipo, centavos]) => (
                    <li key={tipo}>
                      {tipo}: {Number(centavos).toLocaleString("pt-BR", { maximumFractionDigits: 3 })} centavos por trabalho ({(dados.custoPorTipo.trabalhos[tipo as keyof OfertaEquipeIa["gastoPorTrabalho"]] ?? 0).toLocaleString("pt-BR")} trabalhos)
                    </li>
                  ))}
                </ul>
                <Button type="button" variant="link" size="sm" className="mt-1 h-auto p-0 text-xs" onClick={() => mudarCustos({ custoPorTrabalhoCentavos: dados.custoPorTipo.custoPorTrabalhoCentavos })}>
                  Usar o medido no pior caso de cada plano
                </Button>
              </>
            )}
            {oferta.custos.custoPorTrabalhoCentavos && (
              <p className="mt-1">O pior caso de cada plano usa o trabalho mais caro dos agentes dele, sem passar do teto.</p>
            )}
          </div>
        </PainelAdmin>

        <PainelAdmin titulo="Gasto por trabalho, teste, implantação e chave própria">
          <div className="grid gap-4 sm:grid-cols-2">
            {GASTOS_VISIVEIS.map(([chave, rotulo]) => (
              <CampoNumero
                key={chave}
                id={`gasto-${chave}`}
                rotulo={rotulo}
                valor={oferta.gastoPorTrabalho[chave]}
                sufixo="créditos"
                aoMudar={(v) => setOferta({ ...oferta, gastoPorTrabalho: { ...oferta.gastoPorTrabalho, [chave]: Math.max(0, Math.round(v)) } })}
              />
            ))}
            <CampoNumero id="teste-dias" rotulo="Teste grátis" valor={oferta.teste.dias} sufixo="dias" aoMudar={(v) => setOferta({ ...oferta, teste: { ...oferta.teste, dias: Math.round(v) } })} />
            <CampoNumero id="teste-creditos" rotulo="Créditos do teste" valor={oferta.teste.creditos} passo="10" sufixo="créditos" aoMudar={(v) => setOferta({ ...oferta, teste: { ...oferta.teste, creditos: Math.round(v) } })} />
            <CampoNumero
              id="implantacao"
              rotulo="Implantação assistida"
              valor={oferta.implantacao.precoCentavos / 100}
              passo="1"
              sufixo="R$, uma vez"
              aoMudar={(v) => setOferta({ ...oferta, implantacao: { ...oferta.implantacao, precoCentavos: Math.round(v * 100) } })}
            />
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <Switch checked={oferta.implantacao.ativo} onCheckedChange={(ativo) => setOferta({ ...oferta, implantacao: { ...oferta.implantacao, ativo } })} aria-label="Implantação à venda" />
              Implantação à venda
            </label>
            <CampoNumero
              id="chave-propria-preco"
              rotulo="Plano de chave própria"
              valor={oferta.chavePropria.precoCentavos / 100}
              passo="1"
              sufixo="R$ por mês"
              ajuda="Todos os agentes, sem créditos: o custo de IA sai da chave da loja."
              aoMudar={(v) => setOferta({ ...oferta, chavePropria: { ...oferta.chavePropria, precoCentavos: Math.max(0, Math.round(v * 100)) } })}
            />
            <CampoNumero
              id="chave-propria-contas"
              rotulo="Contas do ML no plano de chave própria"
              valor={oferta.chavePropria.contasMl}
              sufixo="contas"
              aoMudar={(v) => setOferta({ ...oferta, chavePropria: { ...oferta.chavePropria, contasMl: Math.min(50, Math.max(1, Math.round(v))) } })}
            />
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <Switch checked={oferta.chavePropria.ativo} onCheckedChange={(ativo) => setOferta({ ...oferta, chavePropria: { ...oferta.chavePropria, ativo } })} aria-label="Chave própria à venda" />
              Chave própria à venda
            </label>
          </div>
        </PainelAdmin>
      </div>

      <PainelAdmin titulo="Pacotes avulsos (editados em Preços e ofertas)">
        <TabelaAdmin
          colunas={[{ titulo: "Pacote" }, { titulo: "Preço", alinhar: "direita" }, { titulo: "Custo máximo", alinhar: "direita" }, { titulo: "Sobra típica", alinhar: "direita" }, { titulo: "Pior caso", alinhar: "direita" }]}
          linhas={dados.pacotes.map((pacote) => {
            const sim = simularPacote(pacote, oferta);
            return [pacote.nome, reais(pacote.precoCentavos), reais(sim.tetoIaCentavos), <Cenario key="t" cenario={sim.tipico} />, <Cenario key="w" cenario={sim.piorCaso} />];
          })}
          vazio="Nenhum pacote à venda."
        />
      </PainelAdmin>

      <section aria-label="Salvar" className="space-y-3 rounded-card border border-border/80 bg-card p-5 shadow-card">
        {problemas.length > 0 && (
          <ul className="space-y-1 rounded-lg bg-destructive/[0.08] p-3 text-sm text-destructive-text">
            {problemas.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        {bloqueados.length > 0 && <p className="text-sm text-destructive-text">Para salvar, ajuste {bloqueados.map((b) => b.plano.nome).join(" e ")} ou marque “aceito prejuízo” com o motivo.</p>}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1">
            <Label htmlFor="motivo-planos">Motivo da mudança</Label>
            <Input id="motivo-planos" placeholder="Fica na auditoria" value={motivo} maxLength={1000} onChange={(e) => setMotivo(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" disabled={!alterado || salvando} onClick={() => setOferta(structuredClone(dados.oferta))}>
              Desfazer
            </Button>
            <Button disabled={!alterado || salvando || bloqueados.length > 0} onClick={salvar}>
              {salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Salvar nova versão
            </Button>
          </div>
        </div>
        {dados.versoes.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">Versões anteriores</summary>
            <ul className="mt-2 space-y-1">
              {dados.versoes.map((v) => (
                <li key={v.versao} className="text-xs text-muted-foreground">
                  v{v.versao} · {dataHora(v.vigenteDesde)} · {v.criadaPor}
                  {v.observacao ? ` · ${v.observacao}` : ""}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </div>
  );
}
