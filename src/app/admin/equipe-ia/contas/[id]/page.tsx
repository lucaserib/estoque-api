import { ContaEquipe } from "@/components/admin/equipeIa/ContaEquipe";

export default async function ContaEquipeIaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ContaEquipe contaId={id} />;
}
