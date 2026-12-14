import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { registrarEvento } from "@/modules/clientes/eventos";
import { limitarEquipe, respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";
import { criarRotinaDaLoja, previaDaRotina, RotinaDaLojaError } from "@/modules/equipeIa/rotinas/daLoja";
import { interpretarRotina, ITENS, ITENS_DA_ROTINA } from "@/modules/equipeIa/rotinas/rotinaDaLoja";

const formularioSchema = z.object({
  item: z.enum(ITENS_DA_ROTINA),
  parametro: z.number().int().min(1).max(365).nullable(),
  dias: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  horaMin: z.number().int().min(0).max(23 * 60 + 59),
});

const corpoSchema = z.union([z.object({ texto: z.string().trim().min(3).max(300) }), z.object({ salvar: formularioSchema })]);

export async function POST(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_CONFIGURAR", "editar");
    const limite = await limitarEquipe(usuario.id, "rotinas", 30, 600);
    if (limite) return limite;
    const corpo = corpoSchema.parse(await request.json().catch(() => ({})));
    if ("texto" in corpo) {
      const entendida = interpretarRotina(corpo.texto);
      return NextResponse.json({ entendida, previa: entendida ? previaDaRotina(entendida) : null });
    }
    const { item, parametro, dias, horaMin } = corpo.salvar;
    const entendida = { item, parametro: ITENS[item].parametroPadrao === null ? null : parametro ?? ITENS[item].parametroPadrao, dias, horaMin, agente: ITENS[item].agente, titulo: ITENS[item].titulo(parametro) };
    const rotina = await criarRotinaDaLoja(usuario.contaId, entendida);
    await registrarEvento(usuario.contaId, "EQUIPE_ROTINA_CRIADA", { userId: usuario.id, propriedades: { item } });
    return NextResponse.json({ id: rotina.id, previa: previaDaRotina(entendida) }, { status: 201 });
  } catch (error) {
    if (error instanceof RotinaDaLojaError) return NextResponse.json({ error: error.message, codigo: error.codigo }, { status: error.status });
    return respostaErroEquipe(error, "rotinas");
  }
}
