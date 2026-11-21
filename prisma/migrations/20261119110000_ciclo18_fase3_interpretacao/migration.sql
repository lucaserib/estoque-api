-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "RecursoIa" ADD VALUE 'AGENTE_INTERPRETACAO';
ALTER TYPE "RecursoIa" ADD VALUE 'AGENTE_SUPORTE';
ALTER TYPE "RecursoIa" ADD VALUE 'AGENTE_TRANSCRICAO';

-- AlterTable
ALTER TABLE "usos_ia" ADD COLUMN     "versaoPrompt" TEXT;

-- CreateIndex
CREATE INDEX "usos_ia_recurso_createdAt_idx" ON "usos_ia"("recurso", "createdAt");

