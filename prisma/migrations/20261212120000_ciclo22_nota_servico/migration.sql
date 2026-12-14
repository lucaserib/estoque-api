-- CreateTable
CREATE TABLE "notas_servico" (
    "id" TEXT NOT NULL,
    "mpPaymentId" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "linha" TEXT NOT NULL,
    "valorCentavos" INTEGER NOT NULL,
    "provedor" TEXT NOT NULL,
    "referencia" TEXT NOT NULL,
    "situacao" TEXT NOT NULL DEFAULT 'PENDENTE',
    "numero" TEXT,
    "url" TEXT,
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "proximaTentativa" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ultimoErro" TEXT,
    "emitidaEm" TIMESTAMP(3),
    "canceladaEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notas_servico_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "notas_servico_mpPaymentId_key" ON "notas_servico"("mpPaymentId");

-- CreateIndex
CREATE UNIQUE INDEX "notas_servico_referencia_key" ON "notas_servico"("referencia");

-- CreateIndex
CREATE INDEX "notas_servico_situacao_proximaTentativa_idx" ON "notas_servico"("situacao", "proximaTentativa");

-- CreateIndex
CREATE INDEX "notas_servico_contaId_createdAt_idx" ON "notas_servico"("contaId", "createdAt");

