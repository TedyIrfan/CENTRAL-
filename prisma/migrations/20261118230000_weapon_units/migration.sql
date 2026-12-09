-- Unit senjata per SN: status baru + kaitan ke katalog barang.
-- Menggantikan enum VaultStatus (SIAP/DIPINJAM/HILANG/RUSAK).

CREATE TYPE "WeaponStatus" AS ENUM (
  'TERSEDIA', 'DIALOKASIKAN', 'DIPINJAM', 'JAMINAN', 'TERJUAL', 'HILANG', 'RUSAK'
);

ALTER TABLE "vault_items" ADD COLUMN "item_id" INTEGER;
ALTER TABLE "vault_items" ADD COLUMN "holder" TEXT;
ALTER TABLE "vault_items" ADD COLUMN "acquired_at" TIMESTAMP(3);
ALTER TABLE "vault_items" ADD COLUMN "unit_cost" INTEGER;
ALTER TABLE "vault_items" ADD COLUMN "status_new" "WeaponStatus" NOT NULL DEFAULT 'TERSEDIA';

UPDATE "vault_items"
SET "status_new" = CASE "status"::text
  WHEN 'SIAP' THEN 'TERSEDIA'::"WeaponStatus"
  WHEN 'DIPINJAM' THEN 'DIPINJAM'::"WeaponStatus"
  WHEN 'HILANG' THEN 'HILANG'::"WeaponStatus"
  WHEN 'RUSAK' THEN 'RUSAK'::"WeaponStatus"
  ELSE 'TERSEDIA'::"WeaponStatus"
END;

DROP INDEX IF EXISTS "vault_items_status_idx";
ALTER TABLE "vault_items" DROP COLUMN "status";
ALTER TABLE "vault_items" RENAME COLUMN "status_new" TO "status";
DROP TYPE "VaultStatus";

CREATE INDEX "vault_items_status_idx" ON "vault_items"("status");
CREATE INDEX "vault_items_item_id_idx" ON "vault_items"("item_id");

ALTER TABLE "vault_items"
  ADD CONSTRAINT "vault_items_item_id_fkey"
  FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
