-- CreateTable
CREATE TABLE "configuracoes_agente" (
    "id" TEXT NOT NULL,
    "versao" INTEGER NOT NULL,
    "vigenteDesde" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "criadaPor" TEXT NOT NULL,
    "observacao" TEXT,
    "dados" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "configuracoes_agente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pulos_configuracao" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "perguntaChave" TEXT NOT NULL,
    "ate" TIMESTAMP(3) NOT NULL,
    "userId" TEXT,
    "motivo" TEXT NOT NULL DEFAULT 'PULOU',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pulos_configuracao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "configuracoes_agente_versao_key" ON "configuracoes_agente"("versao");

-- CreateIndex
CREATE INDEX "pulos_configuracao_contaId_ate_idx" ON "pulos_configuracao"("contaId", "ate");

-- CreateIndex
CREATE UNIQUE INDEX "pulos_configuracao_contaId_perguntaChave_key" ON "pulos_configuracao"("contaId", "perguntaChave");

-- AddForeignKey
ALTER TABLE "pulos_configuracao" ADD CONSTRAINT "pulos_configuracao_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

