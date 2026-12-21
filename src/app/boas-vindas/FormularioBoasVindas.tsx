"use client";

import { useEffect, useState } from "react";
import {
  CamposAceite,
  CamposLoja,
  DADOS_LOJA_VAZIOS,
  codigoDoCookieDeOrigem,
  type Aceites,
  type DadosLoja,
} from "@/components/cadastro/CamposLoja";
import { TituloDaEntrada } from "@/components/entrada/partes";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface PerfilInicial {
  nomeLoja: string | null;
  whatsapp: string | null;
  faixaPedidosMes: string | null;
  canais: string[];
  comoConheceu: string | null;
}

export function FormularioBoasVindas({
  nome,
  dono,
  perfilInicial,
}: {
  nome: string | null;
  dono: boolean;
  perfilInicial: PerfilInicial | null;
}) {
  const [loja, setLoja] = useState<DadosLoja>({
    ...DADOS_LOJA_VAZIOS,
    nomeLoja: perfilInicial?.nomeLoja ?? "",
    faixaPedidosMes: perfilInicial?.faixaPedidosMes ?? "",
    canais: perfilInicial?.canais ?? [],
    comoConheceu: perfilInicial?.comoConheceu ?? "",
  });
  const [whatsapp, setWhatsapp] = useState(perfilInicial?.whatsapp?.replace(/^\+55/, "") ?? "");
  const [aceites, setAceites] = useState<Aceites>({ termos: false, marketing: false });
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const codigo = codigoDoCookieDeOrigem();
    if (codigo) setLoja((anterior) => ({ ...anterior, codigoIndicacao: anterior.codigoIndicacao || codigo }));
  }, []);

  const enviar = async (evento: React.FormEvent) => {
    evento.preventDefault();
    if (!aceites.termos) {
      setErro("Para continuar, aceite os Termos de uso e a Política de Privacidade.");
      return;
    }
    if (dono && (!loja.nomeLoja.trim() || !loja.faixaPedidosMes)) {
      setErro("Conte o nome da loja e quantos pedidos ela tem por mês.");
      return;
    }
    setErro("");
    setEnviando(true);
    try {
      const resposta = await fetch("/api/perfil/boas-vindas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(dono ? loja : {}),
          whatsapp: whatsapp || null,
          aceitouTermos: true,
          aceitouMarketing: aceites.marketing,
        }),
      });
      const corpo = await resposta.json().catch(() => null);
      if (!resposta.ok) throw new Error(corpo?.error ?? "Não foi possível salvar.");
      window.location.href = corpo.destino ?? "/";
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar.");
      setEnviando(false);
    }
  };

  const primeiroNome = nome?.trim().split(/\s+/)[0];

  return (
    <form onSubmit={enviar} className="space-y-5" noValidate data-alinhar="topo">
      <TituloDaEntrada
        titulo={primeiroNome ? `Boas-vindas, ${primeiroNome}!` : "Boas-vindas!"}
        subtitulo={dono ? "Falta pouco: conte um pouco da sua loja para o Skubo se ajustar a ela." : "Antes de entrar na equipe, confirme os termos."}
      />

      {dono && (
        <>
          <CamposLoja dados={loja} aoMudar={setLoja} />
          <div className="space-y-1.5">
            <Label htmlFor="whatsapp">
              WhatsApp <span className="font-normal text-muted-foreground">(opcional)</span>
            </Label>
            <Input
              id="whatsapp"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="(11) 99999-9999"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              altura="lg"
            />
          </div>
        </>
      )}

      <CamposAceite aceites={aceites} aoMudar={setAceites} />

      {erro && <Alert variant="destructive">{erro}</Alert>}

      <Button type="submit" size="lg" disabled={enviando} className="w-full">
        {enviando ? "Salvando..." : "Continuar"}
      </Button>
    </form>
  );
}
