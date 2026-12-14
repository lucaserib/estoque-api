-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TipoPagamentoPlataforma" ADD VALUE 'IMPLANTACAO';
ALTER TYPE "TipoPagamentoPlataforma" ADD VALUE 'CHAVE_PROPRIA';

-- AlterTable
ALTER TABLE "pagamentos_plataforma" ADD COLUMN     "linha" TEXT,
ADD COLUMN     "processadoEm" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "pedidos_implantacao" ADD COLUMN     "mpPaymentId" TEXT,
ADD COLUMN     "pagoEm" TIMESTAMP(3),
ADD COLUMN     "valorCentavos" INTEGER;

-- CreateTable
CREATE TABLE "alertas_cobranca" (
    "id" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "mpPaymentId" TEXT,
    "referencia" TEXT,
    "contaId" TEXT,
    "detalhe" JSONB NOT NULL DEFAULT '{}',
    "resolvidoEm" TIMESTAMP(3),
    "resolvidoPor" TEXT,
    "motivo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alertas_cobranca_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "avisos_pagamento_pendentes" (
    "id" TEXT NOT NULL,
    "topico" TEXT NOT NULL,
    "recursoId" TEXT NOT NULL,
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "proximaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ultimoErro" TEXT,
    "resolvidoEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "avisos_pagamento_pendentes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "alertas_cobranca_chave_key" ON "alertas_cobranca"("chave");

-- CreateIndex
CREATE INDEX "alertas_cobranca_resolvidoEm_createdAt_idx" ON "alertas_cobranca"("resolvidoEm", "createdAt");

-- CreateIndex
CREATE INDEX "avisos_pagamento_pendentes_resolvidoEm_proximaEm_idx" ON "avisos_pagamento_pendentes"("resolvidoEm", "proximaEm");

-- CreateIndex
CREATE UNIQUE INDEX "avisos_pagamento_pendentes_topico_recursoId_key" ON "avisos_pagamento_pendentes"("topico", "recursoId");

-- CreateIndex
CREATE INDEX "pagamentos_plataforma_linha_status_aprovadoEm_idx" ON "pagamentos_plataforma"("linha", "status", "aprovadoEm");


-- Backfill
UPDATE "pagamentos_plataforma" SET "linha" = CASE "tipo"::text WHEN 'ASSINATURA' THEN 'skubo' WHEN 'CREDITO_IA' THEN 'creditos' WHEN 'EQUIPE_IA' THEN 'equipe' END WHERE "linha" IS NULL;
UPDATE "pagamentos_plataforma" SET "processadoEm" = "updatedAt" WHERE "processadoEm" IS NULL;
