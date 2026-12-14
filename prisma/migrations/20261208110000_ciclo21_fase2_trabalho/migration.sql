-- CreateEnum
CREATE TYPE "NivelAgente" AS ENUM ('OBSERVA', 'SUGERE', 'FAZ_COM_LIMITE');

-- CreateEnum
CREATE TYPE "OrigemTrabalhoEquipe" AS ENUM ('AVISO_ML', 'ROTINA', 'ORDEM', 'SISTEMA');

-- CreateEnum
CREATE TYPE "StatusTrabalhoEquipe" AS ENUM ('NA_FILA', 'EM_ANDAMENTO', 'ESPERANDO_PESSOA', 'CONCLUIDO', 'FALHOU', 'CANCELADO');

-- CreateEnum
CREATE TYPE "StatusPropostaEquipe" AS ENUM ('ABERTA', 'APROVADA', 'AJUSTADA', 'RECUSADA', 'EXPIRADA', 'EXECUTADA', 'SIMULADA', 'DESFEITA', 'FALHOU');

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'EQUIPE_IA';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "RecursoIa" ADD VALUE 'EQUIPE_RESPOSTA';
ALTER TYPE "RecursoIa" ADD VALUE 'EQUIPE_CONFERENCIA';
ALTER TYPE "RecursoIa" ADD VALUE 'EQUIPE_ORDEM';
ALTER TYPE "RecursoIa" ADD VALUE 'EQUIPE_RESUMO';
ALTER TYPE "RecursoIa" ADD VALUE 'EQUIPE_EXPLICACAO';

