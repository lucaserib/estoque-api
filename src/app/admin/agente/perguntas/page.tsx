"use client";

import { useEffect, useState } from "react";
import { ErrorState } from "@/components/ui/error-state";
import { SelectNativo } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { DialogoAcaoAdmin, PainelAdmin } from "@/components/admin/ui";
import { renderizarPrevia, type TipoAdmin, useConfiguracaoAgente } from "@/components/admin/agente/useConfiguracaoAgente";
import { contemTextoDeIa } from "@/lib/textoHumano";

function Previa({ tipo, texto, contaId }: { tipo: TipoAdmin; texto: string; contaId: string | null }) {
  const [variaveis, setVariaveis] = useState<Record<string, string | number>>({});
  const [origem, setOrigem] = useState<string>("EXEMPLO");
  useEffect(() => {
    fetch(`/api/admin/agente/previa?tipo=${tipo.chave}${contaId ? `&contaId=${contaId}` : ""}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((dados: { variaveis: Record<string, string | number>; origem: string } | null) => {
        if (!dados) return;
        setVariaveis(dados.variaveis);
        setOrigem(dados.origem);
      });
  }, [tipo.chave, contaId]);
  const problemas = contemTextoDeIa(texto);
  return (
    <div className="rounded-lg border border-dashed border-border bg-muted/40 p-3 text-sm" data-testid={`previa-${tipo.chave}`}>
      <p className="mb-1 text-xs font-medium text-muted-foreground">Prévia {origem === "CONTA" ? "com dados da conta escolhida" : "com dados de exemplo"}</p>
      <p className="text-foreground">{renderizarPrevia(texto, variaveis)}</p>
      {problemas.length > 0 && <p className="mt-1 text-xs text-warning-text">Evite: {problemas.join(", ")}</p>}
    </div>
  );
}

export default function PerguntasAgentePage() {
  const { dados, rascunho, setRascunho, salvar, erro } = useConfiguracaoAgente();
  const [salvando, setSalvando] = useState(false);
  const [contaBusca, setContaBusca] = useState("");
  const [contas, setContas] = useState<Array<{ id: string; email: string | null }>>([]);
  const [contaId, setContaId] = useState<string | null>(null);

  useEffect(() => {
    if (contaBusca.trim().length < 2) return;
    const espera = setTimeout(() => {
      fetch(`/api/admin/agente/contas?busca=${encodeURIComponent(contaBusca)}`)
        .then((r) => (r.ok ? r.json() : { contas: [] }))
        .then((d) => setContas(d.contas));
    }, 300);
    return () => clearTimeout(espera);
  }, [contaBusca]);

  if (erro) return <ErrorState title={erro} />;
  if (!dados || !rascunho) return <Skeleton className="h-96 rounded-card" />;

  const alterar = (chave: string, parcial: Partial<(typeof rascunho.perguntas)[string]>) =>
    setRascunho({ ...rascunho, perguntas: { ...rascunho.perguntas, [chave]: { ...rascunho.perguntas[chave], ...parcial } } });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-card p-4 shadow-card">
        <div className="text-sm text-fg2">
          Versão {dados.atual.versao} · salva por {dados.atual.criadaPor}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Input placeholder="Prévia com dados de uma conta (e-mail)" value={contaBusca} onChange={(e) => setContaBusca(e.target.value)} className="h-9 w-72" />
            {contas.length > 0 && (
              <SelectNativo value={contaId ?? ""} onChange={(e) => setContaId(e.target.value || null)}>
                <option value="">Dados de exemplo</option>
                {contas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.email}
                  </option>
                ))}
              </SelectNativo>
            )}
          </div>
        </div>
        <Button onClick={() => setSalvando(true)}>Salvar nova versão</Button>
      </div>

      <PainelAdmin titulo="Frases de ligação entre perguntas">
        <p className="mb-2 text-xs text-muted-foreground">Uma por linha. Depois de cada resposta o Kubo abre a próxima pergunta com uma destas, sem repetir na mesma conversa.</p>
        <Textarea
          value={(rascunho.frasesDeLigacao ?? []).join("\n")}
          onChange={(e) => setRascunho({ ...rascunho, frasesDeLigacao: e.target.value.split("\n").map((l) => l.trimStart()).slice(0, 12) })}
          rows={4}
          aria-label="Frases de ligação"
        />
      </PainelAdmin>

      {dados.tipos.map((tipo) => {
        const atual = rascunho.perguntas[tipo.chave];
        if (!atual) return null;
        const metricas = dados.metricas[tipo.chave];
        return (
          <PainelAdmin
            key={tipo.chave}
            titulo={`${tipo.titulo} (${tipo.chave})`}
            acao={
              <label className="flex items-center gap-2 text-sm">
                Ligada
                <Switch checked={atual.ativo} onCheckedChange={(ativo) => alterar(tipo.chave, { ativo })} aria-label={`Ligar ${tipo.titulo}`} />
              </label>
            }
          >
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="space-y-3">
                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span>Papéis: {tipo.papeis.join(", ")}</span>
                  {metricas && (
                    <span>
                      30 dias: {metricas.feitas} feitas · {metricas.respondidas} respondidas · {metricas.puladas} puladas · {metricas.corrigidas} corrigidas
                    </span>
                  )}
                </div>
                <label className="block text-sm">
                  Peso (0 a 10)
                  <Input type="number" min={0} max={10} step={0.5} value={atual.peso} onChange={(e) => alterar(tipo.chave, { peso: Number(e.target.value) })} className="mt-1 h-9 w-28" />
                </label>
                <label className="block text-sm">
                  Texto da pergunta
                  <Textarea value={atual.texto} onChange={(e) => alterar(tipo.chave, { texto: e.target.value })} rows={3} className="mt-1" aria-label={`Texto de ${tipo.titulo}`} />
                </label>
                <label className="block text-sm">
                  Outras formas de perguntar (uma por linha, até 3; o Kubo não repete na mesma conversa)
                  <Textarea
                    value={(atual.variacoes ?? []).join("\n")}
                    onChange={(e) =>
                      alterar(tipo.chave, {
                        variacoes: e.target.value
                          .split("\n")
                          .map((linha) => linha.trimStart())
                          .slice(0, 3),
                      })
                    }
                    rows={3}
                    className="mt-1"
                    aria-label={`Variações de ${tipo.titulo}`}
                  />
                </label>
                {tipo.variaveis.length > 0 && <p className="text-xs text-muted-foreground">Variáveis: {tipo.variaveis.map((v) => `{${v}}`).join(" ")}</p>}
              </div>
              <div className="space-y-3">
                <Previa tipo={tipo} texto={atual.texto} contaId={contaId} />
                <div className="space-y-2">
                  {Object.keys(tipo.botoesPadrao).map((botao) => (
                    <label key={botao} className="flex items-center gap-2 text-sm">
                      <span className="w-28 shrink-0 text-xs text-muted-foreground">{botao}</span>
                      <Input
                        value={atual.botoes[botao] ?? tipo.botoesPadrao[botao]}
                        onChange={(e) => alterar(tipo.chave, { botoes: { ...atual.botoes, [botao]: e.target.value } })}
                        className="h-8"
                      />
                    </label>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    alterar(tipo.chave, { texto: tipo.textoPadrao, variacoes: tipo.variacoesPadrao ?? [], botoes: { ...tipo.botoesPadrao }, peso: tipo.pesoPadrao })
                  }
                >
                  Voltar ao padrão
                </Button>
              </div>
            </div>
          </PainelAdmin>
        );
      })}

      <DialogoAcaoAdmin aberto={salvando} aoFechar={() => setSalvando(false)} titulo="Salvar nova versão das perguntas" rotuloConfirmar="Salvar" aoConfirmar={salvar} />
    </div>
  );
}
