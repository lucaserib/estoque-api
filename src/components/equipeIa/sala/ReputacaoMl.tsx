import type { PainelDaEquipe } from "@/modules/equipeIa/painel";

const CORES = [
  { nome: "vermelho", cor: "#E5484D" },
  { nome: "laranja", cor: "#F58A42" },
  { nome: "amarelo", cor: "#F5C542" },
  { nome: "verde-claro", cor: "#9BD65A" },
  { nome: "verde", cor: "#2FBF8F" },
];

function porcentagem(taxa: number | null): string {
  if (taxa === null) return "-";
  return `${(taxa * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

export function ReputacaoMl({
  reputacao,
}: {
  reputacao: NonNullable<PainelDaEquipe["reputacao"]>;
}) {
  const posicao = reputacao.posicao;
  const taxas = [
    { rotulo: "reclamações", valor: reputacao.taxas.reclamacoes },
    { rotulo: "atrasos no envio", valor: reputacao.taxas.atrasos },
    { rotulo: "cancelamentos", valor: reputacao.taxas.cancelamentos },
  ];
  return (
    <section
      aria-labelledby="titulo-reputacao"
      className="rounded-card border border-border/80 bg-card p-5 shadow-card"
    >
      <h2
        id="titulo-reputacao"
        className="font-display text-base font-semibold text-foreground"
      >
        Reputação no Mercado Livre
      </h2>
      {posicao === null ? (
        <p className="mt-3 text-sm text-muted-foreground">
          O Mercado Livre ainda não deu uma cor para a loja.
        </p>
      ) : (
        <div
          className="relative mt-4 grid grid-cols-5 gap-1"
          role="img"
          aria-label={`Termômetro na cor ${CORES[posicao - 1].nome}`}
        >
          {CORES.map((c, i) => (
            <span
              key={c.nome}
              className="block h-2.5 rounded"
              style={{
                background: c.cor,
                opacity: i + 1 === posicao ? 1 : 0.35,
              }}
            />
          ))}
          <span
            aria-hidden
            className="absolute -top-1.5 h-[22px] w-[3px] rounded-sm bg-foreground"
            style={{ left: `calc(${(posicao - 0.5) * 20}% - 1.5px)` }}
          />
        </div>
      )}
      <dl className="mt-4 grid grid-cols-3 gap-2">
        {taxas.map((t) => (
          <div key={t.rotulo} className="flex min-w-0 flex-col">
            <dt className="order-2 text-[12.5px] text-muted-foreground">
              {t.rotulo}
            </dt>
            <dd className="order-1 font-display text-lg font-semibold tabular-nums text-foreground">
              {porcentagem(t.valor)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
