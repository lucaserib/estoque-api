-- CreateTable
CREATE TABLE "credenciais_ia_conta" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "chaveCifrada" TEXT NOT NULL,
    "final" TEXT NOT NULL,
    "situacao" TEXT NOT NULL DEFAULT 'PENDENTE',
    "testadaEm" TIMESTAMP(3),
    "erro" TEXT,
    "limiteMensalDolarCentavos" INTEGER,
    "criadaPor" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "credenciais_ia_conta_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "credenciais_ia_conta_contaId_key" ON "credenciais_ia_conta"("contaId");

