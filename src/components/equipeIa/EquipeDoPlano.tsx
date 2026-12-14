import { cn } from "@/lib/utils";

export interface EquipeComNome {
  nome: string;
  equipe: Array<{ id: string; nome: string; papel: string; cor: string }>;
}

export function EquipeDoPlano({ plano, anterior }: { plano: EquipeComNome; anterior: EquipeComNome | null }) {
  const jaVinham = new Set(anterior?.equipe.map((m) => m.id) ?? []);
  const novos = plano.equipe.filter((m) => !jaVinham.has(m.id));
  return (
    <div className="mt-4 border-t border-divider pt-3">
      <p className="text-sm font-semibold text-foreground">
        {plano.equipe.length} {plano.equipe.length === 1 ? "agente" : "agentes"} na equipe
        {anterior && novos.length > 0 && <span className="font-normal text-muted-foreground">, {novos.length} a mais que o {anterior.nome}</span>}
      </p>
      <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={`Equipe do plano ${plano.nome}`}>
        {plano.equipe.map((m) => {
          const novo = Boolean(anterior) && !jaVinham.has(m.id);
          return (
            <li
              key={m.id}
              title={m.papel}
              className={cn("inline-flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-2.5 text-xs", novo ? "border-primary/40 bg-primary/[0.06] font-semibold text-foreground" : "border-border/80 text-muted-foreground")}
            >
              <span aria-hidden className="grid h-5 w-5 place-items-center rounded-full text-[10px] font-bold text-white" style={{ background: m.cor }}>
                {m.nome.slice(0, 1)}
              </span>
              {m.nome}
              <span className="sr-only">, {m.papel}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
