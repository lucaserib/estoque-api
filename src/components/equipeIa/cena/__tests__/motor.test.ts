import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IdAgente } from "@/modules/equipeIa/agentes";
import type { EventoPublico } from "@/modules/equipeIa/eventos";
import type { EstadoAgente } from "@/modules/equipeIa/sala";
import { MotorDaCena, type EntradaDoMotor, type FotoDoMotor } from "../motor";
import { ATIVIDADE, BALCAO, CASA, SAIDA } from "../planta";
import { baloesDaFoto } from "../useMovimentoDaCena";

const INICIO = Date.parse("2026-12-20T15:00:00.000Z");

function agentes(estados: Partial<Record<IdAgente, EstadoAgente>> = {}) {
  const base: Record<IdAgente, EstadoAgente> = { kubo: "LIVRE", nina: "LIVRE", caio: "LIVRE", duda: "LIVRE", teo: "LIVRE", lia: "LIVRE", beto: "LIVRE", ...estados };
  return (Object.keys(base) as IdAgente[]).map((id) => ({ id, estado: base[id] }));
}

let seq = 1000;
function evento(agente: string, tipo: string, texto: string, extra: Partial<EventoPublico> = {}): EventoPublico {
  seq += 1;
  return { seq: String(seq), agente, tipo, texto, trabalhoId: null, propostaId: null, dados: null, em: new Date(Date.now()).toISOString(), ...extra };
}

function montar(inicial: Partial<EntradaDoMotor> = {}) {
  const fotos: FotoDoMotor[] = [];
  const motor = new MotorDaCena((f) => fotos.push(f));
  let entrada: EntradaDoMotor = { agentes: agentes(), esperando: [], eventos: [], agora: Date.now(), ...inicial };
  motor.atualizar(entrada);
  const mudar = (parcial: Partial<EntradaDoMotor>) => {
    entrada = { ...entrada, ...parcial, agora: Date.now() };
    motor.atualizar(entrada);
  };
  return { motor, fotos, mudar, entrada: () => entrada };
}

function no(foto: FotoDoMotor, id: IdAgente) {
  const lugar = foto.lugares[id]!;
  return [lugar.x, lugar.y];
}

