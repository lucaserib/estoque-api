import { PageHeader } from "@/components/ui/page-header";
import { AbasAgente } from "@/components/admin/agente/AbasAgente";

export default function LayoutAgente({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Plataforma" title="Kubo" subtitle="O agente que configura as lojas e tira dúvidas de uso" />
      <AbasAgente />
      {children}
    </div>
  );
}
