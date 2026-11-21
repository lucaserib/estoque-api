-- CreateEnum
CREATE TYPE "OrigemSessaoAgente" AS ENUM ('AUTOMATICA', 'BOLHA', 'BOTAO_TELA', 'ADMIN');

-- CreateEnum
CREATE TYPE "AutorMensagemAgente" AS ENUM ('AGENTE', 'CLIENTE', 'SISTEMA');

-- CreateEnum
CREATE TYPE "TipoMensagemAgente" AS ENUM ('TEXTO', 'PERGUNTA', 'CONFIRMACAO', 'RESULTADO', 'AJUDA');

-- CreateEnum
CREATE TYPE "CanalMensagemAgente" AS ENUM ('BOTAO', 'TEXTO', 'AUDIO', 'FORMULARIO');

-- CreateEnum
CREATE TYPE "InterpretacaoAgente" AS ENUM ('BOTAO', 'FORMULARIO', 'REGRA', 'MODELO');

-- CreateEnum
CREATE TYPE "StatusAlteracaoAgente" AS ENUM ('PROPOSTA', 'APLICADA', 'DESCARTADA', 'DESFEITA');

-- CreateTable
CREATE TABLE "sessoes_agente" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "origem" "OrigemSessaoAgente" NOT NULL,
    "iniciadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ultimaAtividadeEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "concluidaEm" TIMESTAMP(3),
    "percentualInicial" INTEGER NOT NULL,
    "percentualFinal" INTEGER,
    "memoria" JSONB,

    CONSTRAINT "sessoes_agente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mensagens_agente" (
    "id" TEXT NOT NULL,
    "sessaoId" TEXT NOT NULL,
    "autor" "AutorMensagemAgente" NOT NULL,
    "tipo" "TipoMensagemAgente" NOT NULL,
    "conteudo" TEXT NOT NULL,
    "dados" JSONB,
    "canal" "CanalMensagemAgente",
    "perguntaChave" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mensagens_agente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alteracoes_agente" (
    "id" TEXT NOT NULL,
    "sessaoId" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "propostaId" TEXT NOT NULL,
    "perguntaChave" TEXT NOT NULL,
    "tipoPergunta" TEXT NOT NULL,
    "operacao" JSONB NOT NULL,
    "campos" JSONB NOT NULL,
    "alvoTipo" TEXT NOT NULL,
    "alvoId" TEXT,
    "antes" JSONB NOT NULL,
    "depois" JSONB NOT NULL,
    "substitui" BOOLEAN NOT NULL DEFAULT false,
    "avisos" JSONB,
    "interpretadoPor" "InterpretacaoAgente" NOT NULL,
    "confianca" DOUBLE PRECISION NOT NULL,
    "versaoPrompt" TEXT,
    "textoCliente" TEXT,
    "status" "StatusAlteracaoAgente" NOT NULL DEFAULT 'PROPOSTA',
    "erro" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aplicadaEm" TIMESTAMP(3),
    "desfeitaEm" TIMESTAMP(3),
    "desfeitaPor" TEXT,

    CONSTRAINT "alteracoes_agente_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sessoes_agente_contaId_iniciadaEm_idx" ON "sessoes_agente"("contaId", "iniciadaEm");

-- CreateIndex
CREATE INDEX "sessoes_agente_userId_ultimaAtividadeEm_idx" ON "sessoes_agente"("userId", "ultimaAtividadeEm");

-- CreateIndex
CREATE INDEX "mensagens_agente_sessaoId_createdAt_idx" ON "mensagens_agente"("sessaoId", "createdAt");

-- CreateIndex
CREATE INDEX "mensagens_agente_createdAt_idx" ON "mensagens_agente"("createdAt");

-- CreateIndex
CREATE INDEX "alteracoes_agente_contaId_status_idx" ON "alteracoes_agente"("contaId", "status");

-- CreateIndex
CREATE INDEX "alteracoes_agente_propostaId_idx" ON "alteracoes_agente"("propostaId");

-- CreateIndex
CREATE INDEX "alteracoes_agente_sessaoId_idx" ON "alteracoes_agente"("sessaoId");

-- CreateIndex
CREATE INDEX "alteracoes_agente_createdAt_idx" ON "alteracoes_agente"("createdAt");

-- AddForeignKey
ALTER TABLE "sessoes_agente" ADD CONSTRAINT "sessoes_agente_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessoes_agente" ADD CONSTRAINT "sessoes_agente_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mensagens_agente" ADD CONSTRAINT "mensagens_agente_sessaoId_fkey" FOREIGN KEY ("sessaoId") REFERENCES "sessoes_agente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alteracoes_agente" ADD CONSTRAINT "alteracoes_agente_sessaoId_fkey" FOREIGN KEY ("sessaoId") REFERENCES "sessoes_agente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alteracoes_agente" ADD CONSTRAINT "alteracoes_agente_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

