import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

class Desfazer extends Error {}

function sqlDaMigracao(): string {
  const pasta = join(process.cwd(), "prisma", "migrations");
  const nome = readdirSync(pasta).find((n) => n.endsWith("_oferta_sem_frase_sem_cartao"))!;
  return readFileSync(join(pasta, nome, "migration.sql"), "utf8");
}

describe.skipIf(!URL_BANCO)("migração que tira \"sem cartão\" da configuração vigente", () => {
  let prisma: typeof import("@/lib/prisma").prisma;

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: URL_BANCO });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("cria uma versão nova com os mesmos preços, sem a frase, e não repete", async () => {
    const sql = sqlDaMigracao();
    let resultado: Record<string, unknown> | null = null;
    await prisma
      .$transaction(async (tx) => {
        const ultima = await tx.configuracaoComercial.findFirst({ orderBy: { versao: "desc" }, select: { versao: true } });
        const versao = (ultima?.versao ?? 0) + 1;
        await tx.configuracaoComercial.create({
          data: {
            versao,
            criadaPor: "teste",
            diasTeste: 7,
            precoMensalCentavos: 3790,
            precoPrimeiroMesCentavos: 1970,
            precoAnualCentavos: 38970,
            iaPerguntasTeste: 20,
            iaValidadeDiasTeste: 7,
            iaValidadeDiasCompra: 30,
            iaPacotes: [],
            iaPesoPorRecurso: {},
            iaExplicacoesGratisPorDia: 3,
            iaResumoSemanalSoAssinantes: true,
            indicacao: {},
            textosOferta: {
              titulo: "Escolha o plano da sua loja",
              subtitulo: "7 dias grátis, sem cartão. Depois, escolha como quer continuar.",
              beneficios: ["Estoque local e Full sincronizados"],
              seloAnual: "2 meses grátis",
              chamadaMensal: "Primeiro mês com desconto",
              chamadaTeste: "Teste grátis, Sem Cartão",
            },
          },
        });
        await tx.$executeRawUnsafe(sql);
        const depois = await tx.configuracaoComercial.findFirst({ orderBy: { versao: "desc" } });
        await tx.$executeRawUnsafe(sql);
        const contagem = await tx.configuracaoComercial.count({ where: { versao: { gt: versao } } });
        resultado = { versaoCriada: versao, depois, contagem };
        throw new Desfazer();
      })
      .catch((erro) => {
        if (!(erro instanceof Desfazer)) throw erro;
      });

    const { versaoCriada, depois, contagem } = resultado as unknown as {
      versaoCriada: number;
      depois: { versao: number; precoMensalCentavos: number; precoPrimeiroMesCentavos: number; precoAnualCentavos: number; criadaPor: string; textosOferta: Record<string, unknown> };
      contagem: number;
    };
    expect(depois.versao).toBe(versaoCriada + 1);
    expect(depois).toMatchObject({ precoMensalCentavos: 3790, precoPrimeiroMesCentavos: 1970, precoAnualCentavos: 38970, criadaPor: "migração 21/12/2026" });
    expect(depois.textosOferta).toMatchObject({
      titulo: "Escolha o plano da sua loja",
      subtitulo: "7 dias grátis. Depois, escolha como quer continuar.",
      chamadaTeste: "Teste grátis",
      beneficios: ["Estoque local e Full sincronizados"],
    });
    expect(contagem).toBe(1);
  });
});
