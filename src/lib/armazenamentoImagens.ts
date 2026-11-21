import { NextResponse } from "next/server";

export const HOST_ARMAZENAMENTO_IMAGENS = ".public.blob.vercel-storage.com";

export function armazenamentoDeImagensConfigurado(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

export function urlDoArmazenamentoDeImagens(url: string): boolean {
  try {
    const endereco = new URL(url);
    return endereco.protocol === "https:" && endereco.hostname.endsWith(HOST_ARMAZENAMENTO_IMAGENS);
  } catch {
    return false;
  }
}

export function armazenamentoIndisponivelResponse(): NextResponse<{ error: string; code: string }> {
  return NextResponse.json(
    {
      error: "O envio de imagens ainda não está disponível nesta instalação. Fale com o suporte.",
      code: "ARMAZENAMENTO_INDISPONIVEL",
    },
    { status: 503 }
  );
}