-- CreateTable
CREATE TABLE "configuracao_plataforma_equipe_ia" (
    "id" TEXT NOT NULL DEFAULT 'global',
    "ligada" BOOLEAN NOT NULL DEFAULT true,
    "liberarTodas" BOOLEAN NOT NULL DEFAULT false,
    "contasLiberadas" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "agentes" JSONB NOT NULL DEFAULT '{}',
    "atualizadaPor" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "configuracao_plataforma_equipe_ia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "configuracoes_equipe_ia" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "ligada" BOOLEAN NOT NULL DEFAULT false,
    "pausada" BOOLEAN NOT NULL DEFAULT false,
    "ambiente" TEXT NOT NULL DEFAULT 'DIA',
    "nomes" JSONB NOT NULL DEFAULT '{}',
    "tom" TEXT NOT NULL DEFAULT 'ACOLHEDOR',
    "margemMinima" DOUBLE PRECISION,
    "silencioInicioMin" INTEGER,
    "silencioFimMin" INTEGER,
    "avisarUsuarioIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "regrasLoja" TEXT,
    "modelosResposta" JSONB NOT NULL DEFAULT '[]',
    "enviarAudioDireto" BOOLEAN NOT NULL DEFAULT false,
    "avisoDitadoVistoEm" TIMESTAMP(3),
    "termosVersao" TEXT,
    "termosAceitosPor" TEXT,
    "termosAceitosEm" TIMESTAMP(3),
    "primeiraVisitaEm" TIMESTAMP(3),
    "tetoMicroManual" BIGINT,
    "pausadaPeloAdminEm" TIMESTAMP(3),
    "pausadaPeloAdminMotivo" TEXT,
    "ultimoResumoEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "configuracoes_equipe_ia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agentes_loja" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "agente" TEXT NOT NULL,
    "ligado" BOOLEAN NOT NULL DEFAULT false,
    "nivel" "NivelAgente" NOT NULL DEFAULT 'SUGERE',
    "limites" JSONB NOT NULL DEFAULT '{}',
    "nivelMaximoLiberado" "NivelAgente" NOT NULL DEFAULT 'SUGERE',
    "aprovadosTotal" INTEGER NOT NULL DEFAULT 0,
    "aprovadosSemMudanca" INTEGER NOT NULL DEFAULT 0,
    "aprovadosSeguidos" INTEGER NOT NULL DEFAULT 0,
    "recusadosSeguidos" INTEGER NOT NULL DEFAULT 0,
    "correcoesDeFato" TIMESTAMP(3)[] DEFAULT ARRAY[]::TIMESTAMP(3)[],
    "ofertaNivelEm" TIMESTAMP(3),
    "ligadoEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agentes_loja_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trabalhos_equipe_ia" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "agente" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "origem" "OrigemTrabalhoEquipe" NOT NULL,
    "chaveIdempotencia" TEXT NOT NULL,
    "referenciaTipo" TEXT,
    "referenciaId" TEXT,
    "titulo" TEXT NOT NULL,
    "instrucao" TEXT,
    "status" "StatusTrabalhoEquipe" NOT NULL DEFAULT 'NA_FILA',
    "prioridade" INTEGER NOT NULL DEFAULT 0,
    "prazoEm" TIMESTAMP(3),
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "travadoAte" TIMESTAMP(3),
    "proximaTentativaEm" TIMESTAMP(3),
    "creditosReservados" INTEGER NOT NULL DEFAULT 0,
    "creditosGastos" INTEGER NOT NULL DEFAULT 0,
    "erro" TEXT,
    "autorId" TEXT,
    "ordemId" TEXT,
    "iniciadoEm" TIMESTAMP(3),
    "concluidoEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trabalhos_equipe_ia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "propostas_equipe_ia" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "trabalhoId" TEXT NOT NULL,
    "agente" TEXT NOT NULL,
    "tipoAcao" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "antes" JSONB,
    "depois" JSONB NOT NULL,
    "memoria" JSONB,
    "motivo" TEXT NOT NULL,
    "risco" TEXT,
    "referenciaTipo" TEXT,
    "referenciaId" TEXT,
    "expiraEm" TIMESTAMP(3),
    "status" "StatusPropostaEquipe" NOT NULL DEFAULT 'ABERTA',
    "decididaPorId" TEXT,
    "decididaEm" TIMESTAMP(3),
    "motivoRecusa" TEXT,
    "valorAjustado" JSONB,
    "versaoPrompt" TEXT,
    "modelo" TEXT,
    "executadaEm" TIMESTAMP(3),
    "desfazerAte" TIMESTAMP(3),
    "desfeitaEm" TIMESTAMP(3),
    "erro" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "propostas_equipe_ia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "eventos_equipe_ia" (
    "id" BIGSERIAL NOT NULL,
    "contaId" TEXT NOT NULL,
    "agente" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "trabalhoId" TEXT,
    "propostaId" TEXT,
    "dados" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "eventos_equipe_ia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aprendizados_loja" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "agente" TEXT NOT NULL,
    "regra" TEXT NOT NULL,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "autorId" TEXT,
    "origemPropostaId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "aprendizados_loja_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "perguntas_ml" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "mercadoLivreAccountId" TEXT NOT NULL,
    "mlQuestionId" TEXT NOT NULL,
    "mlItemId" TEXT NOT NULL,
    "compradorId" TEXT,
    "texto" TEXT,
    "status" TEXT NOT NULL,
    "criadaNoMlEm" TIMESTAMP(3) NOT NULL,
    "respondidaEm" TIMESTAMP(3),
    "resposta" TEXT,
    "respondidaPeloSkubo" BOOLEAN NOT NULL DEFAULT false,
    "textoApagarEm" TIMESTAMP(3) NOT NULL,
    "trabalhoId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "perguntas_ml_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversas_ml" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "mercadoLivreAccountId" TEXT NOT NULL,
    "packId" TEXT NOT NULL,
    "pedidoId" TEXT,
    "compradorId" TEXT,
    "ultimaMensagem" TEXT,
    "ultimaMensagemEm" TIMESTAMP(3),
    "ultimaDoComprador" BOOLEAN NOT NULL DEFAULT false,
    "ultimaMensagemId" TEXT,
    "bloqueada" BOOLEAN NOT NULL DEFAULT false,
    "motivoBloqueio" TEXT,
    "textoApagarEm" TIMESTAMP(3) NOT NULL,
    "trabalhoId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conversas_ml_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reclamacoes_ml" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "mercadoLivreAccountId" TEXT NOT NULL,
    "claimId" TEXT NOT NULL,
    "pedidoId" TEXT,
    "status" TEXT NOT NULL,
    "motivo" TEXT,
    "prazoEm" TIMESTAMP(3),
    "dados" JSONB,
    "textoApagarEm" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reclamacoes_ml_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "configuracoes_equipe_ia_contaId_key" ON "configuracoes_equipe_ia"("contaId");

-- CreateIndex
CREATE UNIQUE INDEX "agentes_loja_contaId_agente_key" ON "agentes_loja"("contaId", "agente");

-- CreateIndex
CREATE INDEX "trabalhos_equipe_ia_status_proximaTentativaEm_idx" ON "trabalhos_equipe_ia"("status", "proximaTentativaEm");

-- CreateIndex
CREATE INDEX "trabalhos_equipe_ia_contaId_status_idx" ON "trabalhos_equipe_ia"("contaId", "status");

-- CreateIndex
CREATE INDEX "trabalhos_equipe_ia_contaId_createdAt_idx" ON "trabalhos_equipe_ia"("contaId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "trabalhos_equipe_ia_contaId_chaveIdempotencia_key" ON "trabalhos_equipe_ia"("contaId", "chaveIdempotencia");

-- CreateIndex
CREATE INDEX "propostas_equipe_ia_contaId_status_expiraEm_idx" ON "propostas_equipe_ia"("contaId", "status", "expiraEm");

-- CreateIndex
CREATE INDEX "propostas_equipe_ia_trabalhoId_idx" ON "propostas_equipe_ia"("trabalhoId");

-- CreateIndex
CREATE INDEX "eventos_equipe_ia_contaId_id_idx" ON "eventos_equipe_ia"("contaId", "id");

-- CreateIndex
CREATE INDEX "eventos_equipe_ia_createdAt_idx" ON "eventos_equipe_ia"("createdAt");

-- CreateIndex
CREATE INDEX "aprendizados_loja_contaId_agente_ativa_idx" ON "aprendizados_loja"("contaId", "agente", "ativa");

-- CreateIndex
CREATE INDEX "perguntas_ml_contaId_status_idx" ON "perguntas_ml"("contaId", "status");

-- CreateIndex
CREATE INDEX "perguntas_ml_contaId_mlItemId_idx" ON "perguntas_ml"("contaId", "mlItemId");

-- CreateIndex
CREATE INDEX "perguntas_ml_textoApagarEm_idx" ON "perguntas_ml"("textoApagarEm");

-- CreateIndex
CREATE UNIQUE INDEX "perguntas_ml_mercadoLivreAccountId_mlQuestionId_key" ON "perguntas_ml"("mercadoLivreAccountId", "mlQuestionId");

-- CreateIndex
CREATE INDEX "conversas_ml_contaId_ultimaMensagemEm_idx" ON "conversas_ml"("contaId", "ultimaMensagemEm");

-- CreateIndex
CREATE INDEX "conversas_ml_textoApagarEm_idx" ON "conversas_ml"("textoApagarEm");

-- CreateIndex
CREATE UNIQUE INDEX "conversas_ml_mercadoLivreAccountId_packId_key" ON "conversas_ml"("mercadoLivreAccountId", "packId");

-- CreateIndex
CREATE INDEX "reclamacoes_ml_contaId_prazoEm_idx" ON "reclamacoes_ml"("contaId", "prazoEm");

-- CreateIndex
CREATE UNIQUE INDEX "reclamacoes_ml_mercadoLivreAccountId_claimId_key" ON "reclamacoes_ml"("mercadoLivreAccountId", "claimId");

