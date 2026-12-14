-- AlterEnum
ALTER TYPE "OrigemTarefa" ADD VALUE 'EQUIPE_IA';

-- AlterTable
ALTER TABLE "tarefas" ADD COLUMN     "agenteEquipe" TEXT;

