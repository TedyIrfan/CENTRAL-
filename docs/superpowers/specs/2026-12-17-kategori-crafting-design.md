# Kategori Crafting di Keuangan

Keuangan menampilkan daftar kategori Crafting dari database tanpa tombol tambah
batch. Urutan awalnya Ammo, Vest Pulau, lalu Perkakas. Daftar tetap terlihat
ketika periode yang dipilih belum memiliki batch.

## Pendekatan

Pilihan yang disetujui adalah menyimpan kategori Crafting tersendiri dan
menunda pemetaan Berangkas. Menghapus tombol saja belum menyediakan kategori.
Menghubungkan stok sekarang memerlukan aturan pemetaan yang belum ditentukan.

## Batas perubahan

Seed bisa dijalankan berulang tanpa duplikasi. Tujuh batch lama tetap dapat
dilihat dan diedit tanpa diberi kategori secara otomatis. Stok, transaksi,
dan kategori Berangkas tidak berubah.
