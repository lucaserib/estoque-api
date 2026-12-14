import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { formatarEventoSse } from "@/lib/sse";
import { CABECALHOS_SSE } from "@/modules/ia/respostas";
import { executarOrdem, type EventoOrdem } from "@/modules/equipeIa/kubo/ordem";
import { limitarEquipe, respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";
import { rodarFilaDepoisDoAviso } from "@/modules/equipeIa/rodarFila";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const corpoSchema = z.object({
  texto: z.string().trim().min(1, "Escreva o pedido.").max(1000, "O pedido pode ter até 1000 caracteres."),
  origem: z.enum(["TEXTO", "AUDIO"]).default("TEXTO"),
  pagina: z.string().max(200).nullish(),
});

export async function POST(request: NextRequest) {
  let usuario: Awaited<ReturnType<typeof usuarioDaEquipe>>;
  try {
    usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER", "editar");
  } catch (error) {
    return respostaErroEquipe(error, "ordem");
  }
  const corpo = corpoSchema.safeParse(await request.json().catch(() => null));
  if (!corpo.success) return NextResponse.json({ error: corpo.error.issues[0]?.message ?? "Pedido inválido." }, { status: 400 });
  const limite = await limitarEquipe(usuario.id, "ordem", 20, 600);
  if (limite) return limite;

  const cancelamento = new AbortController();
  request.signal.addEventListener("abort", () => cancelamento.abort(), { once: true });
  const codificador = new TextEncoder();
  const fluxo = new ReadableStream<Uint8Array>({
    async start(controlador) {
      const emitir = (evento: EventoOrdem) => {
        if (cancelamento.signal.aborted) return;
        const { tipo, ...dados } = evento;
        try {
          controlador.enqueue(codificador.encode(formatarEventoSse(tipo, dados)));
        } catch {
          cancelamento.abort();
        }
      };
      const resultado = await executarOrdem({
        usuario: { id: usuario.id, contaId: usuario.contaId, role: usuario.role },
        texto: corpo.data.texto,
        origem: corpo.data.origem,
        pagina: corpo.data.pagina,
        emitir,
        sinal: cancelamento.signal,
      });
      if (resultado.trabalhos > 0) after(() => rodarFilaDepoisDoAviso().catch(() => undefined));
      try {
        controlador.close();
      } catch {}
    },
    cancel() {
      cancelamento.abort();
    },
  });
  return new Response(fluxo, { headers: CABECALHOS_SSE });
}
