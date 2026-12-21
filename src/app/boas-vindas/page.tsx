import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { lerPreferencias } from "@/modules/clientes/consentimento";
import { CascaDaEntrada } from "@/components/entrada/CascaDaEntrada";
import { FormularioBoasVindas } from "./FormularioBoasVindas";

export default async function BoasVindasPage() {
  const sessao = await getServerSession(authOptions);
  if (!sessao?.user?.id) redirect("/login");

  const usuario = await prisma.user.findUnique({
    where: { id: sessao.user.id },
    select: { name: true, contaId: true, preferencias: true },
  });
  if (!usuario) redirect("/login");
  const dono = !usuario.contaId;
  if (lerPreferencias(usuario.preferencias).termosVersao) redirect(dono ? "/comecar" : "/");

  const perfil = dono
    ? await prisma.perfilCliente.findUnique({
        where: { contaId: sessao.user.id },
        select: { nomeLoja: true, whatsapp: true, faixaPedidosMes: true, canais: true, comoConheceu: true },
      })
    : null;

  return (
    <CascaDaEntrada painel={false}>
      <FormularioBoasVindas nome={usuario.name} dono={dono} perfilInicial={perfil} />
    </CascaDaEntrada>
  );
}
