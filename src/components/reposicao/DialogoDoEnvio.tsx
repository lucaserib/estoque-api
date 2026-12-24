"use client";

import { useEffect, useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ModoEnvio } from "@/modules/reposicao/dominio/dataLimite";
import { diaDe, ehDia, somarDias } from "@/modules/reposicao/dominio/dias";
import { buscarEnvio } from "./apiDoEnvio";
import type { DadosDoMovimentoDoEnvio, ModoDoDialogoDoEnvio } from "./movimentoDoEnvio";

const DIAS_PARA_TRAS = 60;
const DIAS_DE_AGENDA_A_FRENTE = 180;

const TEXTOS: Record<
  ModoDoDialogoDoEnvio,
  { titulo: string; descricao: string; campo: string; nome: "dataAgendada" | "dataDespacho"; confirmar: string; faltaDia: string }
> = {
  agendar: {
    titulo: "Para que dia ficou agendado?",
    descricao: "Conte o que ficou marcado no painel do Mercado Livre.",
    campo: "Dia agendado",
    nome: "dataAgendada",
    confirmar: "Confirmar agendamento",
    faltaDia: "Informe para que dia ficou agendado.",
  },
  despachar: {
    titulo: "Em que dia a carga saiu?",
    descricao: "Conte o dia em que a carga saiu do galpão.",
    campo: "Dia em que a carga saiu",
    nome: "dataDespacho",
    confirmar: "Confirmar despacho",
    faltaDia: "Informe o dia em que a carga saiu.",
  },
};

const AJUDA_DO_DIA_AGENDADO: Record<ModoEnvio, string> = {
  COLETA: "O dia em que o Mercado Livre busca a carga.",
  ENTREGA_PROPRIA: "O dia em que você entrega no centro de distribuição.",
};
const AJUDA_SEM_MODO_DE_ENVIO = "O dia que ficou marcado no painel do Mercado Livre.";
const AJUDA_DO_DESPACHO = "Vem com o dia de hoje. Troque se a carga saiu antes.";

export interface InicialDoDialogoDoEnvio {
  dataAgendada?: string | null;
  numeroEnvioMl?: string | null;
  dataDespacho?: string | null;
}

interface DialogoDoEnvioProps {
  modo: ModoDoDialogoDoEnvio | null;
  aoCancelar: () => void;
  aoConfirmar: (dados: DadosDoMovimentoDoEnvio) => Promise<void>;
  modoEnvio?: ModoEnvio | null;
  envioId?: string | null;
  hoje?: string | null;
  inicial?: InicialDoDialogoDoEnvio;
  sobre?: string | null;
}