describe("motor da cena", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(INICIO);
  });
  afterEach(() => vi.useRealTimers());

  it("ao carregar ninguém anda: cada um aparece no lugar final, e o evento antigo não vira caminhada", () => {
    const { motor } = montar({
      agentes: agentes({ caio: "ESPERANDO" }),
      esperando: [{ agente: "caio", titulo: "Reclamação 4182", expiraEm: null }],
      eventos: [evento("nina", "TRABALHANDO", "lendo", { trabalhoId: "t0" })],
    });
    const foto = motor.atual();
    expect(Object.values(foto.lugares).every((l) => l && !l.andando && l.segundos === 0)).toBe(true);
    expect(no(foto, "caio")).toEqual([...BALCAO[0]]);
    expect(no(foto, "nina")).toEqual([...CASA.nina]);
    expect(baloesDaFoto(foto, [{ agente: "caio", titulo: "Reclamação 4182", expiraEm: null }]).caio).toEqual({ texto: "Reclamação 4182", fixo: true });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("evento novo de trabalho: vai ao canto, fala, volta para a mesa", () => {
    const { motor, mudar, entrada } = montar();
    mudar({ agentes: agentes({ beto: "TRABALHANDO" }), eventos: [...entrada().eventos, evento("beto", "TRABALHANDO", "contando o estoque", { trabalhoId: "b1" })] });
    expect(motor.atual().lugares.beto).toMatchObject({ andando: true });
    expect(motor.atual().lugares.beto!.segundos).toBeGreaterThan(0);
    vi.advanceTimersByTime(1_500);
    expect(no(motor.atual(), "beto")).toEqual([...ATIVIDADE.beto!]);
    expect(motor.atual().falas.beto).toBe("Contando o estoque");
    vi.advanceTimersByTime(10_000);
    expect(no(motor.atual(), "beto")).toEqual([...CASA.beto]);
    expect(motor.atual().lugares.beto).toMatchObject({ andando: false, segundos: 0 });
    expect(motor.atual().falas.beto).toBeUndefined();
  });

  it("a camada usa a maior profundidade do trecho e o personagem olha para o lado do movimento", () => {
    const { motor, mudar, entrada } = montar();
    mudar({ eventos: [...entrada().eventos, evento("duda", "EXECUTADO", "mudou o preço")] });
    const primeiro = motor.atual().lugares.duda!;
    expect(primeiro.profundidade).toBeCloseTo(Math.max(CASA.duda[0] + CASA.duda[1], primeiro.x + primeiro.y));
    vi.advanceTimersByTime(600);
    expect(motor.atual().lugares.duda!.olhar).toBe("direita");
  });

  it("um movimento novo do mesmo agente cancela a caminhada anterior", () => {
    const { motor, fotos, mudar, entrada } = montar();
    mudar({ eventos: [...entrada().eventos, evento("nina", "TRABALHANDO", "lendo", { trabalhoId: "n1" })] });
    vi.advanceTimersByTime(200);
    const corte = fotos.length;
    mudar({ eventos: [...entrada().eventos, evento("nina", "SIMULADO", "deixou a resposta pronta, sem enviar: Tem estoque?")] });
    vi.advanceTimersByTime(30_000);
    const depois = fotos.slice(corte);
    expect(depois.some((f) => f.lugares.nina?.x === ATIVIDADE.nina![0] && f.lugares.nina?.y === ATIVIDADE.nina![1])).toBe(false);
    expect(depois.some((f) => f.falas.nina === "Lendo")).toBe(false);
    expect(no(motor.atual(), "nina")).toEqual([...CASA.nina]);
    expect(motor.atual().falas.nina).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("simulação passa pela saída com o selo e sem dizer que publicou", () => {
    const { motor, fotos, mudar, entrada } = montar();
    mudar({ eventos: [...entrada().eventos, evento("nina", "SIMULADO", "deixou a resposta pronta, sem enviar (a escrita no Mercado Livre está desligada): Tem estoque?")] });
    vi.advanceTimersByTime(8_000);
    expect(fotos.some((f) => f.selo)).toBe(true);
    expect(fotos.some((f) => f.lugares.nina && f.lugares.nina.x === SAIDA[0] && f.lugares.nina.y === SAIDA[1])).toBe(true);
    expect(fotos.flatMap((f) => Object.values(f.falas)).filter(Boolean).every((t) => !/publicad|publicou/i.test(t!))).toBe(true);
    vi.advanceTimersByTime(20_000);
    expect(motor.atual().selo).toBe(false);
  });

  it("executado no balcão: quem estava atrás avança para o primeiro lugar", () => {
    const esperando = [
      { agente: "caio", titulo: "Reclamação", expiraEm: new Date(INICIO + 3_600_000).toISOString() },
      { agente: "lia", titulo: "Descrição nova", expiraEm: null },
    ];
    const { motor, mudar, entrada } = montar({ agentes: agentes({ caio: "ESPERANDO", lia: "ESPERANDO" }), esperando });
    expect(motor.atual().balcao).toEqual(["caio", "lia"]);
    mudar({ agentes: agentes({ lia: "ESPERANDO" }), esperando: [esperando[1]], eventos: [...entrada().eventos, evento("caio", "EXECUTADO", "respondeu na reclamação")] });
    expect(motor.atual().balcao).toEqual(["lia"]);
    vi.advanceTimersByTime(30_000);
    expect(no(motor.atual(), "lia")).toEqual([...BALCAO[0]]);
    expect(no(motor.atual(), "caio")).toEqual([...CASA.caio]);
  });

  it("proposta nova leva ao balcão pelo estado; recusa leva de volta para a mesa", () => {
    const { motor, mudar, entrada } = montar();
    const esperando = [{ agente: "lia", titulo: "Descrição nova", expiraEm: null }];
    mudar({ agentes: agentes({ lia: "ESPERANDO" }), esperando, eventos: [...entrada().eventos, evento("lia", "PROPOSTA", "deixou uma descrição")] });
    vi.advanceTimersByTime(30_000);
    expect(no(motor.atual(), "lia")).toEqual([...BALCAO[0]]);
    mudar({ agentes: agentes(), esperando: [], eventos: [...entrada().eventos, evento("lia", "RECUSADO", "anotou a recusa")] });
    vi.advanceTimersByTime(30_000);
    expect(no(motor.atual(), "lia")).toEqual([...CASA.lia]);
    expect(motor.atual().balcao).toEqual([]);
  });

  it("com movimento reduzido ninguém anda: vai direto ao lugar final", () => {
    const fotos: FotoDoMotor[] = [];
    const motor = new MotorDaCena((f) => fotos.push(f));
    motor.reduzido = true;
    const base: EntradaDoMotor = { agentes: agentes(), esperando: [], eventos: [], agora: Date.now() };
    motor.atualizar(base);
    motor.atualizar({ ...base, eventos: [evento("beto", "TRABALHANDO", "contando", { trabalhoId: "r1" })], agora: Date.now() });
    expect(fotos.every((f) => Object.values(f.lugares).every((l) => !l || (!l.andando && l.segundos === 0)))).toBe(true);
  });

  it("agente fora do plano não anda", () => {
    const { motor, mudar, entrada } = montar({ agentes: agentes({ teo: "FORA_DO_PLANO" }) });
    mudar({ eventos: [...entrada().eventos, evento("teo", "TRABALHANDO", "olhando o Ads", { trabalhoId: "x" })] });
    expect(motor.atual().lugares.teo).toMatchObject({ andando: false });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("ao encerrar, todos os temporizadores são limpos", () => {
    const { motor, mudar, entrada } = montar();
    mudar({ eventos: [...entrada().eventos, evento("beto", "TRABALHANDO", "contando", { trabalhoId: "e1" }), evento("nina", "RESUMO", "respondeu 3")] });
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    motor.encerrar();
    expect(vi.getTimerCount()).toBe(0);
  });
});
