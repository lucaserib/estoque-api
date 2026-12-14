-- CreateEnum
CREATE TYPE "TipoPassoRastro" AS ENUM ('SINAL', 'CONTEXTO', 'BUSCA', 'CHAMADA', 'FERRAMENTA', 'CONFERENCIA', 'PROPOSTA', 'EXECUCAO', 'PEDIDO');

-- AlterTable
ALTER TABLE "configuracao_plataforma_equipe_ia" ADD COLUMN     "vazao" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "trabalhos_equipe_ia" ADD COLUMN     "faixa" "FaixaTrabalhoEquipe" NOT NULL DEFAULT 'NORMAL';

-- CreateTable
CREATE TABLE "baldes_vazao" (
    "chave" TEXT NOT NULL,
    "janela" BIGINT NOT NULL,
    "usados" INTEGER NOT NULL,

    CONSTRAINT "baldes_vazao_pkey" PRIMARY KEY ("chave")
);

-- CreateTable
CREATE TABLE "passos_rastro" (
    "id" BIGSERIAL NOT NULL,
    "trabalhoId" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "tipo" "TipoPassoRastro" NOT NULL,
    "inicio" TIMESTAMP(3) NOT NULL,
    "duracaoMs" INTEGER NOT NULL,
    "tokensEntrada" INTEGER NOT NULL DEFAULT 0,
    "tokensSaida" INTEGER NOT NULL DEFAULT 0,
    "tokensCacheLeitura" INTEGER NOT NULL DEFAULT 0,
    "custoMicro" BIGINT NOT NULL DEFAULT 0,
    "ok" BOOLEAN NOT NULL,
    "resumo" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "passos_rastro_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resumos_diarios_equipe" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "dia" TEXT NOT NULL,
    "agente" TEXT NOT NULL,
    "trabalhos" INTEGER NOT NULL DEFAULT 0,
    "propostas" INTEGER NOT NULL DEFAULT 0,
    "aprovadas" INTEGER NOT NULL DEFAULT 0,
    "aprovadasSemEdicao" INTEGER NOT NULL DEFAULT 0,
    "perguntasRespondidas" INTEGER NOT NULL DEFAULT 0,
    "mensagensRespondidas" INTEGER NOT NULL DEFAULT 0,
    "ordens" INTEGER NOT NULL DEFAULT 0,
    "decisoes" INTEGER NOT NULL DEFAULT 0,
    "medianaRespostaSeg" INTEGER,
    "medianaPropostaSeg" INTEGER,
    "p95PropostaSeg" INTEGER,
    "custoMicro" BIGINT NOT NULL DEFAULT 0,
    "tokensEntrada" INTEGER NOT NULL DEFAULT 0,
    "tokensCacheLeitura" INTEGER NOT NULL DEFAULT 0,
    "tokensCacheEscrita" INTEGER NOT NULL DEFAULT 0,
    "valorProtegidoCentavos" INTEGER,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "resumos_diarios_equipe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alertas_plataforma" (
    "id" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "valor" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvidoEm" TIMESTAMP(3),

    CONSTRAINT "alertas_plataforma_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "passos_rastro_trabalhoId_idx" ON "passos_rastro"("trabalhoId");

-- CreateIndex
CREATE INDEX "passos_rastro_createdAt_idx" ON "passos_rastro"("createdAt");

-- CreateIndex
CREATE INDEX "resumos_diarios_equipe_dia_idx" ON "resumos_diarios_equipe"("dia");

-- CreateIndex
CREATE UNIQUE INDEX "resumos_diarios_equipe_contaId_dia_agente_key" ON "resumos_diarios_equipe"("contaId", "dia", "agente");

-- CreateIndex
CREATE UNIQUE INDEX "alertas_plataforma_chave_key" ON "alertas_plataforma"("chave");

-- CreateIndex
CREATE INDEX "alertas_plataforma_resolvidoEm_createdAt_idx" ON "alertas_plataforma"("resolvidoEm", "createdAt");

-- CreateIndex
CREATE INDEX "trabalhos_equipe_ia_status_faixa_proximaTentativaEm_idx" ON "trabalhos_equipe_ia"("status", "faixa", "proximaTentativaEm");

