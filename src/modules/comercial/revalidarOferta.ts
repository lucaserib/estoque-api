import { revalidatePath } from "next/cache";

export const PAGINAS_COM_A_OFERTA = ["/login", "/register", "/esqueci-senha"];

export function revalidarPaginasDaOferta(): void {
  for (const pagina of PAGINAS_COM_A_OFERTA) {
    try {
      revalidatePath(pagina);
    } catch (error) {
      console.warn(`[OFERTA] Não refez ${pagina} depois de gravar a configuração comercial:`, error instanceof Error ? error.message : error);
    }
  }
}
