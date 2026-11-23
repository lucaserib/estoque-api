-- AlterTable
ALTER TABLE "Produto" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "foraDeLinha" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "foraDeLinhaEm" TIMESTAMP(3),
ADD COLUMN     "inativoNoBling" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "configuracoes_gerais" ADD COLUMN     "diasParaParado" INTEGER NOT NULL DEFAULT 90;

-- Data
UPDATE "Produto" SET "createdAt" = TIMESTAMP '2000-01-01 00:00:00';

UPDATE "Produto" SET "inativoNoBling" = true, "ativo" = true WHERE "ativo" = false AND "blingId" IS NOT NULL;
