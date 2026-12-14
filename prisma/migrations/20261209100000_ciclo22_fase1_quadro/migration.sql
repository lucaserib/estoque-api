-- CreateEnum
CREATE TYPE "StatusPedidoEntreAgentes" AS ENUM ('ABERTO', 'ACEITO', 'RESOLVIDO', 'PARA_PESSOA', 'RECUSADO');

-- CreateEnum
CREATE TYPE "FaixaTrabalhoEquipe" AS ENUM ('URGENTE', 'NORMAL', 'LOTE');

-- CreateEnum
CREATE TYPE "OrigemRotinaAgente" AS ENUM ('PADRAO', 'LOJA');

-- AlterTable
ALTER TABLE "propostas_equipe_ia" ADD COLUMN     "grupoId" TEXT;

-- CreateTable
CREATE TABLE "sinais_loja" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "origem" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "dados" JSONB NOT NULL DEFAULT '{}',
    "validoAte" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sinais_loja_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pedidos_entre_agentes" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "de" TEXT NOT NULL,
    "para" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "dados" JSONB NOT NULL,
    "motivo" TEXT NOT NULL,
    "profundidade" INTEGER NOT NULL DEFAULT 1,
    "chave" TEXT NOT NULL,
    "status" "StatusPedidoEntreAgentes" NOT NULL DEFAULT 'ABERTO',
    "trabalhoId" TEXT,
    "propostaId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pedidos_entre_agentes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rotinas_agente" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "agente" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "faixa" "FaixaTrabalhoEquipe" NOT NULL DEFAULT 'NORMAL',
    "urgente" BOOLEAN NOT NULL DEFAULT false,
    "dias" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "horaMin" INTEGER,
    "aCadaMin" INTEGER,
    "prioridade" INTEGER NOT NULL DEFAULT 0,
    "origem" "OrigemRotinaAgente" NOT NULL DEFAULT 'PADRAO',
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "proximaEm" TIMESTAMP(3) NOT NULL,
    "ultimaEm" TIMESTAMP(3),
    "gastoEstimadoMesCentavos" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rotinas_agente_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sinais_loja_contaId_tipo_validoAte_idx" ON "sinais_loja"("contaId", "tipo", "validoAte");

-- CreateIndex
CREATE UNIQUE INDEX "sinais_loja_contaId_chave_key" ON "sinais_loja"("contaId", "chave");

-- CreateIndex
CREATE INDEX "pedidos_entre_agentes_contaId_status_idx" ON "pedidos_entre_agentes"("contaId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "pedidos_entre_agentes_contaId_chave_key" ON "pedidos_entre_agentes"("contaId", "chave");

-- CreateIndex
CREATE INDEX "rotinas_agente_ativa_proximaEm_idx" ON "rotinas_agente"("ativa", "proximaEm");

-- CreateIndex
CREATE UNIQUE INDEX "rotinas_agente_contaId_agente_chave_key" ON "rotinas_agente"("contaId", "agente", "chave");

-- CreateIndex
CREATE INDEX "propostas_equipe_ia_contaId_grupoId_idx" ON "propostas_equipe_ia"("contaId", "grupoId");

