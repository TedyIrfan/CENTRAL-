-- Ganti enum statis ItemCategory dengan tabel stock_categories agar kategori bisa dikelola dari UI.

CREATE TABLE "stock_categories" (
  "id"         SERIAL NOT NULL,
  "code"       TEXT NOT NULL,
  "label"      TEXT NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_categories_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "stock_categories_code_key" ON "stock_categories"("code");
CREATE UNIQUE INDEX "stock_categories_label_key" ON "stock_categories"("label");
CREATE INDEX "stock_categories_sort_order_idx" ON "stock_categories"("sort_order");

INSERT INTO "stock_categories" ("code", "label", "sort_order") VALUES
  ('BIBIT', 'Bibit', 1),
  ('OLAHAN', 'Olahan', 2),
  ('MENTAHAN', 'Mentahan', 3),
  ('SENJATA', 'Senjata', 4),
  ('AMMO', 'Ammo', 5),
  ('VEST', 'Vest', 6),
  ('BAHAN', 'Bahan crafting', 7),
  ('ALAT', 'Alat', 8),
  ('SPRAY', 'Spray', 9),
  ('MOLOTOV', 'Molotov', 10),
  ('PERLENGKAPAN', 'Perlengkapan', 11),
  ('LAINNYA', 'Lainnya', 12);

ALTER TABLE "items" ADD COLUMN "category_id" INTEGER;

UPDATE "items" AS i
SET "category_id" = c."id"
FROM "stock_categories" AS c
WHERE c."code" = i."category"::text;

ALTER TABLE "items" ALTER COLUMN "category_id" SET NOT NULL;

DROP INDEX IF EXISTS "items_category_idx";
ALTER TABLE "items" DROP COLUMN "category";
DROP TYPE "ItemCategory";

CREATE INDEX "items_category_id_idx" ON "items"("category_id");
ALTER TABLE "items"
  ADD CONSTRAINT "items_category_id_fkey"
  FOREIGN KEY ("category_id") REFERENCES "stock_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
