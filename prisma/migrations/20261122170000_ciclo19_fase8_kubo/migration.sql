-- CreateTable
CREATE TABLE "preferencias_loja" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "valor" JSONB NOT NULL,
    "origem" TEXT NOT NULL DEFAULT 'AGENTE',
    "atualizadaEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "preferencias_loja_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "preferencias_loja_contaId_chave_key" ON "preferencias_loja"("contaId", "chave");

-- AddForeignKey
ALTER TABLE "preferencias_loja" ADD CONSTRAINT "preferencias_loja_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

