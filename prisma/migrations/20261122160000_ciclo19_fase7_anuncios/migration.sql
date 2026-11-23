-- AlterTable
ALTER TABLE "configuracoes_gerais" ADD COLUMN     "regrasAnuncios" JSONB;

-- AlterTable
ALTER TABLE "gastos_ads_canal" ADD COLUMN     "unidadesOrganicas" INTEGER,
ADD COLUMN     "valorDireto" INTEGER,
ADD COLUMN     "valorIndireto" INTEGER,
ADD COLUMN     "vendasDiretas" INTEGER,
ADD COLUMN     "vendasIndiretas" INTEGER;

-- CreateTable
CREATE TABLE "campanhas_ads" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "contaCanalId" TEXT NOT NULL,
    "idExterno" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "strategy" TEXT,
    "roasAlvo" DOUBLE PRECISION,
    "acosAlvo" DOUBLE PRECISION,
    "orcamento" INTEGER,
    "orcamentoAutomatico" BOOLEAN NOT NULL DEFAULT false,
    "atualizadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campanhas_ads_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "campanhas_ads_userId_idx" ON "campanhas_ads"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "campanhas_ads_contaCanalId_idExterno_key" ON "campanhas_ads"("contaCanalId", "idExterno");

-- AddForeignKey
ALTER TABLE "campanhas_ads" ADD CONSTRAINT "campanhas_ads_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

