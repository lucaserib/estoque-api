"use client";

import { useEffect, useState } from "react";
import { ErrorState } from "@/components/ui/error-state";
import { CheckCircle2, CircleAlert, OctagonX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { StatusPill } from "@/components/ui/status-pill";
import { DialogoAcaoAdmin, PainelAdmin, TabelaAdmin, chamarAdmin } from "@/components/admin/ui";
import type { ItemProntidao, montarProntidao } from "@/modules/admin/equipeIa/prontidao";
import type { PrecoModelo } from "@/modules/ia/precos";
import { NOME_DO_NIVEL, dataHora, useAdminJson } from "./comum";

type Dados = Awaited<ReturnType<typeof montarProntidao>>;

const ICONE = {
  ok: <CheckCircle2 className="h-4 w-4 text-success-text" aria-label="ok" />,
  aviso: <CircleAlert className="h-4 w-4 text-warning-text" aria-label="atenção" />,
  erro: <OctagonX className="h-4 w-4 text-destructive-text" aria-label="erro" />,
};

const CAMPOS_PRECO: Array<[keyof Omit<PrecoModelo, "longo">, string]> = [
  ["entrada", "Entrada"],
  ["cacheEscrita", "Escrita de cache"],
  ["cacheLeitura", "Leitura de cache"],
  ["saida", "Saída"],
];

function EditorDePrecos({ dados, aoSalvar }: { dados: Dados["precos"]; aoSalvar: () => Promise<void> }) {
  const [modelos, setModelos] = useState(dados.atual.modelos);
  const [cotacao, setCotacao] = useState(String(dados.atual.cotacaoDolar));
  const [transcricao, setTranscricao] = useState(dados.atual.transcricaoDolarPorMinuto === null ? "" : String(dados.atual.transcricaoDolarPorMinuto));
  const [novoModelo, setNovoModelo] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    setModelos(dados.atual.modelos);
    setCotacao(String(dados.atual.cotacaoDolar));
    setTranscricao(dados.atual.transcricaoDolarPorMinuto === null ? "" : String(dados.atual.transcricaoDolarPorMinuto));
  }, [dados]);

  const numero = (texto: string) => Number(texto.replace(",", "."));
  const mudar = (modelo: string, campo: keyof PrecoModelo, valor: string, longo = false) =>
    setModelos((atual) => {
      const preco = atual[modelo];
      if (longo && preco.longo) return { ...atual, [modelo]: { ...preco, longo: { ...preco.longo, [campo]: numero(valor) } } };
      return { ...atual, [modelo]: { ...preco, [campo]: numero(valor) } };
    });

  return (
    <PainelAdmin titulo={`Preços dos modelos (tabela v${dados.atual.versao})`}>
      <p className="mb-3 text-xs text-muted-foreground">Dólares por milhão de tokens. Confira na página oficial de preços da Anthropic antes de salvar. Cada versão fica gravada; o custo de cada chamada usa a tabela do momento.</p>
      <div className="space-y-4">
        {Object.entries(modelos).map(([modelo, preco]) => (
          <div key={modelo} className="rounded-lg border border-border/80 p-3">
            <div className="flex items-center justify-between gap-2">
              <code className="text-sm font-semibold">{modelo}</code>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive-text"
                onClick={() =>
                  setModelos((atual) => {
                    const copia = { ...atual };
                    delete copia[modelo];
                    return copia;
                  })
                }
              >
                Tirar
              </Button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CAMPOS_PRECO.map(([campo, rotulo]) => (
                <div key={campo} className="space-y-1">
                  <Label htmlFor={`${modelo}-${campo}`} className="text-xs text-muted-foreground">
                    {rotulo}
                  </Label>
                  <Input id={`${modelo}-${campo}`} type="number" step="0.001" min={0} className="h-9" value={preco[campo]} onChange={(e) => mudar(modelo, campo, e.target.value)} />
                </div>
              ))}
            </div>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="mt-2 h-auto p-0 text-xs"
              onClick={() =>
                setModelos((atual) => {
                  const atualPreco = atual[modelo];
                  if (atualPreco.longo) {
                    const { longo: _longo, ...semLongo } = atualPreco;
                    void _longo;
                    return { ...atual, [modelo]: semLongo };
                  }
                  return { ...atual, [modelo]: { ...atualPreco, longo: { acimaDeTokens: 100_000, entrada: atualPreco.entrada, saida: atualPreco.saida, cacheLeitura: atualPreco.cacheLeitura, cacheEscrita: atualPreco.cacheEscrita } } };
                })
              }
            >
              {preco.longo ? "Tirar a faixa de prompt longo" : "Incluir faixa de prompt longo"}
            </Button>
            {preco.longo && (
              <div className="mt-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Label htmlFor={`${modelo}-acima`} className="text-xs text-muted-foreground">
                    Prompt acima de (tokens, contando o cache)
                  </Label>
                  <Input
                    id={`${modelo}-acima`}
                    type="number"
                    step="1000"
                    min={1}
                    className="h-8 w-32"
                    value={preco.longo.acimaDeTokens}
                    onChange={(e) => setModelos((atual) => ({ ...atual, [modelo]: { ...atual[modelo], longo: { ...atual[modelo].longo!, acimaDeTokens: Math.round(Number(e.target.value)) } } }))}
                  />
                </div>
                <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {CAMPOS_PRECO.map(([campo, rotulo]) => (
                    <div key={campo} className="space-y-1">
                      <Label htmlFor={`${modelo}-longo-${campo}`} className="text-xs text-muted-foreground">
                        {rotulo}
                      </Label>
                      <Input id={`${modelo}-longo-${campo}`} type="number" step="0.001" min={0} className="h-9" value={preco.longo![campo]} onChange={(e) => mudar(modelo, campo, e.target.value, true)} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
        <div className="flex gap-2">
          <Input aria-label="Novo modelo" placeholder="id do modelo, ex.: claude-haiku-5-5" className="h-9" value={novoModelo} onChange={(e) => setNovoModelo(e.target.value)} />
          <Button
            variant="outline"
            disabled={!novoModelo.trim() || Boolean(modelos[novoModelo.trim()])}
            onClick={() => {
              setModelos({ ...modelos, [novoModelo.trim()]: { entrada: 0, saida: 0, cacheLeitura: 0, cacheEscrita: 0 } });
              setNovoModelo("");
            }}
          >
            Incluir
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="cotacao">Cotação do dólar (R$)</Label>
            <Input id="cotacao" type="number" step="0.01" min={0} value={cotacao} onChange={(e) => setCotacao(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="transcricao">Transcrição (US$ por minuto)</Label>
            <Input id="transcricao" type="number" step="0.0001" min={0} placeholder="sem preço" value={transcricao} onChange={(e) => setTranscricao(e.target.value)} />
          </div>
        </div>
        <div className="flex justify-end">
          <Button onClick={() => setSalvando(true)}>Salvar nova tabela</Button>
        </div>
        {dados.versoes.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">Versões anteriores</summary>
            <ul className="mt-2 space-y-1">
              {dados.versoes.map((v) => (
                <li key={v.versao} className="text-xs text-muted-foreground">
                  v{v.versao} · {dataHora(v.vigenteDesde)} · {v.criadaPor ?? "ambiente"}
                  {v.observacao ? ` · ${v.observacao}` : ""}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <DialogoAcaoAdmin
        aberto={salvando}
        aoFechar={() => setSalvando(false)}
        titulo="Salvar a tabela de preços"
        descricao="Vale para as próximas chamadas de IA de toda a plataforma."
        aoConfirmar={async (motivo) => {
          await chamarAdmin("/api/admin/equipe-ia/precos", "PUT", {
            tabela: { modelos, cotacaoDolar: Number(cotacao.replace(",", ".")), transcricaoDolarPorMinuto: transcricao.trim() === "" ? null : Number(transcricao.replace(",", ".")) },
            motivo,
          });
          await aoSalvar();
          return "Tabela salva.";
        }}
      />
    </PainelAdmin>
  );
}

function Liberacao({ dados, aoSalvar }: { dados: Dados["plataforma"]; aoSalvar: () => Promise<void> }) {
  const [liberarTodas, setLiberarTodas] = useState(dados.liberarTodas);
  const [lista, setLista] = useState(dados.contasLiberadas.join("\n"));
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    setLiberarTodas(dados.liberarTodas);
    setLista(dados.contasLiberadas.join("\n"));
  }, [dados]);
  const contas = lista
    .split(/[\n,;]/)
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean);
  const alterado = liberarTodas !== dados.liberarTodas || contas.join(",") !== dados.contasLiberadas.join(",");
  return (
    <PainelAdmin titulo="Quem pode usar">
      <label className="flex items-center gap-2 text-sm">
        <Switch checked={liberarTodas} onCheckedChange={setLiberarTodas} aria-label="Liberar para todas as lojas" />
        Liberar para todas as lojas
      </label>
      <div className="mt-3 space-y-1">
        <Label htmlFor="contas-liberadas">E-mails ou ids de conta liberados (um por linha)</Label>
        <Textarea id="contas-liberadas" rows={5} value={lista} onChange={(e) => setLista(e.target.value)} disabled={liberarTodas} />
        {dados.contasDoAmbiente.length > 0 && <p className="text-xs text-muted-foreground">Também liberadas por EQUIPE_IA_CONTAS_LIBERADAS: {dados.contasDoAmbiente.join(", ")}.</p>}
      </div>
      <div className="mt-3 flex justify-end">
        <Button disabled={!alterado} onClick={() => setSalvando(true)}>
          Salvar
        </Button>
      </div>
      <DialogoAcaoAdmin
        aberto={salvando}
        aoFechar={() => setSalvando(false)}
        titulo="Mudar quem pode usar a Equipe IA"
        descricao={liberarTodas ? "Todas as lojas com assinatura ativa passam a ver a Equipe IA." : `${contas.length} conta(s) na lista.`}
        aoConfirmar={async (motivo) => {
          await chamarAdmin("/api/admin/equipe-ia/plataforma", "PATCH", { liberarTodas, contasLiberadas: contas, motivo });
          await aoSalvar();
          return "Liberação salva.";
        }}
      />
    </PainelAdmin>
  );
}

const CAMPOS_DE_VAZAO = [
  { chave: "anthropicPorMinuto", rotulo: "Chamadas ao modelo por minuto, por modelo", ajuda: "Só o trabalho da fila. Conversa com a pessoa e teste do admin não entram." },
  { chave: "mlAppPorSegundo", rotulo: "Leituras no Mercado Livre por segundo, no app inteiro", ajuda: "Somando todas as lojas." },
  { chave: "mlVendedorPorSegundo", rotulo: "Leituras no Mercado Livre por segundo, por vendedor", ajuda: "Para uma loja grande não travar as outras." },
] as const;

function LimitesDeVazao({ dados, aoSalvar }: { dados: Dados["vazao"]; aoSalvar: () => Promise<void> | void }) {
  const [valores, setValores] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    setValores(Object.fromEntries(CAMPOS_DE_VAZAO.map((c) => [c.chave, String(dados[c.chave])])));
  }, [dados]);
  const lidos = Object.fromEntries(CAMPOS_DE_VAZAO.map((c) => [c.chave, Number(valores[c.chave])]));
  const validos = CAMPOS_DE_VAZAO.every((c) => Number.isInteger(lidos[c.chave]) && lidos[c.chave] >= 1);
  const alterado = CAMPOS_DE_VAZAO.some((c) => lidos[c.chave] !== dados[c.chave]);
  return (
    <PainelAdmin titulo="Limites de vazão">
      <div className="space-y-3">
        {CAMPOS_DE_VAZAO.map((campo) => (
          <div key={campo.chave} className="space-y-1">
            <Label htmlFor={`vazao-${campo.chave}`}>{campo.rotulo}</Label>
            <Input
              id={`vazao-${campo.chave}`}
              type="number"
              min={1}
              inputMode="numeric"
              value={valores[campo.chave] ?? ""}
              onChange={(e) => setValores((atual) => ({ ...atual, [campo.chave]: e.target.value }))}
            />
            <p className="text-xs text-muted-foreground">{campo.ajuda}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Acima do limite, o trabalho volta para a fila e tenta de novo na janela seguinte, sem gastar tentativa. O 429 do Mercado Livre segue o tempo que ele pedir.</p>
      <div className="mt-3 flex justify-end">
        <Button disabled={!alterado || !validos} onClick={() => setSalvando(true)}>
          Salvar
        </Button>
      </div>
      <DialogoAcaoAdmin
        aberto={salvando}
        aoFechar={() => setSalvando(false)}
        titulo="Mudar os limites de vazão"
        descricao="Vale para todas as lojas a partir dos próximos 30 segundos."
        aoConfirmar={async (motivo) => {
          await chamarAdmin("/api/admin/equipe-ia/plataforma", "PATCH", { vazao: lidos, motivo });
          await aoSalvar();
          return "Limites salvos.";
        }}
      />
    </PainelAdmin>
  );
}

export function Prontidao() {
  const { dados, erro, recarregar } = useAdminJson<Dados>("/api/admin/equipe-ia/prontidao");
  if (erro) return <ErrorState title={erro} onRetry={recarregar} />;
  if (!dados) return <Skeleton className="h-96 rounded-card" />;
  const grupos = [...new Set(dados.itens.map((i) => i.grupo))];
  const contagem = (situacao: ItemProntidao["situacao"]) => dados.itens.filter((i) => i.situacao === situacao).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <StatusPill tone="success">{contagem("ok")} ok</StatusPill>
        <StatusPill tone="warning">{contagem("aviso")} para olhar</StatusPill>
        <StatusPill tone="critical">{contagem("erro")} com erro</StatusPill>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        {grupos.map((grupo) => (
          <PainelAdmin key={grupo} titulo={grupo}>
            <ul className="space-y-3">
              {dados.itens
                .filter((i) => i.grupo === grupo)
                .map((item) => (
                  <li key={item.id} className="flex gap-3">
                    <span className="mt-0.5">{ICONE[item.situacao]}</span>
                    <div className="min-w-0 text-sm">
                      <p className="font-medium text-foreground">{item.titulo}</p>
                      <p className="text-muted-foreground">{item.detalhe}</p>
                      {item.comando && <code className="mt-1 block overflow-x-auto whitespace-nowrap rounded-lg bg-muted px-2 py-1 text-xs">{item.comando}</code>}
                    </div>
                  </li>
                ))}
            </ul>
          </PainelAdmin>
        ))}
      </div>
      <PainelAdmin titulo="Agentes e travas por código">
        <TabelaAdmin
          colunas={[{ titulo: "Agente" }, { titulo: "Disponível" }, { titulo: "Nível máximo" }, { titulo: "Por quê" }]}
          linhas={dados.agentes.map((a) => [
            a.nome,
            a.disponivel ? <StatusPill key="d" tone="success">Nesta entrega</StatusPill> : <StatusPill key="d">Próximas entregas</StatusPill>,
            NOME_DO_NIVEL[a.nivelMaximo] ?? a.nivelMaximo,
            <span key="m" className="text-xs text-muted-foreground">
              {a.motivos.join(" ") || "-"}
            </span>,
          ])}
        />
      </PainelAdmin>
      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <EditorDePrecos dados={dados.precos} aoSalvar={recarregar} />
        <div className="space-y-5">
          <Liberacao dados={dados.plataforma} aoSalvar={recarregar} />
          <LimitesDeVazao dados={dados.vazao} aoSalvar={recarregar} />
        </div>
      </div>
    </div>
  );
}
