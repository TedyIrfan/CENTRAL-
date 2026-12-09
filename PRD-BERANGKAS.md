# PRD - Berangkas Central T (v2)

Status: **v2 terpasang & terisi data Oktober 2026** · 18 November 2026
Fokus: satu buku besar stok (batch masuk + transaksi keluar) yang menjadi sumber laporan harian
dan bulanan. Tab **Unit & SN** (v1) tetap ada untuk pencatatan senjata per nomor seri.

---

## 1. Ringkasan

Sebelumnya stok dicatat di dua spreadsheet: **harian** (per batch masuk, dengan harga, kesehatan,
SN, status) dan **bulanan** (rekap awal/masuk/keluar/akhir per barang). Keduanya diisi manual dan
harus dicocokkan — hasilnya 6 baris bulanan salah hitung dan 415 SN di sheet tidak pernah masuk app.

Berangkas v2 memindahkan keduanya ke satu tempat:

> **Stok = jumlah batch yang tersisa.** Laporan tidak diketik, tapi dihitung dari transaksi.

Setiap barang masuk disimpan sebagai **batch** (harga, kesehatan, sumber dana, asal, PJ). Setiap
barang keluar mengurangi batch tertua lebih dulu (FIFO). Stok, nilai, dan laporan bulanan/tahunan
diturunkan dari data itu.

---

## 2. Keputusan desain

| # | Keputusan | Alasan |
|---|---|---|
| B1 | Batch (lot) adalah unit dasar, bukan qty agregat | Harga per batch beda (bibit 200–250, olahan 2.200–3.000), sumber dana beda (`UANG MAHLI`, `BOS TODY`, `FREE`), dan sheet memang mencatat "sisa per batch" |
| B2 | Stok **tidak** disimpan sebagai kolom; selalu `Σ qty_left` | Tidak ada angka stok yang bisa basi |
| B3 | Keluar memakai FIFO | Meniru cara sheet menghabiskan batch lama lebih dulu, tanpa perlu memilih batch manual |
| B4 | Laporan bulanan memakai **saldo berjalan** lintas bulan | `awal` bulan N = `akhir` bulan N-1, dihitung dari seluruh riwayat |
| B5 | Nilai stok memakai harga rata-rata batch yang tercatat | Barang tanpa harga tidak dihitung (ditampilkan `—`) |
| B6 | Unit & SN tetap terpisah dari stok qty | 18 unit DA yang ada tidak digandakan; stok DA tetap dari batch |
| B7 | Nama barang dinormalisasi ke HURUF BESAR & unik | Menghentikan varian `AMMO.44 MAGNUM` vs `AMMO .44 MAGNUM` |

---

## 3. Model data

```prisma
enum ItemCategory { BIBIT OLAHAN MENTAHAN SENJATA AMMO VEST BAHAN ALAT SPRAY MOLOTOV PERLENGKAPAN LAINNYA }
enum TrackMode    { QTY SERIAL }
enum FundingSource{ UANG_MAHLI KAS_CT BOS_TODY FREE LAINNYA }
enum BatchOrigin  { BELI SETORAN CRAFTING RETUR OPNAME LAINNYA }
enum OutKind      { JUAL DISTRIBUSI WD CRAFTING HILANG RUSAK KOREKSI }

model Item {
  id, name @unique, category, unit, trackMode, minStock, note, active
}

model StockBatch {
  id, itemId, qtyIn, qtyLeft, unitCost?, quality?,
  funding, origin, party?, pj?, receivedAt, note?
}

model StockOut {
  id, itemId, kind, qty, unitValue?, party?, pj?, occurredAt, note?
}
```

Migrasi: `prisma/migrations/20261118210000_add_stock_ledger`.
Tabel lama `vault_items` tidak diubah.

---

## 4. Aturan hitung

- **Stok** = `SUM(stock_batches.qty_left)` per barang.
- **Nilai** = `SUM(qty_left × unit_cost)`; batch tanpa harga dianggap 0.
- **Status**: `HABIS` bila stok ≤ 0, `TIPIS` bila stok ≤ `min_stock`, selain itu `AMAN`.
- **Masuk**: buat batch baru (`qty_left = qty_in`).
- **Keluar**: validasi stok cukup, lalu kurangi `qty_left` batch tertua sampai jumlah terpenuhi
  (satu transaksi database).
