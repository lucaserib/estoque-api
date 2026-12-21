import type { IdAgente } from "@/modules/equipeIa/agentes";
import type { EventoPublico } from "@/modules/equipeIa/eventos";
import { balcaoDesejado, filaDeMovimentos, passosDoMovimento, posicoesDePartida, type AgenteEmMovimento, type Movimento, type Passo, type PropostaNoBalcao } from "./movimentos";
import { ATIVIDADE, BALCAO, CASA, profundidade, rota, rotaEmL, type Lugar } from "./planta";

export interface LugarDoMotor {
  x: number;
  y: number;
  segundos: number;
  profundidade: number;
  olhar: "esquerda" | "direita";
  andando: boolean;
}

export interface FotoDoMotor {
  lugares: Partial<Record<IdAgente, LugarDoMotor>>;
  falas: Partial<Record<IdAgente, string>>;
  balcao: IdAgente[];
  selo: boolean;
}

export interface EntradaDoMotor {
  agentes: AgenteEmMovimento[];
  esperando: PropostaNoBalcao[];
  eventos: EventoPublico[];
  agora: number;
}

export interface Relogio {
  definir: (acao: () => void, ms: number) => unknown;
  limpar: (id: unknown) => void;
}

const RELOGIO_PADRAO: Relogio = {
  definir: (acao, ms) => setTimeout(acao, ms),
  limpar: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

const PARADOS = new Set(["DESLIGADO", "FORA_DO_PLANO"]);

export function lugarParado(lugar: Lugar, olhar: LugarDoMotor["olhar"] = "esquerda"): LugarDoMotor {
  return { x: lugar[0], y: lugar[1], segundos: 0, profundidade: profundidade(lugar[0], lugar[1]), olhar, andando: false };
}

function mesmoLugar(a: Pick<LugarDoMotor, "x" | "y"> | undefined, b: Lugar): boolean {
  return Boolean(a) && Math.abs(a!.x - b[0]) < 0.05 && Math.abs(a!.y - b[1]) < 0.05;
}

function maiorSeq(eventos: EventoPublico[]): bigint | null {
  return eventos.reduce<bigint | null>((maior, e) => {
    const atual = BigInt(e.seq);
    return maior === null || atual > maior ? atual : maior;
  }, null);
}

export class MotorDaCena {
  reduzido = false;
  private foto: FotoDoMotor = { lugares: {}, falas: {}, balcao: [], selo: false };
  private entrada: EntradaDoMotor = { agentes: [], esperando: [], eventos: [], agora: 0 };
  private vez: Partial<Record<IdAgente, number>> = {};
  private ocupados = new Set<IdAgente>();
  private temporizadores = new Set<unknown>();
  private temporizadoresDeFala: Partial<Record<IdAgente, unknown>> = {};
  private ultimaSeq: bigint | null = null;
  private trabalhosVistos = new Set<string>();
  private iniciado = false;
  private vivo = true;

  constructor(
    private readonly avisar: (foto: FotoDoMotor) => void,
    private readonly relogio: Relogio = RELOGIO_PADRAO
  ) {}

  atual(): FotoDoMotor {
    return this.foto;
  }

  atualizar(entrada: EntradaDoMotor) {
    if (!this.vivo) return;
    this.entrada = entrada;
    if (entrada.agentes.length === 0) return;
    if (!this.iniciado) {
      const partida = posicoesDePartida(entrada.agentes, entrada.esperando);
      this.mudar({ lugares: Object.fromEntries(entrada.agentes.map((a) => [a.id, lugarParado(partida.lugares[a.id])])), balcao: partida.balcao });
      this.ultimaSeq = maiorSeq(entrada.eventos);
      for (const e of entrada.eventos) if (e.tipo === "TRABALHANDO") this.trabalhosVistos.add(e.trabalhoId ?? `seq:${e.seq}`);
      this.iniciado = true;
      return;
    }
    const ultima = this.ultimaSeq;
    const novos = entrada.eventos.filter((e) => ultima === null || BigInt(e.seq) > ultima);
    if (novos.length > 0) {
      this.ultimaSeq = maiorSeq(entrada.eventos);
      const fila = filaDeMovimentos(novos, { agentes: entrada.agentes, balcao: this.foto.balcao, trabalhosVistos: this.trabalhosVistos, agora: entrada.agora, esperando: entrada.esperando });
      this.trabalhosVistos = fila.trabalhosVistos;
      for (const movimento of fila.movimentos) this.executar(movimento);
    }
    this.reconciliar();
  }

  encerrar() {
    this.vivo = false;
    this.temporizadores.forEach((t) => this.relogio.limpar(t));
    this.temporizadores.clear();
    Object.values(this.temporizadoresDeFala).forEach((t) => this.relogio.limpar(t));
    this.temporizadoresDeFala = {};
  }

  private mudar(parcial: Partial<FotoDoMotor>) {
    this.foto = { ...this.foto, ...parcial };
    this.avisar(this.foto);
  }

  private depois(acao: () => void, ms: number) {
    const id = this.relogio.definir(() => {
      this.temporizadores.delete(id);
      if (this.vivo) acao();
    }, ms);
    this.temporizadores.add(id);
  }

  private colocar(id: IdAgente, lugar: LugarDoMotor) {
    this.mudar({ lugares: { ...this.foto.lugares, [id]: lugar } });
  }

  private falar(id: IdAgente, texto: string, segundos: number) {
    const anterior = this.temporizadoresDeFala[id];
    if (anterior !== undefined) this.relogio.limpar(anterior);
    this.mudar({ falas: { ...this.foto.falas, [id]: texto } });
    this.temporizadoresDeFala[id] = this.relogio.definir(() => {
      delete this.temporizadoresDeFala[id];
      if (this.vivo) this.mudar({ falas: { ...this.foto.falas, [id]: undefined } });
    }, segundos * 1000);
  }

  private andar(id: IdAgente, destino: Lugar, modo: "rota" | "y" | "x", vez: number, fim: () => void) {
    const atual = this.foto.lugares[id] ?? lugarParado(CASA[id]);
    const partida: Lugar = [atual.x, atual.y];
    const caminho = modo === "rota" ? rota(partida, destino) : rotaEmL(partida, destino, modo);
    if (this.reduzido || caminho.pontos.length === 0) {
      this.colocar(id, lugarParado(destino, atual.olhar));
      fim();
      return;
    }
    const trecho = (i: number, de: Lugar) => {
      if (this.vez[id] !== vez) return;
      if (i >= caminho.pontos.length) {
        this.colocar(id, lugarParado(de, this.foto.lugares[id]?.olhar));
        fim();
        return;
      }
      const ate = caminho.pontos[i];
      const segundos = caminho.duracoes[i];
      const naTela = ate[0] - de[0] - (ate[1] - de[1]);
      this.colocar(id, { x: ate[0], y: ate[1], segundos, profundidade: Math.max(profundidade(de[0], de[1]), profundidade(ate[0], ate[1])), olhar: naTela > 0 ? "direita" : naTela < 0 ? "esquerda" : (this.foto.lugares[id]?.olhar ?? "esquerda"), andando: true });
      this.depois(() => trecho(i + 1, ate), segundos * 1000 + 40);
    };
    trecho(0, partida);
  }

  private novaVez(id: IdAgente): number {
    const vez = (this.vez[id] ?? 0) + 1;
    this.vez[id] = vez;
    this.ocupados.add(id);
    return vez;
  }

  private reconciliar() {
    const { agentes, esperando } = this.entrada;
    const estados = new Map(agentes.map((a) => [a.id, a.estado]));
    const desejado = balcaoDesejado(agentes, esperando);
    let balcao = this.foto.balcao.filter((id) => desejado.includes(id) || this.ocupados.has(id));
    for (const id of desejado) if (!balcao.includes(id) && !this.ocupados.has(id) && balcao.length < BALCAO.length) balcao = [...balcao, id];
    if (balcao.join() !== this.foto.balcao.join()) this.mudar({ balcao });
    for (const a of agentes) {
      if (this.ocupados.has(a.id)) continue;
      const lugar = this.foto.lugares[a.id];
      if (PARADOS.has(estados.get(a.id) ?? "")) {
        if (!mesmoLugar(lugar, CASA[a.id])) this.colocar(a.id, lugarParado(CASA[a.id]));
        continue;
      }
      const indice = balcao.indexOf(a.id);
      const destino = indice >= 0 ? BALCAO[indice] : CASA[a.id];
      if (mesmoLugar(lugar, destino)) continue;
      const vez = this.novaVez(a.id);
      this.andar(a.id, destino, "rota", vez, () => {
        if (this.vez[a.id] === vez) this.ocupados.delete(a.id);
      });
    }
  }

  private executar(movimento: Movimento) {
    const id = movimento.agente;
    const atual = this.foto.lugares[id];
    const vez = this.novaVez(id);
    const antes: Passo[] = [];
    const canto = ATIVIDADE[id];
    if (canto && mesmoLugar(atual, canto) && movimento.tipo !== "atividade") antes.push({ tipo: "andar", destino: CASA[id], modo: "x" });
    if (movimento.tipo === "atividade" || movimento.tipo === "visita" || (movimento.tipo === "saida" && !movimento.doBalcao)) {
      if (this.foto.balcao.includes(id)) antes.push({ tipo: "sair-do-balcao" });
      if (movimento.tipo === "atividade" && !mesmoLugar(atual, CASA[id])) antes.push({ tipo: "andar", destino: CASA[id], modo: "rota" });
    }
    const passos = [...antes, ...passosDoMovimento(movimento)];
    const seguir = (i: number): void => {
      if (this.vez[id] !== vez || !this.vivo) return;
      if (i >= passos.length) {
        this.ocupados.delete(id);
        this.reconciliar();
        return;
      }
      const passo = passos[i];
      if (passo.tipo === "andar") return this.andar(id, passo.destino, passo.modo, vez, () => seguir(i + 1));
      if (passo.tipo === "falar") {
        this.falar(id, passo.texto, passo.segundos);
        return seguir(i + 1);
      }
      if (passo.tipo === "esperar") return this.depois(() => seguir(i + 1), passo.segundos * 1000);
      if (passo.tipo === "selo") {
        this.mudar({ selo: true });
        this.depois(() => this.mudar({ selo: false }), passo.segundos * 1000);
        return seguir(i + 1);
      }
      if (passo.tipo === "sair-do-balcao") {
        if (this.foto.balcao.includes(id)) {
          this.mudar({ balcao: this.foto.balcao.filter((outro) => outro !== id) });
          this.reconciliar();
        }
        return seguir(i + 1);
      }
      if (!this.foto.balcao.includes(id) && this.foto.balcao.length < BALCAO.length) this.mudar({ balcao: [...this.foto.balcao, id] });
      const lugar = this.foto.balcao.indexOf(id);
      if (lugar < 0) return seguir(i + 1);
      return this.andar(id, BALCAO[lugar], "rota", vez, () => seguir(i + 1));
    };
    seguir(0);
  }
}
