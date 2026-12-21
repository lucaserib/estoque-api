"use client";

import { useState } from "react";
import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { DialogoAcaoAdmin, PainelAdmin } from "@/components/admin/ui";
import { AvatarKubo } from "@/components/agente/AvatarKubo";
import { useConfiguracaoAgente } from "@/components/admin/agente/useConfiguracaoAgente";
import { formatBRL } from "@/lib/format";

function Numero({ rotulo, valor, aoMudar, minimo, maximo, ajuda }: { rotulo: string; valor: number; aoMudar: (v: number) => void; minimo: number; maximo: number; ajuda?: string }) {
  return (
    <label className="block text-sm">
      {rotulo}
      <Input type="number" min={minimo} max={maximo} value={valor} onChange={(e) => aoMudar(Number(e.target.value))} className="mt-1 w-32" />
      {ajuda && <span className="mt-0.5 block text-xs text-muted-foreground">{ajuda}</span>}
    </label>
  );
}

export default function AvatarAgentePage() {
  const { dados, rascunho, setRascunho, salvar, erro } = useConfiguracaoAgente();
  const [salvando, setSalvando] = useState(false);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [enviandoImagem, setEnviandoImagem] = useState(false);

  if (erro) return <ErrorState title={erro} />;
  if (!dados || !rascunho) return <Skeleton className="h-96 rounded-card" />;
  const mudar = (parcial: Partial<typeof rascunho>) => setRascunho({ ...rascunho, ...parcial });

  return (
    <div className="space-y-5">
      {dados.ambiente.desligadoPorAmbiente && (
        <p className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">A variável AGENTE_DESLIGADO está ligada no servidor: o Kubo fica desligado mesmo com o interruptor abaixo ligado.</p>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        <PainelAdmin titulo="Interruptor geral" acao={<Switch checked={rascunho.ligado} onCheckedChange={(ligado) => mudar({ ligado })} aria-label="Kubo ligado" />}>
          <p className="text-sm text-fg2">
            Desligado, o Kubo some das lojas na hora (sem deploy) e volta o botão antigo do Skubo IA. Configurações e conversas ficam guardadas.
          </p>
        </PainelAdmin>
        <PainelAdmin titulo="Aparência">
          <div className="flex items-start gap-4">
            <AvatarKubo tamanho={64} imagemUrl={rascunho.imagemUrl} nome={rascunho.nome} estado="falando" />
            <div className="flex-1 space-y-3">
              <label className="block text-sm">
                Nome
                <Input value={rascunho.nome} onChange={(e) => mudar({ nome: e.target.value })} className="mt-1 h-9" maxLength={30} />
              </label>
              <label className="block text-sm">
                Saudação
                <Textarea value={rascunho.saudacao} onChange={(e) => mudar({ saudacao: e.target.value })} rows={3} className="mt-1" />
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <Input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} className="h-9 max-w-xs py-1.5" aria-label="Imagem do avatar" />
                <Button size="sm" variant="outline" disabled={!arquivo} onClick={() => setEnviandoImagem(true)}>
                  Enviar imagem
                </Button>
                {rascunho.imagemUrl && (
                  <Button size="sm" variant="ghost" onClick={() => mudar({ imagemUrl: null })}>
                    Usar o cubo da marca
                  </Button>
                )}
              </div>
            </div>
          </div>
        </PainelAdmin>
        <PainelAdmin titulo="Abertura automática" acao={<Switch checked={rascunho.aberturaAutomatica.ligada} onCheckedChange={(ligada) => mudar({ aberturaAutomatica: { ...rascunho.aberturaAutomatica, ligada } })} aria-label="Abrir sozinho" />}>
          <div className="flex flex-wrap gap-4">
            <Numero rotulo="Máximo por dia por usuário" valor={rascunho.aberturaAutomatica.maximoPorDia} minimo={0} maximo={5} aoMudar={(maximoPorDia) => mudar({ aberturaAutomatica: { ...rascunho.aberturaAutomatica, maximoPorDia } })} />
            <Numero rotulo="Espera antes de abrir (s)" valor={rascunho.aberturaAutomatica.atrasoSegundos} minimo={8} maximo={120} aoMudar={(atrasoSegundos) => mudar({ aberturaAutomatica: { ...rascunho.aberturaAutomatica, atrasoSegundos } })} />
          </div>
        </PainelAdmin>
        <PainelAdmin titulo="Limites e bônus">
          <div className="flex flex-wrap gap-4">
            <Numero rotulo="Chamadas de IA por conta por dia" valor={rascunho.limiteDiarioPorConta} minimo={0} maximo={5000} aoMudar={(limiteDiarioPorConta) => mudar({ limiteDiarioPorConta })} ajuda={dados.ambiente.audio ? "Interpretação, ajuda e áudio somados" : "Interpretação e ajuda somadas"} />
            <Numero rotulo="Respostas de ajuda por conta por dia" valor={rascunho.limiteAjudaPorDia} minimo={0} maximo={500} aoMudar={(limiteAjudaPorDia) => mudar({ limiteAjudaPorDia })} />
            <Numero rotulo="Bônus em créditos ao chegar a 100%" valor={rascunho.bonusPerguntasAoConcluir} minimo={0} maximo={500} aoMudar={(bonusPerguntasAoConcluir) => mudar({ bonusPerguntasAoConcluir })} />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Teto mensal da plataforma (AGENTE_TETO_MENSAL_CENTAVOS): {formatBRL(dados.ambiente.tetoMensalCentavos)}. Áudio:{" "}
            {dados.ambiente.audio
              ? `ligado; transcrição no servidor: ${dados.ambiente.transcricao ?? "não configurada (só o ditado do navegador)"}`
              : "desligado (liga com AGENTE_AUDIO=1)"}
            .
          </p>
        </PainelAdmin>
      </div>
      <div className="flex justify-end">
        <Button onClick={() => setSalvando(true)}>Salvar nova versão</Button>
      </div>
      <DialogoAcaoAdmin aberto={salvando} aoFechar={() => setSalvando(false)} titulo="Salvar avatar e regras" rotuloConfirmar="Salvar" aoConfirmar={salvar} />
      <DialogoAcaoAdmin
        aberto={enviandoImagem}
        aoFechar={() => setEnviandoImagem(false)}
        titulo="Enviar imagem do avatar"
        descricao="PNG, JPG ou WEBP de até 1 MB. Depois de enviar, salve a nova versão para as lojas verem."
        rotuloConfirmar="Enviar"
        aoConfirmar={async (motivo) => {
          if (!arquivo) return;
          const corpo = new FormData();
          corpo.append("arquivo", arquivo);
          corpo.append("motivo", motivo);
          const resposta = await fetch("/api/admin/agente/imagem", { method: "POST", body: corpo });
          const dadosResposta = await resposta.json().catch(() => null);
          if (!resposta.ok) throw new Error(dadosResposta?.error ?? "Não foi possível enviar.");
          mudar({ imagemUrl: dadosResposta.url });
          return "Imagem enviada. Salve a nova versão.";
        }}
      />
    </div>
  );
}