- **Laporan bulanan**: `awal` = masuk sebelum bulan − keluar sebelum bulan; `masuk`/`keluar` dalam
  bulan; `akhir = awal + masuk − keluar`; `nilai` = akhir × harga rata-rata batch sampai akhir bulan.

---

## 5. API

| Method & path | Fungsi |
|---|---|
| `GET /api/stok` | Daftar stok + statistik (`search`, `category`) |
| `GET /api/stok/options` | Daftar barang ringkas untuk dropdown |
| `GET /api/stok/items` | Katalog (`search`) |
| `POST /api/stok/items` | Tambah barang |
| `PATCH/DELETE /api/stok/items/[id]` | Ubah / hapus (hanya bila belum ada transaksi) |
| `GET /api/stok/item/[id]` | Detail barang + batch + riwayat keluar |
| `GET /api/stok/riwayat` | Riwayat gabungan (`page`, `type`, `search`, `from`, `to`) |
| `POST /api/stok/masuk` | Catat barang masuk |
| `POST /api/stok/keluar` | Catat barang keluar (FIFO, tolak bila stok kurang) |
| `GET /api/stok/laporan?month=YYYY-MM` | Laporan bulanan (default: bulan transaksi terakhir) |
| `GET /api/stok/laporan?date=YYYY-MM-DD` | Laporan harian |

---

## 6. Halaman `/berangkas`

Sub-tab: **Stok · Catat · Riwayat · Laporan · Barang · Unit & SN**

- **Stok** — kartu nilai stok/jenis/tipis/habis, pencarian, filter kategori, tabel per kategori.
  Klik nama barang → modal batch & riwayat keluar.
- **Catat** — dua panel: *Barang masuk* (barang, jumlah, harga, tanggal; detail lain opsional) dan
  *Barang keluar* (barang, jumlah, jenis, tanggal). Setelah simpan, stok terbaru langsung tampil.
- **Riwayat** — semua masuk/keluar, filter jenis, rentang tanggal, pencarian, pagination.
- **Laporan** — bulanan (per kategori, awal/masuk/keluar/akhir/nilai) dan harian; tombol Cetak/PDF
  dengan CSS cetak khusus.
- **Barang** — katalog: kategori, satuan, stok minimum, mode lacak, aktif/nonaktif.
- **Unit & SN** — modul v1 (per unit senjata), tidak berubah.

---

## 7. Import data Oktober 2026

Sumber: spreadsheet bulanan `STOK GUDANG OKTOBER 2026` + harian (24 sheet) untuk harga satuan.
Skrip: `/.scratch/berangkas-data/import-oktober.py` → `import-oktober.sql`.

Hasil:

| Item | Jumlah |
|---|---|
| Barang katalog | 50 |
| Batch masuk | 147 (251.624 unit) |
| Transaksi keluar | 77 (82.944 unit) |
| Sisa stok | 168.680 unit |
| Barang punya harga | 25 / 50 |
| Selisih vs sheet lama | 3 barang |

Selisih yang **sengaja** berbeda dari sheet (sheet lama salah hitung):

| Barang | Sheet | Hitungan |
|---|---:|---:|
| DOUBLE ACTION | 85 | **87** (0+100−78 ditulis 20, seharusnya 22) |
| VEST KOTA | 1 | **11** (20+50−59 ditulis 1) |
| ALUMINIUM | 3.333 | **3.332** (2.362+1.157−187) |

Catatan: baris dengan nama barang kosong (sel gabungan) ikut dibaca dengan nama baris sebelumnya;
tanpa itu 3 barang lain (BIBIT KECUBUNG, MENTAHAN KECUBUNG, RUBBER) juga tampak selisih.

---

## 8. Belum / berikutnya

1. **Opname** — hitung fisik vs sistem, buat koreksi otomatis.
2. **Integrasi WD** — WD ambil memotong stok, kembali menambah batch `RETUR`, hilang → `HILANG`;
   barang WD dipilih dari katalog, bukan teks bebas.
3. **Import 415 SN** dari sheet harian ke Unit & SN (sekarang baru 18 unit).
4. **Import batch massal** — tempel banyak baris sekaligus (seperti kerja di sheet).
5. **Riwayat & audit** — siapa mengubah apa; `LOG_CHANNEL_ID` masih kosong.
6. **Bot Discord** — `/stok`, rekap harian otomatis, alert stok tipis.
7. **Harga historis** — 25 barang belum punya harga, jadi nilai stok belum lengkap.
