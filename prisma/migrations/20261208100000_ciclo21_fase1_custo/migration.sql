-- CreateEnum
CREATE TYPE "OrigemChaveIa" AS ENUM ('PLATAFORMA', 'CLIENTE');

-- AlterTable
ALTER TABLE "usos_ia" ADD COLUMN     "agente" TEXT,
ADD COLUMN     "custoMicroCentavos" BIGINT,
ADD COLUMN     "origemChave" "OrigemChaveIa" NOT NULL DEFAULT 'PLATAFORMA',
ADD COLUMN     "trabalhoId" TEXT;

-- CreateTable
CREATE TABLE "tabelas_precos_ia" (
    "id" TEXT NOT NULL,
    "versao" INTEGER NOT NULL,
    "vigenteDesde" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "criadaPor" TEXT NOT NULL,
    "observacao" TEXT,
    "modelos" JSONB NOT NULL,
    "cotacaoDolar" DOUBLE PRECISION NOT NULL,
    "transcricaoDolarPorMinuto" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tabelas_precos_ia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orcamentos_ia_conta" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "ciclo" TEXT NOT NULL,
    "inicio" TIMESTAMP(3) NOT NULL,
    "fim" TIMESTAMP(3) NOT NULL,
    "tetoMicroCentavos" BIGINT NOT NULL,
    "reservadoMicroCentavos" BIGINT NOT NULL DEFAULT 0,
    "gastoMicroCentavos" BIGINT NOT NULL DEFAULT 0,
    "folgaAvisadaEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orcamentos_ia_conta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservas_orcamento_ia" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "orcamentoId" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "valorMicroCentavos" BIGINT NOT NULL,
    "gastoMicroCentavos" BIGINT,
    "acertadaEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reservas_orcamento_ia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tabelas_precos_ia_versao_key" ON "tabelas_precos_ia"("versao");

-- CreateIndex
CREATE INDEX "orcamentos_ia_conta_ciclo_idx" ON "orcamentos_ia_conta"("ciclo");

-- CreateIndex
CREATE UNIQUE INDEX "orcamentos_ia_conta_contaId_ciclo_key" ON "orcamentos_ia_conta"("contaId", "ciclo");

-- CreateIndex
CREATE UNIQUE INDEX "reservas_orcamento_ia_chave_key" ON "reservas_orcamento_ia"("chave");

-- CreateIndex
CREATE INDEX "reservas_orcamento_ia_acertadaEm_createdAt_idx" ON "reservas_orcamento_ia"("acertadaEm", "createdAt");

-- CreateIndex
CREATE INDEX "reservas_orcamento_ia_orcamentoId_idx" ON "reservas_orcamento_ia"("orcamentoId");

-- CreateIndex
CREATE INDEX "usos_ia_agente_createdAt_idx" ON "usos_ia"("agente", "createdAt");

