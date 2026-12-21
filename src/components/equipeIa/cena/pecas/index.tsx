import type { IdPeca } from "../planta";
import { ArquivoDoCaio } from "./ArquivoDoCaio";
import { Balcao } from "./Balcao";
import { CaixaDeSaida } from "./CaixaDeSaida";
import { CameraDaLia, LuzDaLia, PedestalDaLia } from "./EstudioDaLia";
import type { LuzDaTela } from "./formas";
import { MesaDeTrabalho } from "./MesaDeTrabalho";
import { MesaDoKubo } from "./MesaDoKubo";
import { PaleteDoBeto } from "./PaleteDoBeto";
import { PedestalDaDuda } from "./PedestalDaDuda";
import { Planta } from "./Planta";
import { PrateleirasDoBeto } from "./PrateleirasDoBeto";
import { TotemDoTeo } from "./TotemDoTeo";

export interface EstadoDasPecas {
  telas: Partial<Record<"nina" | "duda" | "caio" | "teo", LuzDaTela>>;
  simulacaoNaSaida: boolean;
}

export function PecaDaCena({ id, estado }: { id: IdPeca; estado: EstadoDasPecas }) {
  switch (id) {
    case "mesa-nina":
      return <MesaDeTrabalho agente="nina" luz={estado.telas.nina ?? "acesa"} />;
    case "mesa-duda":
      return <MesaDeTrabalho agente="duda" luz={estado.telas.duda ?? "acesa"} />;
    case "mesa-caio":
      return <MesaDeTrabalho agente="caio" luz={estado.telas.caio ?? "acesa"} />;
    case "mesa-teo":
      return <MesaDeTrabalho agente="teo" luz={estado.telas.teo ?? "acesa"} />;
    case "pedestal-da-duda":
      return <PedestalDaDuda />;
    case "caixa-de-saida":
      return <CaixaDeSaida simulacao={estado.simulacaoNaSaida} />;
    case "prateleiras-do-beto":
      return <PrateleirasDoBeto />;
    case "palete-do-beto":
      return <PaleteDoBeto />;
    case "arquivo-do-caio":
      return <ArquivoDoCaio />;
    case "mesa-do-kubo":
      return <MesaDoKubo />;
    case "totem-do-teo":
      return <TotemDoTeo />;
    case "pedestal-da-lia":
      return <PedestalDaLia />;
    case "luz-da-lia":
      return <LuzDaLia />;
    case "camera-da-lia":
      return <CameraDaLia />;
    case "balcao":
      return <Balcao />;
    case "planta-fundo":
      return <Planta x={0.35} y={0.35} />;
    case "planta-placa":
      return <Planta x={5.85} y={0.35} altura={0.75} />;
    case "planta-frente":
      return <Planta x={0.4} y={11.3} altura={0.8} />;
    case "planta-lado":
      return <Planta x={17.3} y={5.6} altura={0.8} />;
  }
}
