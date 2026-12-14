-- CreateTable
CREATE TABLE "divergencias_pagamento" (
    "id" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "mpPaymentId" TEXT NOT NULL,
    "contaId" TEXT,
    "linha" TEXT,
    "noMp" JSONB,
    "noSkubo" JSONB,
    "situacao" TEXT NOT NULL DEFAULT 'ABERTA',
    "resolvidaEm" TIMESTAMP(3),
    "resolvidaPor" TEXT,
    "motivo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "divergencias_pagamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lancamentos_plataforma" (
    "id" TEXT NOT NULL,
    "origem" TEXT NOT NULL,
    "linha" TEXT NOT NULL,
    "contaId" TEXT,
    "tipo" TEXT NOT NULL,
    "valorCentavos" INTEGER NOT NULL,
    "competencia" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lancamentos_plataforma_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "divergencias_pagamento_chave_key" ON "divergencias_pagamento"("chave");

-- CreateIndex
CREATE INDEX "divergencias_pagamento_situacao_createdAt_idx" ON "divergencias_pagamento"("situacao", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "lancamentos_plataforma_origem_key" ON "lancamentos_plataforma"("origem");

-- CreateIndex
CREATE INDEX "lancamentos_plataforma_linha_competencia_idx" ON "lancamentos_plataforma"("linha", "competencia");

-- CreateIndex
CREATE INDEX "lancamentos_plataforma_competencia_tipo_idx" ON "lancamentos_plataforma"("competencia", "tipo");

