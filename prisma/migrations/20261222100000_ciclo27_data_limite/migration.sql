-- CreateEnum
CREATE TYPE "ModoEnvioFull" AS ENUM ('COLETA', 'ENTREGA_PROPRIA');

-- CreateEnum
CREATE TYPE "SituacaoEnvioFull" AS ENUM ('A_AGENDAR', 'AGENDADO', 'A_CAMINHO', 'RECEBENDO', 'DISPONIVEL', 'CANCELADO');

-- CreateEnum
CREATE TYPE "SituacaoCompraPlanejada" AS ENUM ('A_COMPRAR', 'PEDIDO_FEITO', 'RECEBIDA', 'CANCELADA');

-- AlterTable
ALTER TABLE "comentarios_tarefa" ADD COLUMN     "agenteEquipe" TEXT;

-- AlterTable
ALTER TABLE "configuracoes_gerais" ADD COLUMN     "quadroReposicaoCriadoEm" TIMESTAMP(3),
ADD COLUMN     "quadroReposicaoId" TEXT,
ADD COLUMN     "reposicaoAgendaAprendida" INTEGER,
ADD COLUMN     "reposicaoCoberturaFullDias" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "reposicaoDiasAgenda" INTEGER NOT NULL DEFAULT 2,
ADD COLUMN     "reposicaoDiasDespacho" INTEGER[] DEFAULT ARRAY[1, 2, 3, 4, 5, 6]::INTEGER[],
ADD COLUMN     "reposicaoDiasFolga" INTEGER NOT NULL DEFAULT 2,
ADD COLUMN     "reposicaoDiasRecebimento" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "reposicaoDiasTransporte" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "reposicaoEnviosAprendidos" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "reposicaoModoEnvio" "ModoEnvioFull" NOT NULL DEFAULT 'COLETA',
ADD COLUMN     "reposicaoPrazosTravados" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "reposicaoTransitoAprendido" INTEGER;

-- AlterTable
ALTER TABLE "mercado_livre_accounts" ADD COLUMN     "recebimentosFullConferidosEm" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "envios_full" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "mercadoLivreAccountId" TEXT,
    "situacao" "SituacaoEnvioFull" NOT NULL DEFAULT 'A_AGENDAR',
    "rupturaPrevista" TEXT,
    "agendarAte" TEXT NOT NULL,
    "despacharAte" TEXT NOT NULL,
    "disponivelAte" TEXT NOT NULL,
    "dataAgendada" TEXT,
    "marcadoEm" TIMESTAMP(3),
    "dataDespacho" TEXT,
    "primeiroRecebimentoEm" TIMESTAMP(3),
    "ultimoRecebimentoEm" TIMESTAMP(3),
    "numeroEnvioMl" TEXT,
    "tarefaId" TEXT,
    "prazosUsados" JSONB NOT NULL,
    "alerta" JSONB,
    "perguntouDespachoEm" TIMESTAMP(3),
    "fechadoEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "envios_full_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "envios_full_itens" (
    "id" TEXT NOT NULL,
    "envioId" TEXT NOT NULL,
    "produtoId" TEXT NOT NULL,
    "inventoryId" TEXT,
    "quantidadePlanejada" INTEGER NOT NULL,
    "quantidadeRecebida" INTEGER NOT NULL DEFAULT 0,
    "saldoFullNoDespacho" INTEGER,
    "rupturaPrevista" TEXT,
    "agendarAte" TEXT,
    "itemChecklistId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "envios_full_itens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "envios_full_eventos" (
    "id" TEXT NOT NULL,
    "envioId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "autorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "envios_full_eventos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "compras_planejadas" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "fornecedorId" TEXT NOT NULL,
    "situacao" "SituacaoCompraPlanejada" NOT NULL DEFAULT 'A_COMPRAR',
    "comprarAte" TEXT NOT NULL,
    "pedidoCompraId" INTEGER,
    "pedidoBaseId" INTEGER NOT NULL DEFAULT 0,
    "tarefaId" TEXT,
    "itens" JSONB NOT NULL,
    "fechadaEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "compras_planejadas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "envios_full_tarefaId_key" ON "envios_full"("tarefaId");

-- CreateIndex
CREATE INDEX "envios_full_contaId_situacao_idx" ON "envios_full"("contaId", "situacao");

-- CreateIndex
CREATE UNIQUE INDEX "envios_full_contaId_numero_key" ON "envios_full"("contaId", "numero");

-- CreateIndex
CREATE INDEX "envios_full_itens_produtoId_idx" ON "envios_full_itens"("produtoId");

-- CreateIndex
CREATE UNIQUE INDEX "envios_full_itens_envioId_produtoId_key" ON "envios_full_itens"("envioId", "produtoId");

-- CreateIndex
CREATE INDEX "envios_full_eventos_envioId_createdAt_idx" ON "envios_full_eventos"("envioId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "compras_planejadas_tarefaId_key" ON "compras_planejadas"("tarefaId");

-- CreateIndex
CREATE INDEX "compras_planejadas_contaId_situacao_idx" ON "compras_planejadas"("contaId", "situacao");

-- CreateIndex
CREATE INDEX "compras_planejadas_contaId_fornecedorId_idx" ON "compras_planejadas"("contaId", "fornecedorId");

-- AddForeignKey
ALTER TABLE "envios_full" ADD CONSTRAINT "envios_full_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envios_full" ADD CONSTRAINT "envios_full_mercadoLivreAccountId_fkey" FOREIGN KEY ("mercadoLivreAccountId") REFERENCES "mercado_livre_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envios_full" ADD CONSTRAINT "envios_full_tarefaId_fkey" FOREIGN KEY ("tarefaId") REFERENCES "tarefas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envios_full_itens" ADD CONSTRAINT "envios_full_itens_envioId_fkey" FOREIGN KEY ("envioId") REFERENCES "envios_full"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envios_full_itens" ADD CONSTRAINT "envios_full_itens_produtoId_fkey" FOREIGN KEY ("produtoId") REFERENCES "Produto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envios_full_eventos" ADD CONSTRAINT "envios_full_eventos_envioId_fkey" FOREIGN KEY ("envioId") REFERENCES "envios_full"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compras_planejadas" ADD CONSTRAINT "compras_planejadas_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compras_planejadas" ADD CONSTRAINT "compras_planejadas_fornecedorId_fkey" FOREIGN KEY ("fornecedorId") REFERENCES "Fornecedor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compras_planejadas" ADD CONSTRAINT "compras_planejadas_tarefaId_fkey" FOREIGN KEY ("tarefaId") REFERENCES "tarefas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

