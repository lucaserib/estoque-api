"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatBRL } from "@/lib/format";
import { podeEditar } from "@/lib/permissoes";
import { useAcessoFinanceiro } from "../components/useAcessoFinanceiro";

type Regime = "SIMPLES" | "PRESUMIDO" | "REAL";
type Anexo = "I" | "II" | "III" | "IV" | "V";
type OpcaoIbsCbs = "DENTRO_DAS" | "FORA_DAS" | "NAO_INFORMADO";
type Tributo = "pis" | "cofins" | "icms" | "irpj" | "csll";

interface PerfilFiscal {
  regimeTributario: Regime;
  anexoSimples: Anexo;
  uf: string | null;
  notaIncluiFrete: boolean;
  opcaoIbsCbs2027: OpcaoIbsCbs;
  aliquotaPadrao: number;
  aliquotasPorTributo: Partial<Record<Tributo, number>>;
  somaTributos: number;
  aliquotasPorUfDestino: Record<string, number>;
}

interface LinhaMes {
  competencia: string;
  informada: { aliquota: number; origem: "CONTADOR" | "CALCULADA"; observacao: string | null } | null;
  usada: { aliquota: number; origem: string; competenciaFonte: string | null; estimada: boolean };
  calculada: { aliquota: number; rbt12: number; faixa: { ordem: number } } | null;
  receitaDoMes: number;
  impostoEstimado: number;
  dasPago: number | null;
  diferencaDas: number | null;
  avisos: Array<{ tipo: string; mensagem: string }>;
}

const TRIBUTOS: Array<{ chave: Tributo; rotulo: string }> = [
  { chave: "pis", rotulo: "PIS" },
  { chave: "cofins", rotulo: "COFINS" },
  { chave: "icms", rotulo: "ICMS" },
  { chave: "irpj", rotulo: "IRPJ" },
  { chave: "csll", rotulo: "CSLL" },
];

const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

function emPercentual(valor: number | null | undefined): string {
  return valor == null ? "" : (valor * 100).toFixed(2);
}

function dePercentual(texto: string): number | null {
  const numero = Number(texto.replace(",", "."));
  return texto.trim() === "" || !Number.isFinite(numero) ? null : numero / 100;
}

function rotuloPercentual(valor: number): string {
  return `${(valor * 100).toFixed(2).replace(".", ",")}%`;
}

function rotuloMes(competencia: string): string {
  const [ano, mes] = competencia.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, 15)).toLocaleDateString("pt-BR", { month: "short", year: "numeric", timeZone: "UTC" });
}

const ORIGEM_USADA: Record<string, string> = {
  CONTADOR: "informada pelo contador",
  CALCULADA: "calculada e aceita",
  MES_ANTERIOR: "do último mês informado",
  CONFIGURACAO: "alíquota padrão",
};

