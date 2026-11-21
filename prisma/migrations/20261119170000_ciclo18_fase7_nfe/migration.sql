-- CreateTable
CREATE TABLE "itens_nfe_pendentes" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "fornecedorId" TEXT NOT NULL,
    "chaveNfe" TEXT,
    "numeroNfe" TEXT,
    "descricao" TEXT NOT NULL,
    "codigoNoFornecedor" TEXT,
    "ean" TEXT,
    "unidade" TEXT,
    "quantidade" DOUBLE PRECISION NOT NULL,
    "multiplicador" INTEGER NOT NULL DEFAULT 1,
    "custoUnitarioCentavos" INTEGER NOT NULL,
    "criadoPor" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvidoEm" TIMESTAMP(3),
    "produtoId" TEXT,

    CONSTRAINT "itens_nfe_pendentes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "itens_nfe_pendentes_contaId_resolvidoEm_idx" ON "itens_nfe_pendentes"("contaId", "resolvidoEm");

-- AddForeignKey
ALTER TABLE "itens_nfe_pendentes" ADD CONSTRAINT "itens_nfe_pendentes_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

