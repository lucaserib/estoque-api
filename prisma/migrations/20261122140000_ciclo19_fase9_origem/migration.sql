-- CreateTable
CREATE TABLE "conferencias_mensais" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "contaCanalId" TEXT NOT NULL,
    "competencia" TEXT NOT NULL,
    "faturamentoMl" INTEGER NOT NULL,
    "faturamentoApp" INTEGER NOT NULL,
    "pedidosFaltando" INTEGER NOT NULL,
    "confere" BOOLEAN NOT NULL,
    "conferidaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conferencias_mensais_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "conferencias_mensais_userId_competencia_idx" ON "conferencias_mensais"("userId", "competencia");

-- CreateIndex
CREATE UNIQUE INDEX "conferencias_mensais_contaCanalId_competencia_key" ON "conferencias_mensais"("contaCanalId", "competencia");

-- AddForeignKey
ALTER TABLE "conferencias_mensais" ADD CONSTRAINT "conferencias_mensais_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