function useModoDeEnvio(envioId: string | null): ModoEnvio | null {
  const [achado, setAchado] = useState<{ envioId: string; modoEnvio: ModoEnvio } | null>(null);

  useEffect(() => {
    if (!envioId) return;
    let vivo = true;
    buscarEnvio(envioId)
      .then(({ envio }) => {
        if (vivo) setAchado({ envioId, modoEnvio: envio.modoEnvio });
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [envioId]);

  return achado && achado.envioId === envioId ? achado.modoEnvio : null;
}

function Formulario({
  modo,
  modoEnvio,
  hoje,
  inicial,
  sobre,
  enviando,
  aoOcupar,
  aoCancelar,
  aoConfirmar,
}: {
  modo: ModoDoDialogoDoEnvio;
  modoEnvio: ModoEnvio | null;
  hoje: string;
  inicial?: InicialDoDialogoDoEnvio;
  sobre: string | null;
  enviando: boolean;
  aoOcupar: (ocupado: boolean) => void;
  aoCancelar: () => void;
  aoConfirmar: (dados: DadosDoMovimentoDoEnvio) => Promise<void>;
}) {
  const id = useId();
  const textos = TEXTOS[modo];
  const [dia, setDia] = useState(() => (modo === "agendar" ? inicial?.dataAgendada ?? "" : inicial?.dataDespacho ?? hoje));
  const [numero, setNumero] = useState(inicial?.numeroEnvioMl ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const ajuda = modo === "despachar" ? AJUDA_DO_DESPACHO : modoEnvio ? AJUDA_DO_DIA_AGENDADO[modoEnvio] : AJUDA_SEM_MODO_DE_ENVIO;

  const enviar = async (evento: React.FormEvent) => {
    evento.preventDefault();
    if (enviando) return;
    if (!ehDia(dia)) {
      setErro(textos.faltaDia);
      return;
    }
    const numeroLimpo = numero.trim();
    const dados: DadosDoMovimentoDoEnvio =
      modo === "agendar"
        ? { dataAgendada: dia, numeroEnvioMl: numeroLimpo || (inicial?.numeroEnvioMl ? null : undefined) }
        : { dataDespacho: dia };
    setErro(null);
    aoOcupar(true);
    try {
      await aoConfirmar(dados);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar agora. Tente de novo.");
    } finally {
      aoOcupar(false);
    }
  };

  return (
    <form onSubmit={enviar} noValidate className="space-y-4">
      {sobre && <p className="break-words rounded-lg bg-muted px-3 py-2 text-sm text-fg2">{sobre}</p>}
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-dia`}>{textos.campo}</Label>
        <Input
          id={`${id}-dia`}
          name={textos.nome}
          type="date"
          altura="lg"
          value={dia}
          onChange={(e) => {
            setDia(e.target.value);
            setErro(null);
          }}
          min={somarDias(hoje, -DIAS_PARA_TRAS)}
          max={modo === "agendar" ? somarDias(hoje, DIAS_DE_AGENDA_A_FRENTE) : hoje}
          required
          aria-describedby={`${id}-ajuda`}
          aria-invalid={erro ? true : undefined}
        />
        <p id={`${id}-ajuda`} className="text-xs text-muted-foreground" data-testid="dialogo-do-envio-ajuda">
          {ajuda}
        </p>
      </div>
      {modo === "agendar" && (
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-numero`} className="leading-snug">
            Número do envio no Mercado Livre (opcional)
          </Label>
          <Input
            id={`${id}-numero`}
            name="numeroEnvioMl"
            altura="lg"
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
            maxLength={40}
            autoComplete="off"
            placeholder="Como aparece no painel"
          />
        </div>
      )}
      {erro && (
        <p role="alert" className="text-sm text-destructive-text" data-testid="dialogo-do-envio-erro">
          {erro}
        </p>
      )}
      <DialogFooter className="gap-2 sm:gap-0">
        <Button type="button" variant="outline" onClick={aoCancelar} disabled={enviando}>
          Agora não
        </Button>
        <Button type="submit" disabled={enviando || !dia}>
          {enviando && <Loader2 className="animate-spin" />}
          {textos.confirmar}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function DialogoDoEnvio({ modo, aoCancelar, aoConfirmar, modoEnvio, envioId, hoje, inicial, sobre }: DialogoDoEnvioProps) {
  const [mostrado, setMostrado] = useState<{ modo: ModoDoDialogoDoEnvio; sobre: string | null }>({ modo: modo ?? "agendar", sobre: sobre ?? null });
  const [enviando, setEnviando] = useState(false);
  const modoEnvioBuscado = useModoDeEnvio(modo !== null && !modoEnvio ? envioId ?? null : null);

  if (modo && (modo !== mostrado.modo || (sobre ?? null) !== mostrado.sobre)) setMostrado({ modo, sobre: sobre ?? null });

  const textos = TEXTOS[mostrado.modo];

  return (
    <Dialog
      open={modo !== null}
      onOpenChange={(aberto) => {
        if (!aberto && !enviando) aoCancelar();
      }}
    >
      <DialogContent className="max-w-md" data-testid="dialogo-do-envio" data-modo={mostrado.modo}>
        <DialogHeader>
          <DialogTitle>{textos.titulo}</DialogTitle>
          <DialogDescription>{textos.descricao}</DialogDescription>
        </DialogHeader>
        <Formulario
          key={mostrado.modo}
          modo={mostrado.modo}
          modoEnvio={modoEnvio ?? modoEnvioBuscado}
          hoje={hoje && ehDia(hoje) ? hoje : diaDe(new Date())}
          inicial={inicial}
          sobre={mostrado.sobre}
          enviando={enviando}
          aoOcupar={setEnviando}
          aoCancelar={aoCancelar}
          aoConfirmar={aoConfirmar}
        />
      </DialogContent>
    </Dialog>
  );
}
