-- Jejak pemindahan kategori barang Berangkas agar tampil di Riwayat.

CREATE TABLE "stock_category_moves" (
  "id"            SERIAL NOT NULL,
  "item_id"       INTEGER NOT NULL,
  "from_category" TEXT NOT NULL,
  "to_category"   TEXT NOT NULL,
  "moved_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "note"          TEXT,
  CONSTRAINT "stock_category_moves_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "stock_category_moves_item_id_moved_at_idx" ON "stock_category_moves"("item_id", "moved_at");
CREATE INDEX "stock_category_moves_moved_at_idx" ON "stock_category_moves"("moved_at");

ALTER TABLE "stock_category_moves"
  ADD CONSTRAINT "stock_category_moves_item_id_fkey"
  FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
