-- CreateTable
CREATE TABLE "reunioes_semanais" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "semana" TEXT NOT NULL,
    "dados" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reunioes_semanais_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reunioes_semanais_contaId_createdAt_idx" ON "reunioes_semanais"("contaId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "reunioes_semanais_contaId_semana_key" ON "reunioes_semanais"("contaId", "semana");

