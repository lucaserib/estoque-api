"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Truck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectNativo } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { datasParaRuptura, type ModoEnvio, type PrazosDaLoja as Prazos } from "@/modules/reposicao/dominio/dataLimite";
import { diaComSemana, diaDe, somarDias } from "@/modules/reposicao/dominio/dias";
import { ENVIOS_PARA_APRENDER, LIMITES_DOS_PRAZOS, type Aprendizado } from "@/modules/reposicao/dominio/prazosDaLoja";
import { emDias } from "@/modules/reposicao/dominio/textos";

type CampoDeDias = keyof typeof LIMITES_DOS_PRAZOS;

interface PrazosDaTela {
  digitados: Prazos;
  emUso: Prazos;
  padrao: Prazos;
  aprendizado: Aprendizado;
  podeEditar: boolean;
}

interface Formulario {
  dias: Record<CampoDeDias, string>;
  diasDeDespacho: number[];
  modoEnvio: ModoEnvio;
  travado: boolean;
}

const CAMPOS: ReadonlyArray<{ campo: CampoDeDias; id: string; rotulo: string; ajuda: string }> = [
  {
    campo: "diasAgenda",
    id: "prazo-dias-agenda",
    rotulo: "Dias para conseguir agenda",
    ajuda: "Quantos dias antes do despacho você precisa pedir a coleta ou a entrega. Aumentar antecipa o agendar até.",
  },
  {
    campo: "diasTransporte",
    id: "prazo-dias-transporte",
    rotulo: "Dias de transporte",
    ajuda: "Dias entre a carga sair e chegar ao centro do Mercado Livre.",
  },
  {
    campo: "diasRecebimento",
    id: "prazo-dias-recebimento",
    rotulo: "Dias de recebimento",
    ajuda: "Dias que o Mercado Livre leva para conferir e liberar o estoque para venda.",
  },
  {
    campo: "diasFolga",
    id: "prazo-dias-folga",
    rotulo: "Dias de folga",
    ajuda: "Dias de segurança antes de o estoque acabar. Vale também para a data de compra.",
  },
  {
    campo: "coberturaFullDias",
    id: "prazo-cobertura-full",
    rotulo: "Cobertura alvo no Full (dias de venda)",
    ajuda: "Para quantos dias de venda cada envio abastece o Full. Muda a quantidade sugerida na Reposição.",
  },
];

const DIAS_DA_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const DIAS_ATE_A_RUPTURA_DO_EXEMPLO = 25;
const ERRO_AO_CARREGAR = "Não foi possível carregar os prazos agora.";
const ERRO_AO_SALVAR = "Não foi possível salvar os prazos agora.";

function lerDias(texto: string, campo: CampoDeDias): number | null {
  const limpo = texto.trim();
  if (!/^\d+$/.test(limpo)) return null;
  const valor = Number(limpo);
  const { minimo, maximo } = LIMITES_DOS_PRAZOS[campo];
  return valor >= minimo && valor <= maximo ? valor : null;
}

function formularioDe(tela: PrazosDaTela): Formulario {
  return {
    dias: {
      diasAgenda: String(tela.digitados.diasAgenda),
      diasTransporte: String(tela.digitados.diasTransporte),
      diasRecebimento: String(tela.digitados.diasRecebimento),
      diasFolga: String(tela.digitados.diasFolga),
      coberturaFullDias: String(tela.digitados.coberturaFullDias),
    },
    diasDeDespacho: [...tela.digitados.diasDeDespacho],
    modoEnvio: tela.digitados.modoEnvio,
    travado: tela.aprendizado.travado,
  };
}

function prazosDoFormulario(formulario: Formulario): Prazos | null {
  const diasAgenda = lerDias(formulario.dias.diasAgenda, "diasAgenda");
  const diasTransporte = lerDias(formulario.dias.diasTransporte, "diasTransporte");
  const diasRecebimento = lerDias(formulario.dias.diasRecebimento, "diasRecebimento");
  const diasFolga = lerDias(formulario.dias.diasFolga, "diasFolga");
  const coberturaFullDias = lerDias(formulario.dias.coberturaFullDias, "coberturaFullDias");
  if (diasAgenda === null || diasTransporte === null || diasRecebimento === null || diasFolga === null || coberturaFullDias === null) return null;
  return {
    diasAgenda,
    diasTransporte,
    diasRecebimento,
    diasFolga,
    coberturaFullDias,
    diasDeDespacho: [...formulario.diasDeDespacho].sort((a, b) => a - b),
    modoEnvio: formulario.modoEnvio,
  };
}

