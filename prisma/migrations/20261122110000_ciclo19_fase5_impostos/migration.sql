-- CreateEnum
CREATE TYPE "AnexoSimples" AS ENUM ('I', 'II', 'III', 'IV', 'V');

-- CreateEnum
CREATE TYPE "OpcaoIbsCbs" AS ENUM ('DENTRO_DAS', 'FORA_DAS', 'NAO_INFORMADO');

-- CreateEnum
CREATE TYPE "OrigemAliquota" AS ENUM ('CONTADOR', 'CALCULADA');

-- AlterTable
ALTER TABLE "configuracoes_gerais" ADD COLUMN     "aliquotasPorTributo" JSONB,
ADD COLUMN     "aliquotasPorUfDestino" JSONB,
ADD COLUMN     "anexoSimples" "AnexoSimples" NOT NULL DEFAULT 'I',
ADD COLUMN     "notaIncluiFrete" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "opcaoIbsCbs2027" "OpcaoIbsCbs" NOT NULL DEFAULT 'NAO_INFORMADO',
ADD COLUMN     "uf" TEXT,
ALTER COLUMN "modoFaturamento" SET DEFAULT 'PRODUTOS_E_FRETE_COMPRADOR';

-- CreateTable
CREATE TABLE "aliquotas_mensais" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "competencia" TEXT NOT NULL,
    "aliquota" DOUBLE PRECISION NOT NULL,
    "origem" "OrigemAliquota" NOT NULL DEFAULT 'CONTADOR',
    "observacao" TEXT,
    "dasPagoCentavos" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "aliquotas_mensais_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "aliquotas_mensais_userId_competencia_key" ON "aliquotas_mensais"("userId", "competencia");

-- AddForeignKey
ALTER TABLE "aliquotas_mensais" ADD CONSTRAINT "aliquotas_mensais_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

