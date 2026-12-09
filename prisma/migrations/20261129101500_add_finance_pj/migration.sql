-- AlterTable
ALTER TABLE "finance_entries" ADD COLUMN "pj" TEXT;

-- Backfill PJ from linked Berangkas stock entries
UPDATE "finance_entries" fe
SET "pj" = COALESCE(sb."pj", sb."party")
FROM "stock_batches" sb
WHERE fe."source" = 'BERANGKAS_MASUK'
  AND fe."ref_id" = sb."id"
  AND fe."pj" IS NULL;

UPDATE "finance_entries" fe
SET "pj" = COALESCE(so."pj", so."party")
FROM "stock_outs" so
WHERE fe."source" = 'BERANGKAS_JUAL'
  AND fe."ref_id" = so."id"
  AND fe."pj" IS NULL;
