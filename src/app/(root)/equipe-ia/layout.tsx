import { getServerSession } from "next-auth";
import { Users } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { podeVer } from "@/lib/permissoes";
import { EmptyState } from "@/components/ui/empty-state";
import { obterAcessoEquipe } from "@/modules/equipeIa/acesso";

export const dynamic = "force-dynamic";

export default async function LayoutEquipeIa({ children }: { children: React.ReactNode }) {
  const sessao = await getServerSession(authOptions);
  const contaId = sessao?.user?.contaId ?? sessao?.user?.id;
  if (!sessao?.user || !contaId) return null;
  if (!podeVer(sessao.user.role, "EQUIPE_IA_VER")) {
    return <EmptyState icon={Users} title="Equipe IA" description="Seu papel não acompanha a Equipe IA. Fale com o administrador da loja." className="mt-6" />;
  }
  const acesso = await obterAcessoEquipe(contaId);
  if (!acesso.disponivel) {
    return <EmptyState icon={Users} title="Equipe IA ainda não está disponível" description={acesso.texto ?? undefined} className="mt-6" />;
  }
  return <>{children}</>;
}
