-- AlterTable
ALTER TABLE "PedidoCompra" ADD COLUMN     "desconto" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "freteCompra" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "icmsSt" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "ipi" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "outrasDespesas" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "seguro" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "PedidoProduto" ADD COLUMN     "custoUnitarioEfetivo" INTEGER;

-- AlterTable
ALTER TABLE "Produto" ADD COLUMN     "precoBling" INTEGER;

