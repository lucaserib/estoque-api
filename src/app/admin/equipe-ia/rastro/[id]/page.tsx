import { RastroDoTrabalho } from "@/components/admin/equipeIa/RastroDoTrabalho";

export default async function RastroDoTrabalhoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RastroDoTrabalho trabalhoId={id} />;
}