function frasesDoAprendido(aprendizado: Aprendizado): string[] {
  if (aprendizado.envios <= 0) return [];
  const partes = [
    aprendizado.transito !== null ? `${emDias(aprendizado.transito)} do despacho ao estoque liberado` : null,
    aprendizado.agenda !== null ? `${emDias(aprendizado.agenda)} para conseguir agenda` : null,
  ].filter((parte): parte is string => parte !== null);
  const frases: string[] = [];
  if (partes.length > 0) frases.push(`O Beto aprendeu com ${aprendizado.envios} ${aprendizado.envios === 1 ? "envio" : "envios"}: ${partes.join(" e ")}.`);
  if (aprendizado.envios < ENVIOS_PARA_APRENDER) frases.push(`Com ${ENVIOS_PARA_APRENDER} envios fechados o Beto passa a usar os prazos reais. Até agora: ${aprendizado.envios}.`);
  return frases;
}

function ExemploDosPrazos({ prazos, hoje }: { prazos: Prazos | null; hoje: string }) {
  const classe = "rounded-lg bg-muted/60 px-3 py-2 text-sm text-foreground";
  if (!prazos) {
    return (
      <p data-testid="exemplo-dos-prazos" className={classe}>
        Corrija os prazos acima para ver o exemplo.
      </p>
    );
  }
  if (prazos.diasDeDespacho.length === 0) {
    return (
      <p data-testid="exemplo-dos-prazos" className={classe}>
        Sem dia de despacho marcado não dá para calcular o exemplo.
      </p>
    );
  }
  const datas = datasParaRuptura(somarDias(hoje, DIAS_ATE_A_RUPTURA_DO_EXEMPLO), prazos);
  return (
    <p data-testid="exemplo-dos-prazos" className={classe}>
      Com estes prazos, um produto que acaba em <strong className="font-semibold">{diaComSemana(datas.ruptura)}</strong> precisa ser agendado até{" "}
      <strong className="font-semibold">{diaComSemana(datas.agendarAte)}</strong>, despachado até <strong className="font-semibold">{diaComSemana(datas.despacharAte)}</strong> e estar disponível no Full até{" "}
      <strong className="font-semibold">{diaComSemana(datas.disponivelAte)}</strong>.
    </p>
  );
}

