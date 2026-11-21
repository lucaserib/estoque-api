import type { UserRole } from "@prisma/client";
import type { ContextoCadastro, OrigemCadastro } from "./contexto";

export function contextoDaTela(
  user: { id: string; contaId: string; role: UserRole },
  origem: OrigemCadastro = "TELA"
): ContextoCadastro {
  return { contaId: user.contaId, userId: user.id, papel: user.role, origem };
}
