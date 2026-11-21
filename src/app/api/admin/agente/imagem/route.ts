import { NextRequest, NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { armazenamentoDeImagensConfigurado, armazenamentoIndisponivelResponse } from "@/lib/armazenamentoImagens";
import { auditar, exigirMotivo, ipDoAdmin } from "@/modules/admin/auditoria";

const TIPOS: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const TAMANHO_MAXIMO = 1024 * 1024;

export async function POST(request: NextRequest) {
  try {
    const admin = await verifyAdminPlataforma(request);
    if (!armazenamentoDeImagensConfigurado()) return armazenamentoIndisponivelResponse();
    const formulario = await request.formData();
    const motivo = exigirMotivo(formulario.get("motivo"));
    const arquivo = formulario.get("arquivo");
    if (!(arquivo instanceof File) || !TIPOS[arquivo.type]) {
      return NextResponse.json({ error: "Envie uma imagem PNG, JPG ou WEBP." }, { status: 400 });
    }
    if (arquivo.size > TAMANHO_MAXIMO) return NextResponse.json({ error: "A imagem pode ter até 1 MB." }, { status: 400 });
    const blob = await put(`agente/avatar-${Date.now()}.${TIPOS[arquivo.type]}`, arquivo, { access: "public", contentType: arquivo.type });
    await auditar({
      adminEmail: admin.email,
      acao: "AGENTE_IMAGEM_ENVIADA",
      alvoTipo: "CONFIGURACAO_AGENTE",
      alvoId: null,
      depois: { url: blob.url },
      motivo,
      ip: ipDoAdmin(request.headers),
    });
    return NextResponse.json({ url: blob.url });
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao enviar a imagem do Kubo");
  }
}
