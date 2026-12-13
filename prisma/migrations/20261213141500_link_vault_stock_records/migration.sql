-- AlterTable
ALTER TABLE "vault_items" ADD COLUMN "batch_id" INTEGER;
ALTER TABLE "vault_items" ADD COLUMN "out_id" INTEGER;

-- CreateIndex
CREATE INDEX "vault_items_batch_id_idx" ON "vault_items"("batch_id");

-- CreateIndex
CREATE INDEX "vault_items_out_id_idx" ON "vault_items"("out_id");

-- AddForeignKey
ALTER TABLE "vault_items" ADD CONSTRAINT "vault_items_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "stock_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vault_items" ADD CONSTRAINT "vault_items_out_id_fkey" FOREIGN KEY ("out_id") REFERENCES "stock_outs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
