# Kategori Crafting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Hapus tombol tambah Crafting dan tampilkan tiga kategori permanen di Keuangan.

**Architecture:** Simpan kategori di tabel tersendiri. Kirim daftar terurut bersama laporan Keuangan di luar filter tanggal.

**Tech Stack:** Next.js, Prisma, PostgreSQL.

**Spec:** [Rancangan](../specs/2026-12-17-kategori-crafting-design.md)

## Global Constraints

Jangan ubah Berangkas atau memetakan batch lama. Pertahankan fungsi edit dan hapus.

## Review Focus

Seed ulang, urutan kategori, periode kosong, riwayat batch, dan tombol tambah Transaksi.

### Task 1: Katalog dan tampilan

**Interface:** `FinanceOverview.craftingCategories: string[]`.

- [x] Uji sebelum perubahan di /keuangan dan database lokal. Tombol Crafting masih ada dan daftar kategori belum tersedia.
- [x] Tambah model CraftingCategory di `prisma/schema.prisma` dan tabel `crafting_categories` lewat `prisma/migrations/20261217090000_crafting_categories/migration.sql`. Gunakan nama unik dan sortOrder.
- [x] Tambahkan seed di `prisma/seed.mjs` dengan skipDuplicates. Jalankan migrasi dan seed dua kali. Periksa `assert.deepEqual(names, ["Ammo", "Vest Pulau", "Perkakas"])` dan pastikan jumlah batch tetap tujuh.
- [x] Tambahkan daftar nama di `src/lib/keuangan-overview.ts` dan `src/lib/types.ts`. Di `src/app/keuangan/page.tsx`, ganti tombol tambah Crafting dengan daftar kategori dan sesuaikan pesan periode kosong.
- [x] Jalankan `npx tsc --noEmit` dan ESLint untuk berkas yang diubah. Periksa urutan kategori di browser, tombol Transaksi, ketiadaan tombol tambah Crafting, dan fungsi edit pada periode berisi batch.
- [x] Periksa diff dan commit hanya perubahan terkait.
