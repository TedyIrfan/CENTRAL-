-- Katalog barang + buku besar stok Berangkas (batch masuk & transaksi keluar).
-- Ditambahkan 18 Nov 2026. Tabel lama `vault_items` (unit per SN) tetap dipakai.

CREATE TYPE "ItemCategory" AS ENUM (
  'BIBIT', 'OLAHAN', 'MENTAHAN', 'SENJATA', 'AMMO', 'VEST',
  'BAHAN', 'ALAT', 'SPRAY', 'MOLOTOV', 'PERLENGKAPAN', 'LAINNYA'
);

CREATE TYPE "TrackMode" AS ENUM ('QTY', 'SERIAL');

CREATE TYPE "FundingSource" AS ENUM ('UANG_MAHLI', 'KAS_CT', 'BOS_TODY', 'FREE', 'LAINNYA');

CREATE TYPE "BatchOrigin" AS ENUM ('BELI', 'SETORAN', 'CRAFTING', 'RETUR', 'OPNAME', 'LAINNYA');

CREATE TYPE "OutKind" AS ENUM ('JUAL', 'DISTRIBUSI', 'WD', 'CRAFTING', 'HILANG', 'RUSAK', 'KOREKSI');

CREATE TABLE "items" (
  "id"         SERIAL NOT NULL,
  "name"       TEXT NOT NULL,
  "category"   "ItemCategory" NOT NULL DEFAULT 'LAINNYA',
  "unit"       TEXT NOT NULL DEFAULT 'PCS',
  "track_mode" "TrackMode" NOT NULL DEFAULT 'QTY',
  "min_stock"  INTEGER NOT NULL DEFAULT 0,
  "note"       TEXT,
  "active"     BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "items_name_key" ON "items"("name");
CREATE INDEX "items_category_idx" ON "items"("category");

CREATE TABLE "stock_batches" (
  "id"          SERIAL NOT NULL,
  "item_id"     INTEGER NOT NULL,
  "qty_in"      INTEGER NOT NULL,
  "qty_left"    INTEGER NOT NULL,
  "unit_cost"   INTEGER,
  "quality"     INTEGER,
  "funding"     "FundingSource" NOT NULL DEFAULT 'KAS_CT',
  "origin"      "BatchOrigin" NOT NULL DEFAULT 'BELI',
  "party"       TEXT,
  "pj"          TEXT,
  "received_at" TIMESTAMP(3) NOT NULL,
  "note"        TEXT,
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_batches_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "stock_batches_item_id_received_at_idx" ON "stock_batches"("item_id", "received_at");

CREATE TABLE "stock_outs" (
  "id"          SERIAL NOT NULL,
  "item_id"     INTEGER NOT NULL,
  "kind"        "OutKind" NOT NULL DEFAULT 'DISTRIBUSI',
  "qty"         INTEGER NOT NULL,
  "unit_value"  INTEGER,
  "party"       TEXT,
  "pj"          TEXT,
  "occurred_at" TIMESTAMP(3) NOT NULL,
  "note"        TEXT,
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_outs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "stock_outs_item_id_occurred_at_idx" ON "stock_outs"("item_id", "occurred_at");

ALTER TABLE "stock_batches"
  ADD CONSTRAINT "stock_batches_item_id_fkey"
  FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "stock_outs"
  ADD CONSTRAINT "stock_outs_item_id_fkey"
  FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
