-- CreateEnum
CREATE TYPE "FinanceSource" AS ENUM ('MANUAL', 'BERANGKAS_MASUK', 'BERANGKAS_JUAL');

-- AlterTable
ALTER TABLE "finance_entries"
  ADD COLUMN "source" "FinanceSource" NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "ref_id" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "finance_entries_source_ref_id_key" ON "finance_entries"("source", "ref_id");
