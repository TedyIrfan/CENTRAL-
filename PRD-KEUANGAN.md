# PRD - Keuangan Central T

Status: **v1 terpasang & terisi data Oktober 2026** · 22 November 2026
Sumber acuan: spreadsheet `LAPORAN KEUANGAN CENTRAL-T 2026`, tab
`TOTAL PENGELUARAN DAN PENJUALAN OKTOBER 2026`.

---

## 1. Ringkasan

Keuangan sebelumnya dicatat di Google Sheets: pengeluaran, penjualan, kas/modal,
hutang, dan blok crafting terpisah. Modul ini memindahkannya ke satu buku besar
per transaksi. Semua total, laba, dan saldo **dihitung**, bukan diketik ulang.

> Satu baris = satu transaksi. Debit/kredit disimpan terpisah supaya sama
> persis dengan format sheet.

---

## 2. Keputusan desain

| # | Keputusan | Alasan |
|---|---|---|
| K1 | Dua kantong: `UANG_PUTIH` dan `UANG_MERAH` | Sheet memisahkan keduanya sejak awal |
| K2 | Jenis transaksi: `PENGELUARAN`, `PENJUALAN`, `KAS`, `HUTANG` | Hutang/event/minus tetap tercatat sebagai jenis sendiri |
| K3 | Debit & kredit disimpan terpisah | Pemetaan 1:1 dengan kolom sheet |
| K4 | Crafting jadi model sendiri (`CraftingRun` + biaya) | Laba per batch butuh HPP vs hasil jual |
| K5 | Tip/bonus dicatat sebagai `PENGELUARAN` kelompok `OPERASIONAL` | Contoh: "TIP TUAN EWOK" di tabel pengeluaran |
| K6 | Tanggal asli yang berupa rentang disimpan di `date_label` | Sheet menulis "04-05,07,09,..."; tanggal kanonik tetap satu |
| K7 | Qty non-angka ("170/100", "4/370") disimpan di `qty_text` | Tidak memaksa pecah angka gabungan |

---

## 3. Model data

```prisma
enum FinanceFund { UANG_PUTIH UANG_MERAH }
enum FinanceKind { PENGELUARAN PENJUALAN KAS HUTANG }

model FinanceEntry {
  id, fund, kind, date, dateLabel?, groupName?, itemName,
  qty?, qtyText?, unitPrice?, debit, credit, note?
}

model CraftingRun {
  id, fund, title, date, saleTotal, note?
  costs CraftingCost[]
}

model CraftingCost {
  id, runId, itemName, qty, unitPrice, amount
}
```

Migrasi: `prisma/migrations/20261122032223_add_finance_ledger`.

---

## 4. Aturan hitung

```
pengeluaran = Σ debit   (kind PENGELUARAN)
penjualan   = Σ kredit  (kind PENJUALAN)
kas         = Σ kredit − Σ debit (kind KAS)
hutang      = Σ debit   (kind HUTANG)

laba kotor  = penjualan − pengeluaran
laba bersih = laba kotor + kas − hutang

crafting: hpp = Σ biaya, laba = saleTotal − hpp
```

Semua dihitung per kantong dan digabung untuk total.

---

## 5. API

| Method & path | Fungsi |
|---|---|
| `GET /api/keuangan?month=YYYY-MM` | Ringkasan + transaksi + crafting satu bulan |
| `POST /api/keuangan/entries` | Catat transaksi |
| `PATCH/DELETE /api/keuangan/entries/[id]` | Ubah / hapus transaksi |
| `POST /api/keuangan/crafting` | Catat batch crafting + biaya |
| `PATCH/DELETE /api/keuangan/crafting/[id]` | Ubah / hapus crafting |

Bila `month` kosong, dipakai bulan dari transaksi terbaru.

---

## 6. Halaman `/keuangan`

- Pemilih bulan.
- Kartu **Uang Putih** dan **Uang Merah**: pengeluaran, penjualan, laba kotor,
  kas bersih, hutang, laba bersih.
- Strip **laba bersih gabungan**.
- Tabel transaksi: filter kantong, jenis, pencarian; edit & hapus.
- Panel **Crafting**: HPP, jual, laba, rincian biaya; edit & hapus.
- Modal **Catat transaksi** dan **Catat crafting**.

---

## 7. Impor Oktober 2026

Skrip: `scripts/import-keuangan.mjs` (membaca CSV export tab ringkasan).

```bash
node --env-file=.env scripts/import-keuangan.mjs <file.csv> --month=2026-10 --replace
```

Hasil: **69 transaksi** dan **4 batch crafting**. Verifikasi terhadap sheet:

| Pemeriksaan | Nilai |
|---|---:|
| Putih · pengeluaran | 27.461.416 |
| Putih · penjualan | 57.981.150 |
| Putih · kas | 30.500.000 |
| Putih · hutang | 44.156.170 |
| Merah · pengeluaran | 71.570.000 |
| Merah · penjualan | 37.900.000 |
| Merah · kas | 51.629.814 |
| Merah · hutang | 6.923.000 |
| Crafting · total biaya | 13.502.280 |
| Crafting · total jual | 34.378.000 |

Laba bersih: **Uang Putih 16.863.564**, **Uang Merah 11.036.814**,
gabungan **27.900.378** — sama dengan sheet.

---

## 8. Belum / berikutnya

1. Impor detail per item dari tab `PENGELUARAN OKTOBER` (bibit micin/kecubung
   terpisah, dsb.) — saat ini buku besar memakai tab ringkasan.
2. Integrasi otomatis dengan Berangkas: pembelian stok → PENGELUARAN, penjualan
   → PENJUALAN.
3. Laporan bulanan cetak/PDF dan grafik tren.
4. Bot Discord: `/kas`, rekap harian, alert saldo.
5. Impor bulan-bulan berikutnya dengan skrip yang sama.
