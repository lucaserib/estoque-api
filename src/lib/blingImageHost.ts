import { createHash } from "node:crypto";
import { put } from "@vercel/blob";
import { armazenamentoDeImagensConfigurado, urlDoArmazenamentoDeImagens } from "@/lib/armazenamentoImagens";

export function caminhoDaCopiaDaImagem(url: string): string | null {
  try {
    const endereco = new URL(url);
    const chave = createHash("sha256").update(`${endereco.origin}${endereco.pathname}`).digest("hex").slice(0, 32);
    return `bling-produtos/${chave}`;
  } catch {
    return null;
  }
}

export function copiaJaExiste(caminho: string, urlAtual: string | null | undefined): boolean {
  if (!urlAtual || !urlDoArmazenamentoDeImagens(urlAtual)) return false;
  return new URL(urlAtual).pathname.startsWith(`/${caminho}.`);
}

export async function rehostTemporaryImage(url: string, urlAtual?: string | null): Promise<string | null> {
  if (!armazenamentoDeImagensConfigurado()) return null;
  const caminho = caminhoDaCopiaDaImagem(url);
  if (!caminho) return null;
  if (copiaJaExiste(caminho, urlAtual)) return urlAtual ?? null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;

    const contentType = response.headers.get("content-type") || "image/jpeg";
    const buffer = await response.arrayBuffer();
    const extensao = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : "jpg";

    const blob = await put(`${caminho}.${extensao}`, new Blob([buffer], { type: contentType }), {
      access: "public",
      contentType,
      addRandomSuffix: false,
      allowOverwrite: true,
    });

    return blob.url;
  } catch (error) {
    console.error("Erro ao re-hospedar imagem temporária do Bling:", error);
    return null;
  }
}