function LinhaDoMes({ linha, editavel, aoSalvar }: { linha: LinhaMes; editavel: boolean; aoSalvar: () => void }) {
  const [aliquota, setAliquota] = useState(emPercentual(linha.informada?.aliquota));
  const [das, setDas] = useState(linha.dasPago == null ? "" : (linha.dasPago / 100).toFixed(2));
  const [salvando, setSalvando] = useState(false);

  const salvar = async (origem: "CONTADOR" | "CALCULADA", valor: number | null) => {
    if (valor == null) {
      toast.error("Informe a alíquota do mês.");
      return;
    }
    setSalvando(true);
    try {
      const dasNumero = Number(das.replace(",", "."));
      const resposta = await fetch("/api/financeiro/impostos/aliquotas", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          competencia: linha.competencia,
          aliquota: valor,
          origem,
          dasPagoCentavos: das.trim() === "" || !Number.isFinite(dasNumero) ? null : Math.round(dasNumero * 100),
        }),
      });
      const corpo = await resposta.json().catch(() => null);
      if (!resposta.ok) {
        toast.error(corpo?.error ?? "Não foi possível salvar.");
        return;
      }
      toast.success(`Alíquota de ${rotuloMes(linha.competencia)} salva.`);
      aoSalvar();
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="rounded-xl border border-border/70 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold capitalize text-foreground">{rotuloMes(linha.competencia)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Usada no cálculo: {rotuloPercentual(linha.usada.aliquota)}, {ORIGEM_USADA[linha.usada.origem] ?? linha.usada.origem}
            {linha.usada.competenciaFonte && linha.usada.origem === "MES_ANTERIOR" ? ` (${rotuloMes(linha.usada.competenciaFonte)})` : ""}
          </p>
        </div>
        {linha.usada.estimada ? <StatusPill tone="warning">estimada</StatusPill> : <StatusPill tone="success">confirmada</StatusPill>}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label className="text-xs">Alíquota do contador (%)</Label>
          <Input inputMode="decimal" value={aliquota} disabled={!editavel} onChange={(e) => setAliquota(e.target.value)} placeholder="ex.: 6,00" />
        </div>
        <div>
          <Label className="text-xs">DAS pago (R$)</Label>
          <Input inputMode="decimal" value={das} disabled={!editavel} onChange={(e) => setDas(e.target.value)} placeholder="opcional" />
        </div>
        <div className="text-sm">
          <p className="text-xs text-muted-foreground">Receita do mês (base)</p>
          <p className="mt-2 font-medium tabular-nums text-foreground">{formatBRL(linha.receitaDoMes)}</p>
        </div>
        <div className="text-sm">
          <p className="text-xs text-muted-foreground">Imposto estimado</p>
          <p className="mt-2 font-medium tabular-nums text-foreground">{formatBRL(linha.impostoEstimado)}</p>
          {linha.diferencaDas != null && (
            <p className={`text-xs tabular-nums ${linha.diferencaDas > 0 ? "text-warning-text" : "text-muted-foreground"}`}>
              DAS {linha.diferencaDas >= 0 ? "acima" : "abaixo"} da estimativa em {formatBRL(Math.abs(linha.diferencaDas))}
            </p>
          )}
        </div>
      </div>

      {linha.calculada && (
        <p className="mt-3 text-xs text-muted-foreground">
          Pelo faturamento do Skubo nos 12 meses anteriores ({formatBRL(linha.calculada.rbt12)}), a alíquota do Anexo I seria{" "}
          <span className="font-medium text-foreground">{rotuloPercentual(linha.calculada.aliquota)}</span> ({linha.calculada.faixa.ordem}ª faixa).
          É só uma sugestão: vale a do contador.
        </p>
      )}

      {linha.avisos.length > 0 && (
        <ul className="mt-2 space-y-1">
          {linha.avisos.map((a) => (
            <li key={a.tipo} className="text-xs text-warning-text">
              {a.mensagem}
            </li>
          ))}
        </ul>
      )}

      {editavel && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" disabled={salvando} onClick={() => salvar("CONTADOR", dePercentual(aliquota))}>
            Salvar
          </Button>
          {linha.calculada && (
            <Button size="sm" variant="outline" disabled={salvando} onClick={() => salvar("CALCULADA", linha.calculada!.aliquota)}>
              Usar a calculada
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export default function ImpostosPage() {
  const { carregando: carregandoSessao, podeVerFinanceiro, papel } = useAcessoFinanceiro();
  const editavel = papel ? podeEditar(papel, "FINANCEIRO_EDITAR") : false;
  const [perfil, setPerfil] = useState<PerfilFiscal | null>(null);
  const [meses, setMeses] = useState<LinhaMes[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [padrao, setPadrao] = useState("");
  const [tributos, setTributos] = useState<Partial<Record<Tributo, string>>>({});
  const [porUf, setPorUf] = useState<Array<{ uf: string; aliquota: string }>>([]);
  const [versao, setVersao] = useState(0);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const resposta = await fetch("/api/financeiro/impostos", { cache: "no-store" });
      const corpo = await resposta.json().catch(() => null);
      if (!resposta.ok) {
        toast.error(corpo?.error ?? "Erro ao carregar os impostos.");
        return;
      }
      const p = corpo.perfil as PerfilFiscal;
      setPerfil(p);
      setMeses(corpo.meses);
      setPadrao(emPercentual(p.aliquotaPadrao));
      setTributos(Object.fromEntries(Object.entries(p.aliquotasPorTributo).map(([k, v]) => [k, emPercentual(v)])));
      setPorUf(Object.entries(p.aliquotasPorUfDestino).map(([uf, v]) => ({ uf, aliquota: emPercentual(v) })));
      setVersao((v) => v + 1);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    if (podeVerFinanceiro) carregar();
  }, [podeVerFinanceiro, carregar]);

  const salvarPerfil = async () => {
    if (!perfil) return;
    setSalvando(true);
    try {
      const resposta = await fetch("/api/financeiro/impostos", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          regimeTributario: perfil.regimeTributario,
          anexoSimples: perfil.anexoSimples,
          uf: perfil.uf,
          notaIncluiFrete: perfil.notaIncluiFrete,
          opcaoIbsCbs2027: perfil.opcaoIbsCbs2027,
          aliquotaPadrao: dePercentual(padrao) ?? 0,
          aliquotasPorTributo: Object.fromEntries(
            Object.entries(tributos)
              .map(([k, v]) => [k, dePercentual(v ?? "")])
              .filter(([, v]) => v != null)
          ),
          aliquotasPorUfDestino: Object.fromEntries(
            porUf.map((l) => [l.uf, dePercentual(l.aliquota)]).filter(([uf, v]) => uf && v != null)
          ),
        }),
      });
      const corpo = await resposta.json().catch(() => null);
      if (!resposta.ok) {
        toast.error(corpo?.error ?? "Não foi possível salvar o perfil fiscal.");
        return;
      }
      toast.success("Perfil fiscal salvo. Os números do Financeiro já usam as regras novas.");
      carregar();
    } finally {
      setSalvando(false);
    }
  };

  if (carregandoSessao || !podeVerFinanceiro || (carregando && !perfil)) {
    return (
      <div className="mx-auto w-full max-w-[1400px] space-y-6">
        <Skeleton className="h-[80px] rounded-md" />
        <Skeleton className="h-[320px] rounded-md" />
      </div>
    );
  }
  if (!perfil) return null;

  const simples = perfil.regimeTributario === "SIMPLES";
  const somaTributos = TRIBUTOS.reduce((s, t) => s + (dePercentual(tributos[t.chave] ?? "") ?? 0), 0);

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-6">
      <PageHeader
        eyebrow="Financeiro"
        title="Impostos"
        subtitle="Regime, alíquota de cada mês e o que vai para a base do imposto. O imposto de cada venda usa a alíquota do mês em que ela foi feita."
      />

      <SectionCard title="Perfil fiscal">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Label>Regime tributário</Label>
            <Select
              value={perfil.regimeTributario}
              disabled={!editavel}
              onValueChange={(v) => setPerfil({ ...perfil, regimeTributario: v as Regime })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="SIMPLES">Simples Nacional</SelectItem>
                <SelectItem value="PRESUMIDO">Lucro Presumido</SelectItem>
                <SelectItem value="REAL">Lucro Real</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {simples && (
            <div>
              <Label>Anexo do Simples</Label>
              <Select value={perfil.anexoSimples} disabled={!editavel} onValueChange={(v) => setPerfil({ ...perfil, anexoSimples: v as Anexo })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="I">Anexo I (comércio)</SelectItem>
                  <SelectItem value="II">Anexo II (indústria)</SelectItem>
                  <SelectItem value="III">Anexo III</SelectItem>
                  <SelectItem value="IV">Anexo IV</SelectItem>
                  <SelectItem value="V">Anexo V</SelectItem>
                </SelectContent>
              </Select>
              {perfil.anexoSimples !== "I" && (
                <p className="mt-1 text-xs text-muted-foreground">A alíquota calculada só existe para o Anexo I. Nos outros vale a do contador.</p>
              )}
            </div>
          )}
          <div>
            <Label>UF da empresa</Label>
            <Select value={perfil.uf ?? ""} disabled={!editavel} onValueChange={(v) => setPerfil({ ...perfil, uf: v || null })}>
              <SelectTrigger><SelectValue placeholder="Escolha" /></SelectTrigger>
              <SelectContent>
                {UFS.map((uf) => (
                  <SelectItem key={uf} value={uf}>{uf}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Alíquota padrão (%)</Label>
            <Input inputMode="decimal" value={padrao} disabled={!editavel} onChange={(e) => setPadrao(e.target.value)} />
            <p className="mt-1 text-xs text-muted-foreground">Usada só até o primeiro mês ter a alíquota do contador.</p>
          </div>
          <div className="flex items-start gap-3 sm:col-span-2">
            <Switch
              checked={perfil.notaIncluiFrete}
              disabled={!editavel}
              onCheckedChange={(v) => setPerfil({ ...perfil, notaIncluiFrete: v })}
              aria-label="A nota fiscal de venda leva o frete pago pelo comprador"
            />
            <div>
              <Label>A nota fiscal de venda leva o frete pago pelo comprador</Label>
              <p className="text-xs text-muted-foreground">
                Ligado, o imposto incide sobre produto + frete do comprador, e o faturamento com frete bate com o total da nota.
              </p>
            </div>
          </div>
        </div>

        {!simples && (
          <div className="mt-6 space-y-3">
            <p className="text-sm font-medium text-foreground">Alíquota por tributo, informada pelo contador (%)</p>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {TRIBUTOS.map((t) => (
                <div key={t.chave}>
                  <Label className="text-xs">{t.rotulo}</Label>
                  <Input
                    inputMode="decimal"
                    disabled={!editavel}
                    value={tributos[t.chave] ?? ""}
                    onChange={(e) => setTributos({ ...tributos, [t.chave]: e.target.value })}
                  />
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Soma usada nas vendas: {rotuloPercentual(somaTributos)} = {TRIBUTOS.map((t) => `${t.rotulo} ${tributos[t.chave] || "0"}%`).join(" + ")}.
            </p>
          </div>
        )}

        <div className="mt-6 space-y-2">
          <p className="text-sm font-medium text-foreground">Diferença por UF de destino (opcional, a preencher com o contador)</p>
          <p className="text-xs text-muted-foreground">
            O Skubo não calcula DIFAL nem substituição tributária. Se o contador passar um percentual por estado, ele fica guardado aqui para referência.
          </p>
          {porUf.map((linha, i) => (
            <div key={`${linha.uf}-${i}`} className="flex flex-wrap items-center gap-2">
              <Select
                value={linha.uf}
                disabled={!editavel}
                onValueChange={(v) => setPorUf(porUf.map((l, j) => (j === i ? { ...l, uf: v } : l)))}
              >
                <SelectTrigger className="w-24"><SelectValue placeholder="UF" /></SelectTrigger>
                <SelectContent>
                  {UFS.map((uf) => (
                    <SelectItem key={uf} value={uf}>{uf}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                className="w-28"
                inputMode="decimal"
                disabled={!editavel}
                value={linha.aliquota}
                onChange={(e) => setPorUf(porUf.map((l, j) => (j === i ? { ...l, aliquota: e.target.value } : l)))}
                placeholder="%"
              />
              {editavel && (
                <Button variant="ghost" size="sm" aria-label="Remover UF" onClick={() => setPorUf(porUf.filter((_, j) => j !== i))}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
          {editavel && (
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setPorUf([...porUf, { uf: "", aliquota: "" }])}>
              <Plus className="h-4 w-4" />
              Adicionar UF
            </Button>
          )}
        </div>

        <div className="mt-6 rounded-xl border border-border/70 bg-muted/40 p-4">
          <Label>Reforma tributária: opção para 2027</Label>
          <p className="mt-1 text-xs text-muted-foreground">
            A partir de 2027 a empresa do Simples escolhe recolher IBS e CBS dentro ou fora do DAS. O Skubo guarda a escolha, mas ainda não calcula IBS e CBS.
          </p>
          <Select
            value={perfil.opcaoIbsCbs2027}
            disabled={!editavel}
            onValueChange={(v) => setPerfil({ ...perfil, opcaoIbsCbs2027: v as OpcaoIbsCbs })}
          >
            <SelectTrigger className="mt-2 max-w-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="NAO_INFORMADO">Ainda não sei</SelectItem>
              <SelectItem value="DENTRO_DAS">Dentro do DAS</SelectItem>
              <SelectItem value="FORA_DAS">Fora do DAS</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {editavel && (
          <Button className="mt-6" disabled={salvando} onClick={salvarPerfil}>
            {salvando ? "Salvando…" : "Salvar perfil fiscal"}
          </Button>
        )}
      </SectionCard>

      <SectionCard
        title="Alíquota mês a mês"
        description="A alíquota efetiva muda todo mês no Simples. Lance a que o contador passar e, se quiser, o DAS pago para comparar com o estimado."
      >
        <div className="space-y-3">
          {meses.map((linha) => (
            <LinhaDoMes key={`${linha.competencia}-${versao}`} linha={linha} editavel={editavel} aoSalvar={carregar} />
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
