-- Tambah pengaturan durab / non-durab pada kategori berangkas
ALTER TABLE "stock_categories" ADD COLUMN "has_durab" BOOLEAN NOT NULL DEFAULT false;

-- Backfill kategori lama yang sebelumnya memakai format durab
UPDATE "stock_categories"
SET "has_durab" = true
WHERE UPPER("code") IN ('BIBIT', 'OLAHAN', 'MENTAHAN', 'ZAT_KIMIA', 'SENJATA')
   OR UPPER("label") LIKE '%ZAT KIMIA%'
   OR UPPER("label") LIKE '%OLAHAN%'
   OR UPPER("label") LIKE '%MENTAHAN%'
   OR UPPER("label") LIKE '%BIBIT%';

-- Tambah kolom nama setor (deposited_by) pada barang masuk & unit brankas
ALTER TABLE "stock_batches" ADD COLUMN "deposited_by" TEXT;
ALTER TABLE "vault_items" ADD COLUMN "deposited_by" TEXT;
