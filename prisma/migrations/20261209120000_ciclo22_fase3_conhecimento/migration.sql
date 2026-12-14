-- Extensões para a busca em português sem acento
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE OR REPLACE FUNCTION skubo_sem_acento(texto text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, texto) $$;

-- CreateEnum
CREATE TYPE "TipoPoliticaLoja" AS ENUM ('TROCA', 'GARANTIA', 'NOTA_FISCAL', 'HORARIO', 'ENVIO', 'OUTRA');

-- CreateEnum
CREATE TYPE "CamadaConhecimento" AS ENUM ('MEMORIA_LOJA', 'REGRA_ML', 'BASE_SKUBO');

-- CreateTable
CREATE TABLE "politicas_loja" (
    "id" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "tipo" "TipoPoliticaLoja" NOT NULL,
    "texto" TEXT NOT NULL,
    "autorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "politicas_loja_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documentos_conhecimento" (
    "id" TEXT NOT NULL,
    "contaId" TEXT,
    "camada" "CamadaConhecimento" NOT NULL,
    "origemTipo" TEXT NOT NULL,
    "origemId" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "validoAte" TIMESTAMP(3),
    "busca" tsvector GENERATED ALWAYS AS (to_tsvector('portuguese'::regconfig, skubo_sem_acento(coalesce("titulo", '') || ' ' || coalesce("texto", '')))) STORED,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "documentos_conhecimento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "politicas_loja_contaId_tipo_key" ON "politicas_loja"("contaId", "tipo");

-- CreateIndex
CREATE INDEX "documentos_conhecimento_contaId_camada_idx" ON "documentos_conhecimento"("contaId", "camada");

-- CreateIndex
CREATE UNIQUE INDEX "documentos_conhecimento_origemTipo_origemId_key" ON "documentos_conhecimento"("origemTipo", "origemId");


-- CreateIndex
CREATE INDEX "documentos_conhecimento_busca_idx" ON "documentos_conhecimento" USING GIN ("busca");

-- CreateIndex
CREATE INDEX "documentos_conhecimento_titulo_trgm_idx" ON "documentos_conhecimento" USING GIN (skubo_sem_acento("titulo") gin_trgm_ops);
