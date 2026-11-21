-- CreateEnum
CREATE TYPE "StatusChamadoSuporte" AS ENUM ('ABERTO', 'RESPONDIDO', 'FECHADO');

-- CreateEnum
CREATE TYPE "StatusDuvidaAjuda" AS ENUM ('PENDENTE', 'VIROU_ARTIGO', 'IGNORADA');

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'SUPORTE';

-- CreateTable
CREATE TABLE "artigos_ajuda" (
    "id" TEXT NOT NULL,
    "pergunta" TEXT NOT NULL,
    "resposta" TEXT NOT NULL,
    "tags" TEXT[],
    "tela" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "atualizadoPor" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "artigos_ajuda_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chamados_suporte" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessaoId" TEXT,
    "assunto" TEXT NOT NULL,
    "mensagens" JSONB NOT NULL,
    "status" "StatusChamadoSuporte" NOT NULL DEFAULT 'ABERTO',
    "respostaAdmin" TEXT,
    "respondidoEm" TIMESTAMP(3),
    "respondidoPor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chamados_suporte_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "duvidas_ajuda" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessaoId" TEXT,
    "pergunta" TEXT NOT NULL,
    "status" "StatusDuvidaAjuda" NOT NULL DEFAULT 'PENDENTE',
    "chamadoId" TEXT,
    "artigoId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "duvidas_ajuda_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "artigos_ajuda_ativo_idx" ON "artigos_ajuda"("ativo");

-- CreateIndex
CREATE INDEX "chamados_suporte_status_createdAt_idx" ON "chamados_suporte"("status", "createdAt");

-- CreateIndex
CREATE INDEX "chamados_suporte_contaId_createdAt_idx" ON "chamados_suporte"("contaId", "createdAt");

-- CreateIndex
CREATE INDEX "duvidas_ajuda_status_createdAt_idx" ON "duvidas_ajuda"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "chamados_suporte" ADD CONSTRAINT "chamados_suporte_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chamados_suporte" ADD CONSTRAINT "chamados_suporte_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duvidas_ajuda" ADD CONSTRAINT "duvidas_ajuda_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duvidas_ajuda" ADD CONSTRAINT "duvidas_ajuda_chamadoId_fkey" FOREIGN KEY ("chamadoId") REFERENCES "chamados_suporte"("id") ON DELETE SET NULL ON UPDATE CASCADE;

