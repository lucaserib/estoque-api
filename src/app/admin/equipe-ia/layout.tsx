import { PageHeader } from "@/components/ui/page-header";
import { AbasEquipeIa } from "@/components/admin/equipeIa/AbasEquipeIa";

export default function LayoutEquipeIa({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Plataforma" title="Equipe IA" subtitle="Agentes que trabalham nas lojas: receita, custo, limites, contas e prontidão." />
      <AbasEquipeIa />
      {children}
    </div>
  );
}
