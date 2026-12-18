-- AlterTable
ALTER TABLE "crafting_runs" ADD COLUMN "category_id" INTEGER;

-- AlterTable
ALTER TABLE "stock_outs" ADD COLUMN "crafting_category_id" INTEGER;

-- AlterTable
ALTER TABLE "crafting_costs" ADD COLUMN "stock_out_id" INTEGER;

-- CreateIndex
CREATE INDEX "crafting_runs_category_id_date_idx" ON "crafting_runs"("category_id", "date");

-- CreateIndex
CREATE INDEX "stock_outs_crafting_category_id_idx" ON "stock_outs"("crafting_category_id");

-- CreateIndex
CREATE INDEX "crafting_costs_stock_out_id_idx" ON "crafting_costs"("stock_out_id");

-- AddForeignKey
ALTER TABLE "crafting_runs" ADD CONSTRAINT "crafting_runs_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "crafting_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_outs" ADD CONSTRAINT "stock_outs_crafting_category_id_fkey" FOREIGN KEY ("crafting_category_id") REFERENCES "crafting_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crafting_costs" ADD CONSTRAINT "crafting_costs_stock_out_id_fkey" FOREIGN KEY ("stock_out_id") REFERENCES "stock_outs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill existing CraftingRun rows based on title keywords
UPDATE "crafting_runs"
SET "category_id" = (SELECT "id" FROM "crafting_categories" WHERE "name" = 'Ammo' LIMIT 1)
WHERE "category_id" IS NULL AND "title" ILIKE '%AMMO%';

UPDATE "crafting_runs"
SET "category_id" = (SELECT "id" FROM "crafting_categories" WHERE "name" = 'Vest Pulau' LIMIT 1)
WHERE "category_id" IS NULL AND "title" ILIKE '%VEST%';

UPDATE "crafting_runs"
SET "category_id" = (SELECT "id" FROM "crafting_categories" WHERE "name" = 'Perkakas' LIMIT 1)
WHERE "category_id" IS NULL AND ("title" ILIKE '%PERKAKAS%' OR "title" ILIKE '%P.BESAR%' OR "title" ILIKE '%P.KECIL%');
