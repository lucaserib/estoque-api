export function emailsAdminPlataforma(): string[] {
  return (process.env.PLATFORM_ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function ehAdminPlataforma(email: string | null | undefined): boolean {
  if (!email) return false;
  return emailsAdminPlataforma().includes(email.trim().toLowerCase());
}

export type DecisaoAcessoAdmin = "LOGIN" | "NAO_ENCONTRADO" | "LIBERADO";

export function decidirAcessoAdmin(email: string | null | undefined, logado: boolean): DecisaoAcessoAdmin {
  if (!logado) return "LOGIN";
  return ehAdminPlataforma(email) ? "LIBERADO" : "NAO_ENCONTRADO";
}
