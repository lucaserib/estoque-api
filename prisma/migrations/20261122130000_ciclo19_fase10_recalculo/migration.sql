-- CreateEnum
CREATE TYPE "MomentoRetrato" AS ENUM ('ANTES', 'DEPOIS');

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'RECALCULO_FINANCEIRO';

-- CreateTable
CREATE TABLE "retratos_financeiros_mensais" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "versao" INTEGER NOT NULL,
    "momento" "MomentoRetrato" NOT NULL,
    "competencia" TEXT NOT NULL,
    "faturamento" INTEGER NOT NULL,
    "faturamentoComFrete" INTEGER NOT NULL,
    "frete" INTEGER NOT NULL,
    "imposto" INTEGER NOT NULL,
    "custo" INTEGER NOT NULL,
    "margem" INTEGER NOT NULL,
    "lucro" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retratos_financeiros_mensais_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "retratos_financeiros_mensais_versao_momento_idx" ON "retratos_financeiros_mensais"("versao", "momento");

-- CreateIndex
CREATE UNIQUE INDEX "retratos_financeiros_mensais_userId_versao_momento_competen_key" ON "retratos_financeiros_mensais"("userId", "versao", "momento", "competencia");

-- AddForeignKey
ALTER TABLE "retratos_financeiros_mensais" ADD CONSTRAINT "retratos_financeiros_mensais_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

