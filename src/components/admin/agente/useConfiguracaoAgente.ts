"use client";

import { useCallback, useEffect, useState } from "react";
import type { DadosConfiguracaoAgente } from "@/modules/agente/configuracao";
import { chamarAdmin } from "@/components/admin/ui";

export interface TipoAdmin {
  chave: string;
  titulo: string;
  papeis: string[];
  somenteAcao: boolean;
  textoPadrao: string;
  variacoesPadrao?: string[];
  botoesPadrao: Record<string, string>;
  pesoPadrao: number;
  variaveis: string[];
}

export interface RespostaConfiguracao {
  atual: DadosConfiguracaoAgente & { versao: number; vigenteDesde: string; criadaPor: string };
  versoes: Array<{ versao: number; vigenteDesde: string; criadaPor: string; observacao: string | null }>;
  tipos: TipoAdmin[];
  metricas: Record<string, { feitas: number; respondidas: number; puladas: number; corrigidas: number }>;
  ambiente: { desligadoPorAmbiente: boolean; audio: boolean; transcricao: string | null; tetoMensalCentavos: number };
}

export function useConfiguracaoAgente() {
  const [dados, setDados] = useState<RespostaConfiguracao | null>(null);
  const [rascunho, setRascunho] = useState<DadosConfiguracaoAgente | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const resposta = await fetch("/api/admin/agente/configuracao");
    if (!resposta.ok) {
      setErro((await resposta.json().catch(() => null))?.error ?? "Não foi possível carregar.");
      return;
    }
    const lido = (await resposta.json()) as RespostaConfiguracao;
    setDados(lido);
    const { ligado, nome, imagemUrl, saudacao, aberturaAutomatica, limiteDiarioPorConta, limiteAjudaPorDia, bonusPerguntasAoConcluir, frasesDeLigacao, perguntas } = lido.atual;
    setRascunho({ ligado, nome, imagemUrl, saudacao, aberturaAutomatica, limiteDiarioPorConta, limiteAjudaPorDia, bonusPerguntasAoConcluir, frasesDeLigacao, perguntas });
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const salvar = useCallback(
    async (motivo: string) => {
      if (!rascunho) return;
      await chamarAdmin("/api/admin/agente/configuracao", "PUT", { configuracao: rascunho, motivo });
      await carregar();
      return "Configuração salva. As lojas veem a mudança em até 1 minuto.";
    },
    [rascunho, carregar]
  );

  return { dados, rascunho, setRascunho, salvar, erro };
}

export function renderizarPrevia(modelo: string, variaveis: Record<string, string | number>): string {
  return modelo.replace(/\{(\w+)\}/g, (_, nome: string) => String(variaveis[nome] ?? "")).replace(/\s{2,}/g, " ").trim();
}
