export type RecursoDeAnuncio =
  | { tipo: "ANUNCIO"; itemId: string }
  | { tipo: "PRODUTO_DO_USUARIO"; userProductId: string };

const ANUNCIO = /^\/items\/([A-Z]{3}\d+)(?:\/|$)/;
const PRODUTO_DO_USUARIO = /^\/user-products\/([A-Z]{3}U\d+)(?:\/|$)/;

export function interpretarRecursoDeAnuncio(resource: string): RecursoDeAnuncio | null {
  const caminho = resource.trim().split("?")[0];
  const anuncio = ANUNCIO.exec(caminho);
  if (anuncio) return { tipo: "ANUNCIO", itemId: anuncio[1] };
  const produtoDoUsuario = PRODUTO_DO_USUARIO.exec(caminho);
  if (produtoDoUsuario) return { tipo: "PRODUTO_DO_USUARIO", userProductId: produtoDoUsuario[1] };
  return null;
}
