"use client";

import { useTheme } from "next-themes";
import { Cena, lugarParado } from "@/components/equipeIa/cena/Cena";
import { posicoesDePartida } from "@/components/equipeIa/cena/movimentos";
import { ESPERANDO_DE_EXEMPLO, montarVitrine } from "@/modules/equipeIa/vitrine";

const AGENTES = montarVitrine({ planos: [], teste: { dias: 0, creditos: 0 } }, true).agentes;
const PARTIDA = posicoesDePartida(
  AGENTES.map((a) => ({ id: a.id, estado: a.estado })),
  ESPERANDO_DE_EXEMPLO.map((p) => ({ agente: p.agente, titulo: p.titulo, expiraEm: p.horasAtePrazo === null ? null : new Date(p.horasAtePrazo * 3_600_000).toISOString() }))
);
const LUGARES = Object.fromEntries(AGENTES.map((a) => [a.id, lugarParado(PARTIDA.lugares[a.id])]));

export default function CenaDaEntrada() {
  const { resolvedTheme } = useTheme();
  return (
    <div aria-hidden className="[&_[data-etiqueta]]:hidden [&_[data-rotulo-balcao]]:hidden [&_[data-rotulo-saida]]:hidden">
      <Cena
        agentes={AGENTES.map((a) => ({ id: a.id, nome: a.nome, papel: a.papel, cor: a.cor, corEscura: a.corEscura, estado: a.estado }))}
        tema={resolvedTheme === "dark" ? "escuro" : "claro"}
        ambiente="DIA"
        corLoja={null}
        loja={{ nome: "Sua loja", logoUrl: null }}
        lugares={LUGARES}
      />
    </div>
  );
}
