-- AlterTable
ALTER TABLE "configuracoes_equipe_ia" ADD COLUMN     "resumoPorEmail" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "ordens_equipe_ia" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "autorId" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "origem" TEXT NOT NULL DEFAULT 'TEXTO',
    "pagina" TEXT,
    "resposta" TEXT,
    "trabalhos" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'RECEBIDA',
    "creditos" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ordens_equipe_ia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ordens_equipe_ia_contaId_createdAt_idx" ON "ordens_equipe_ia"("contaId", "createdAt");