export function PrazosDaLoja() {
  const [tela, setTela] = useState<PrazosDaTela | null>(null);
  const [formulario, setFormulario] = useState<Formulario | null>(null);
  const [erroDaCarga, setErroDaCarga] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [conferir, setConferir] = useState(false);
  const [hoje] = useState(() => diaDe(new Date()));

  const aplicar = useCallback((dados: PrazosDaTela) => {
    setTela(dados);
    setFormulario(formularioDe(dados));
    setConferir(false);
  }, []);

  const carregar = useCallback(async () => {
    setErroDaCarga(null);
    try {
      const resposta = await fetch("/api/reposicao/prazos", { cache: "no-store" });
      const corpo = await resposta.json().catch(() => null);
      if (!resposta.ok || !corpo?.digitados) {
        setErroDaCarga(corpo?.error ?? ERRO_AO_CARREGAR);
        return;
      }
      aplicar(corpo as PrazosDaTela);
    } catch {
      setErroDaCarga(ERRO_AO_CARREGAR);
    }
  }, [aplicar]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const mudar = (parte: Partial<Formulario>) => {
    setErro(null);
    setFormulario((atual) => (atual ? { ...atual, ...parte } : atual));
  };

  const salvar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (!formulario || !tela?.podeEditar || salvando) return;
    const prazos = prazosDoFormulario(formulario);
    if (!prazos) {
      setConferir(true);
      const invalido = CAMPOS.find((c) => lerDias(formulario.dias[c.campo], c.campo) === null);
      if (invalido) document.getElementById(invalido.id)?.focus();
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      const resposta = await fetch("/api/reposicao/prazos", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...prazos, travado: formulario.travado }),
      });
      const corpo = await resposta.json().catch(() => null);
      if (!resposta.ok || !corpo?.digitados) {
        setErro(corpo?.error ?? ERRO_AO_SALVAR);
        return;
      }
      aplicar(corpo as PrazosDaTela);
      toast.success("Prazos atualizados");
    } catch {
      setErro(ERRO_AO_SALVAR);
    } finally {
      setSalvando(false);
    }
  };

  const bloqueado = !tela?.podeEditar || salvando;
  const aprendido = tela ? frasesDoAprendido(tela.aprendizado) : [];

  return (
    <Card id="envios-full" data-testid="prazos-da-loja" className="scroll-mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Truck className="h-5 w-5 shrink-0" />
          Reposição e envios ao Full
        </CardTitle>
        <CardDescription>Prazos que o Skubo usa para dizer até quando agendar, despachar e comprar</CardDescription>
      </CardHeader>
      <CardContent>
        {erroDaCarga ? (
          <ErrorState title="Os prazos não abriram" description={erroDaCarga} onRetry={carregar} className="py-8" />
        ) : !tela || !formulario ? (
          <div className="space-y-4">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : (
          <form onSubmit={salvar} noValidate className="space-y-6">
            <p className="text-sm text-muted-foreground">São estimativas de partida. O Beto troca pelos prazos reais conforme os envios fecham.</p>

            <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
              {CAMPOS.map(({ campo, id, rotulo, ajuda }) => {
                const texto = formulario.dias[campo];
                const invalido = lerDias(texto, campo) === null;
                const mostrarErro = invalido && (conferir || texto.trim() !== "");
                const { minimo, maximo } = LIMITES_DOS_PRAZOS[campo];
                const emUso = tela.aprendizado.emUso && tela.emUso[campo] !== tela.digitados[campo] ? tela.emUso[campo] : null;
                return (
                  <div key={campo} className="min-w-0 space-y-1.5">
                    <Label htmlFor={id} className="leading-snug">
                      {rotulo}
                    </Label>
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        id={id}
                        name={campo}
                        type="number"
                        inputMode="numeric"
                        min={minimo}
                        max={maximo}
                        step={1}
                        value={texto}
                        onChange={(e) => mudar({ dias: { ...formulario.dias, [campo]: e.target.value } })}
                        disabled={bloqueado}
                        aria-invalid={mostrarErro}
                        aria-describedby={mostrarErro ? `${id}-ajuda ${id}-erro` : `${id}-ajuda`}
                        className="w-24"
                      />
                      {emUso !== null && (
                        <span data-em-uso={campo} className="text-xs text-muted-foreground">
                          em uso: {emDias(emUso)}
                        </span>
                      )}
                    </div>
                    <p id={`${id}-ajuda`} className="text-sm text-muted-foreground">
                      {ajuda}
                    </p>
                    {mostrarErro && (
                      <p id={`${id}-erro`} className="text-sm text-destructive-text">
                        Use um número inteiro de {minimo} a {maximo}.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div role="group" aria-labelledby="prazo-dias-de-despacho" className="space-y-2">
              <p id="prazo-dias-de-despacho" className="text-sm font-medium text-foreground">
                Dias em que a loja despacha
              </p>
              <div className="flex flex-wrap gap-2">
                {DIAS_DA_SEMANA.map((nome, dia) => (
                  <label key={nome} htmlFor={`prazo-despacho-${dia}`} className="flex h-9 items-center gap-2 rounded-lg border border-input bg-card px-3 text-sm text-foreground">
                    <Checkbox
                      id={`prazo-despacho-${dia}`}
                      checked={formulario.diasDeDespacho.includes(dia)}
                      disabled={bloqueado}
                      onCheckedChange={(marcado) =>
                        mudar({ diasDeDespacho: marcado === true ? [...new Set([...formulario.diasDeDespacho, dia])] : formulario.diasDeDespacho.filter((d) => d !== dia) })
                      }
                    />
                    {nome}
                  </label>
                ))}
              </div>
              <p className="text-sm text-muted-foreground">Data de despacho que cai em dia sem despacho recua para o dia de despacho anterior.</p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prazo-modo-envio">Modo de envio</Label>
              <SelectNativo
                id="prazo-modo-envio"
                name="modoEnvio"
                value={formulario.modoEnvio}
                onChange={(e) => mudar({ modoEnvio: e.target.value as ModoEnvio })}
                disabled={bloqueado}
                classeDoContorno="max-w-xs"
              >
                <option value="COLETA">Coleta pelo Mercado Livre</option>
                <option value="ENTREGA_PROPRIA">Entrega própria</option>
              </SelectNativo>
              <p className="text-sm text-muted-foreground">
                Na coleta, a data agendada é o dia em que o Mercado Livre busca a carga. Na entrega própria, é o dia em que você entrega no centro de distribuição.
              </p>
            </div>

            <ExemploDosPrazos prazos={prazosDoFormulario(formulario)} hoje={hoje} />

            <div className="space-y-3 rounded-lg border border-border p-3">
              {aprendido.length > 0 && (
                <div data-testid="aprendido-dos-prazos" className="space-y-1 text-sm text-foreground">
                  {aprendido.map((frase) => (
                    <p key={frase}>{frase}</p>
                  ))}
                </div>
              )}
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <Label htmlFor="prazos-travados" className="font-medium leading-snug">
                    Travar os valores digitados
                  </Label>
                  <p className="mt-1 text-sm text-muted-foreground">Ligado, o Skubo usa só o que está digitado aqui e ignora o aprendido.</p>
                </div>
                <Switch id="prazos-travados" checked={formulario.travado} onCheckedChange={(travado) => mudar({ travado })} disabled={bloqueado} />
              </div>
            </div>

            {erro && (
              <p role="alert" data-testid="erro-dos-prazos" className="text-sm text-destructive-text">
                {erro}
              </p>
            )}

            {tela.podeEditar ? (
              <Button type="submit" disabled={salvando}>
                {salvando ? "Salvando..." : "Salvar prazos"}
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">Só o administrador ou quem cuida das compras muda estes prazos.</p>
            )}
          </form>
        )}
      </CardContent>
    </Card>
  );
}
