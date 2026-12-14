-- CreateTable
CREATE TABLE "clientes_conector" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "redirectUris" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clientes_conector_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "codigos_conector" (
    "id" TEXT NOT NULL,
    "codigoHash" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "escopos" TEXT[],
    "desafio" TEXT NOT NULL,
    "redirectUri" TEXT NOT NULL,
    "recurso" TEXT NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "usadoEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "codigos_conector_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conexoes_conector" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "clienteNome" TEXT NOT NULL,
    "escopos" TEXT[],
    "recurso" TEXT NOT NULL,
    "acessoHash" TEXT NOT NULL,
    "acessoExpiraEm" TIMESTAMP(3) NOT NULL,
    "renovacaoHash" TEXT NOT NULL,
    "renovacaoExpiraEm" TIMESTAMP(3) NOT NULL,
    "revogadaEm" TIMESTAMP(3),
    "ultimoUsoEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conexoes_conector_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chamadas_conector" (
    "id" TEXT NOT NULL,
    "conexaoId" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ferramenta" TEXT NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "duracaoMs" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chamadas_conector_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "codigos_conector_codigoHash_key" ON "codigos_conector"("codigoHash");

-- CreateIndex
CREATE INDEX "codigos_conector_expiraEm_idx" ON "codigos_conector"("expiraEm");

-- CreateIndex
CREATE UNIQUE INDEX "conexoes_conector_acessoHash_key" ON "conexoes_conector"("acessoHash");

-- CreateIndex
CREATE UNIQUE INDEX "conexoes_conector_renovacaoHash_key" ON "conexoes_conector"("renovacaoHash");

-- CreateIndex
CREATE INDEX "conexoes_conector_contaId_createdAt_idx" ON "conexoes_conector"("contaId", "createdAt");

-- CreateIndex
CREATE INDEX "chamadas_conector_conexaoId_createdAt_idx" ON "chamadas_conector"("conexaoId", "createdAt");

-- CreateIndex
CREATE INDEX "chamadas_conector_contaId_createdAt_idx" ON "chamadas_conector"("contaId", "createdAt");

