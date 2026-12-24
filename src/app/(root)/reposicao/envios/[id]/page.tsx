import type { Metadata } from "next";
import { PaginaDoEnvio } from "@/components/reposicao/PaginaDoEnvio";

export const metadata: Metadata = { title: "Envio ao Full | Skubo" };

export default async function PaginaEnvioAoFull({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PaginaDoEnvio envioId={id} />;
}
