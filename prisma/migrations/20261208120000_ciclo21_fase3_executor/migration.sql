-- CreateTable
CREATE TABLE "execucoes_ml" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "propostaId" TEXT NOT NULL,
    "metodo" TEXT NOT NULL,
    "recurso" TEXT NOT NULL,
    "corpo" JSONB NOT NULL,
    "respostaResumo" JSONB,
    "status" TEXT NOT NULL,
    "httpStatus" INTEGER,
    "erro" TEXT,
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "conferidoEm" TIMESTAMP(3),
    "chaveIdempotencia" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "execucoes_ml_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "execucoes_ml_chaveIdempotencia_key" ON "execucoes_ml"("chaveIdempotencia");

-- CreateIndex
CREATE INDEX "execucoes_ml_contaId_createdAt_idx" ON "execucoes_ml"("contaId", "createdAt");

-- CreateIndex
CREATE INDEX "execucoes_ml_status_createdAt_idx" ON "execucoes_ml"("status", "createdAt");

-- CreateIndex
CREATE INDEX "execucoes_ml_propostaId_idx" ON "execucoes_ml"("propostaId");

