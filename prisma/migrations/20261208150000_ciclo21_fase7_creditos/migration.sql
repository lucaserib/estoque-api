-- CreateEnum
CREATE TYPE "StatusAssinaturaEquipe" AS ENUM ('PENDENTE', 'ATIVA', 'INADIMPLENTE', 'CANCELADA');

-- AlterEnum
ALTER TYPE "OrigemLoteCreditoIa" ADD VALUE 'PLANO';

-- AlterEnum
ALTER TYPE "TipoPagamentoPlataforma" ADD VALUE 'EQUIPE_IA';

-- AlterTable
ALTER TABLE "configuracoes_comerciais" ADD COLUMN     "equipeIa" JSONB;

-- CreateTable
CREATE TABLE "assinaturas_equipe_ia" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "plano" TEXT NOT NULL,
    "status" "StatusAssinaturaEquipe" NOT NULL DEFAULT 'PENDENTE',
    "precoContratadoCentavos" INTEGER NOT NULL,
    "creditosMes" INTEGER NOT NULL,
    "configuracaoVersao" INTEGER,
    "mpPreapprovalId" TEXT,
    "periodoInicio" TIMESTAMP(3),
    "periodoFim" TIMESTAMP(3),
    "planoProximoCiclo" TEXT,
    "canceladaEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assinaturas_equipe_ia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pedidos_implantacao" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "autorId" TEXT NOT NULL,
    "contato" TEXT NOT NULL,
    "melhorHorario" TEXT,
    "observacao" TEXT,
    "situacao" TEXT NOT NULL DEFAULT 'NOVO',
    "responsavel" TEXT,
    "agendadoPara" TIMESTAMP(3),
    "tarefas" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pedidos_implantacao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "assinaturas_equipe_ia_contaId_key" ON "assinaturas_equipe_ia"("contaId");

-- CreateIndex
CREATE UNIQUE INDEX "assinaturas_equipe_ia_mpPreapprovalId_key" ON "assinaturas_equipe_ia"("mpPreapprovalId");

-- CreateIndex
CREATE INDEX "assinaturas_equipe_ia_status_idx" ON "assinaturas_equipe_ia"("status");

-- CreateIndex
CREATE INDEX "pedidos_implantacao_situacao_createdAt_idx" ON "pedidos_implantacao"("situacao", "createdAt");

-- CreateIndex
CREATE INDEX "pedidos_implantacao_contaId_idx" ON "pedidos_implantacao"("contaId");


WITH saldo_conta AS (
  SELECT "contaId", SUM("quantidadeRestante") AS saldo
  FROM "lotes_credito_ia"
  WHERE "validoAte" > (now() AT TIME ZONE 'UTC') AND "quantidadeRestante" > 0
  GROUP BY "contaId"
),
alvo AS (
  SELECT l."id", l."contaId", l."quantidadeRestante"
  FROM "lotes_credito_ia" l
  WHERE l."validoAte" > (now() AT TIME ZONE 'UTC') AND l."quantidadeRestante" > 0
    AND NOT EXISTS (SELECT 1 FROM "movimentos_credito_ia" m WHERE m."chaveIdempotencia" = 'migracao-creditos:' || l."id")
),
movimentos AS (
  INSERT INTO "movimentos_credito_ia" ("id", "contaId", "loteId", "tipo", "quantidade", "saldoApos", "descricao", "chaveIdempotencia", "createdAt")
  SELECT gen_random_uuid()::text, a."contaId", a."id", 'AJUSTE', a."quantidadeRestante" * 4, s.saldo * 5,
         'Perguntas viraram créditos: 1 pergunta = 5 créditos', 'migracao-creditos:' || a."id", (now() AT TIME ZONE 'UTC')
  FROM alvo a JOIN saldo_conta s ON s."contaId" = a."contaId"
  ON CONFLICT ("chaveIdempotencia") DO NOTHING
  RETURNING "loteId"
)
UPDATE "lotes_credito_ia"
SET "quantidadeRestante" = "quantidadeRestante" * 5, "quantidadeInicial" = "quantidadeInicial" * 5
WHERE "id" IN (SELECT "loteId" FROM movimentos);

INSERT INTO "configuracoes_comerciais" (
  "id", "versao", "vigenteDesde", "criadaPor", "observacao", "diasTeste", "precoMensalCentavos", "precoPrimeiroMesCentavos",
  "precoAnualCentavos", "iaPerguntasTeste", "iaValidadeDiasTeste", "iaValidadeDiasCompra", "iaPacotes", "iaPesoPorRecurso",
  "iaExplicacoesGratisPorDia", "iaResumoSemanalSoAssinantes", "indicacao", "limiteUsuariosPorConta", "textosOferta", "createdAt"
)
SELECT
  gen_random_uuid()::text, c."versao" + 1, (now() AT TIME ZONE 'UTC'), 'migração do Ciclo 21',
  'Perguntas viraram créditos (1 pergunta = 5 créditos). O pacote de 25 perguntas saiu; entraram 250 créditos por R$ 29,70 e 800 por R$ 79,00.',
  c."diasTeste", c."precoMensalCentavos", c."precoPrimeiroMesCentavos", c."precoAnualCentavos", c."iaPerguntasTeste" * 5,
  c."iaValidadeDiasTeste", c."iaValidadeDiasCompra",
  '[{"id":"pacote-250","nome":"250 créditos","perguntas":250,"precoCentavos":2970,"ativo":true,"destaque":true},{"id":"pacote-800","nome":"800 créditos","perguntas":800,"precoCentavos":7900,"ativo":true,"destaque":false}]'::jsonb,
  jsonb_set(
    jsonb_set(c."iaPesoPorRecurso", '{CHAT}', to_jsonb(COALESCE((c."iaPesoPorRecurso"->>'CHAT')::int, 1) * 5)),
    '{ANALISE_CONTROLE}', to_jsonb(COALESCE((c."iaPesoPorRecurso"->>'ANALISE_CONTROLE')::int, 1) * 5)
  ),
  c."iaExplicacoesGratisPorDia", c."iaResumoSemanalSoAssinantes",
  jsonb_set(c."indicacao", '{bonusIndicado,perguntasIa}', to_jsonb(COALESCE((c."indicacao"->'bonusIndicado'->>'perguntasIa')::int, 0) * 5)),
  c."limiteUsuariosPorConta", c."textosOferta", (now() AT TIME ZONE 'UTC')
FROM "configuracoes_comerciais" c
WHERE c."versao" = (SELECT MAX("versao") FROM "configuracoes_comerciais")
  AND NOT EXISTS (SELECT 1 FROM "configuracoes_comerciais" x WHERE x."criadaPor" = 'migração do Ciclo 21');

INSERT INTO "configuracoes_agente" ("id", "versao", "vigenteDesde", "criadaPor", "observacao", "dados", "createdAt")
SELECT
  gen_random_uuid()::text, a."versao" + 1, (now() AT TIME ZONE 'UTC'), 'migração do Ciclo 21',
  'Bônus ao concluir passou de perguntas para créditos (1 pergunta = 5 créditos).',
  jsonb_set(a."dados", '{bonusPerguntasAoConcluir}', to_jsonb(COALESCE((a."dados"->>'bonusPerguntasAoConcluir')::int, 5) * 5)),
  (now() AT TIME ZONE 'UTC')
FROM "configuracoes_agente" a
WHERE a."versao" = (SELECT MAX("versao") FROM "configuracoes_agente")
  AND NOT EXISTS (SELECT 1 FROM "configuracoes_agente" x WHERE x."criadaPor" = 'migração do Ciclo 21');
