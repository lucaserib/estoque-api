-- CreateEnum
CREATE TYPE "OrigemFreteComprador" AS ENUM ('CUSTOS_ENVIO', 'PEDIDO_FRETE', 'PEDIDO_DIFERENCA', 'PAGAMENTO', 'DESCONHECIDO');

-- DropIndex
DROP INDEX "cobrancas_pagamento_vendaId_pagamentoExternoId_nome_key";

-- AlterTable
ALTER TABLE "cobrancas_pagamento" ADD COLUMN     "classe" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "origem" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "vendas_canal" ADD COLUMN     "freteDiferencaPagamento" INTEGER,
ADD COLUMN     "freteOrigemComprador" "OrigemFreteComprador" NOT NULL DEFAULT 'DESCONHECIDO',
ADD COLUMN     "outrasTarifasMl" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "subsidioFreteMl" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "cobrancas_pagamento_vendaId_pagamentoExternoId_nome_origem_key" ON "cobrancas_pagamento"("vendaId", "pagamentoExternoId", "nome", "origem");

