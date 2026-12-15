// Impor penuh data Berangkas & Keuangan Desember 2026 dari prisma/desember-2026-data.json.
//
// Pemakaian:
//   node scripts/import-desember-2026.mjs          # dry-run (tidak mengubah database)
//   node scripts/import-desember-2026.mjs --apply  # ganti data transaksi Berangkas+Keuangan dengan Desember 2026
//
// Aman untuk tabel lain:
// - TIDAK menyentuh users, positions, members, member_audits, wd_records, activities, activity_participants.
// - TIDAK menghapus 17 kategori kustom (stock_categories) maupun penempatan kategori item yang sudah ada.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pkg from "@prisma/client";

const { PrismaClient } = pkg;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = path.resolve(__dirname, "../prisma/desember-2026-data.json");
const apply = process.argv.includes("--apply");

// Alias nama item di JSON -> nama item yang sudah dipakai di database produksi / Excel
const DB_ITEM_ALIASES = {
  "MINI SMG": ["MINI MSG", "MINI SMG"],
  "AMMO MUSKET": ["MUSKET AMMO", "AMMO MUSKET"],
};

const FALLBACK_CATEGORIES = [
  { code: "BIBIT", label: "Bibit", sortOrder: 1 },
  { code: "OLAHAN", label: "Olahan", sortOrder: 2 },
  { code: "MENTAHAN", label: "Mentahan", sortOrder: 3 },
  { code: "SENJATA", label: "Senjata", sortOrder: 4 },
  { code: "AMMO", label: "Ammo", sortOrder: 5 },
  { code: "VEST", label: "Vest", sortOrder: 6 },
  { code: "BAHAN", label: "Bahan crafting", sortOrder: 7 },
  { code: "ALAT", label: "Alat", sortOrder: 8 },
  { code: "SPRAY", label: "Spray", sortOrder: 9 },
  { code: "MOLOTOV", label: "Molotov", sortOrder: 10 },
  { code: "PERLENGKAPAN", label: "Perlengkapan", sortOrder: 11 },
  { code: "LAINNYA", label: "Lainnya", sortOrder: 12 },
];

function utcDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function summarize(data) {
  const initBatches = data.catalog.filter((c) => c.initialQty > 0).length;
  const buyUp = data.decPurchases
    .filter((p) => p.fund === "UANG_PUTIH")
    .reduce((s, p) => s + p.qty * p.unitCost, 0);
  const buyUm = data.decPurchases
    .filter((p) => p.fund === "UANG_MERAH")
    .reduce((s, p) => s + p.qty * p.unitCost, 0);
  const saleUp = data.stockOuts
    .filter((o) => o.kind === "JUAL" && o.unitValue)
    .reduce((s, o) => s + o.qty * o.unitValue, 0);
  const allocatedSns = data.weaponUnits.filter((u) => u.initialStatus === "DIALOKASIKAN").length;
  const usedSns = data.stockOuts.reduce((s, o) => s + (o.serials ? o.serials.length : 0), 0);

  return {
    catalogCount: data.catalog.length,
    initBatches,
    decPurchases: data.decPurchases.length,
    weaponUnits: data.weaponUnits.length,
    allocatedSns,
    usedSns,
    availableSnsAfter: data.weaponUnits.length - allocatedSns - usedSns,
    stockOuts: data.stockOuts.length,
    buyUp,
    buyUm,
    saleUp,
  };
}

const data = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
const s = summarize(data);

console.log("=== RINGKASAN DATA DESEMBER 2026 ===");
console.log(`Katalog barang        : ${s.catalogCount} item`);
console.log(`Batch stok awal       : ${s.initBatches} batch (OPNAME / FREE)`);
console.log(`Batch masuk Desember  : ${s.decPurchases} batch (BELI)`);
console.log(`Unit SN senjata       : ${s.weaponUnits} SN (${s.availableSnsAfter} TERSEDIA, ${s.allocatedSns} DIALOKASIKAN, ${s.usedSns} keluar Des)`);
console.log(`Transaksi keluar Des  : ${s.stockOuts} transaksi`);
console.log(`Pengeluaran Uang Putih: Rp ${s.buyUp.toLocaleString("id-ID")}`);
console.log(`Pengeluaran Uang Merah: Rp ${s.buyUm.toLocaleString("id-ID")}`);
console.log(`Penjualan Uang Putih  : Rp ${s.saleUp.toLocaleString("id-ID")}`);

if (!apply) {
  console.log("\n[DRY-RUN] Tidak ada perubahan ke database. Jalankan dengan --apply untuk mengeksekusi.");
  process.exit(0);
}

if (!process.env.DATABASE_URL) {
  console.error("ERROR: DATABASE_URL belum diset.");
  process.exit(1);
}

const prisma = new PrismaClient();

try {
  console.log("\n[APPLY] Memulai transaksi penggantian data Berangkas & Keuangan...");

  const result = await prisma.$transaction(
    async (tx) => {
      // 1. Hapus data transaksi Berangkas & Keuangan (pertahankan stock_categories & kategori kustom item)
      const delVault = await tx.vaultItem.deleteMany();
      const delOut = await tx.stockOut.deleteMany();
      const delBatch = await tx.stockBatch.deleteMany();
      const delMove = await tx.stockCategoryMove.deleteMany();
      const delFin = await tx.financeEntry.deleteMany();
      const delCraftCost = await tx.craftingCost.deleteMany();
      const delCraftRun = await tx.craftingRun.deleteMany();

      // 2. Muat kategori yang sudah ada di DB; hanya buat kategori fallback jika belum ada
      const existingCats = await tx.stockCategory.findMany();
      const catByCode = new Map(existingCats.map((c) => [c.code.toUpperCase(), c]));

      const ensureCategory = async (code) => {
        const key = code.toUpperCase();
        if (catByCode.has(key)) return catByCode.get(key);
        const def = FALLBACK_CATEGORIES.find((c) => c.code === key) ?? {
          code: key,
          label: key,
          sortOrder: 99,
        };
        const created = await tx.stockCategory.create({ data: def });
        catByCode.set(key, created);
        return created;
      };

      // 3. Cocokkan item yang sudah ada di DB agar kategori kustom tidak berubah; buat yang belum ada
      const existingItems = await tx.item.findMany({
        include: { category: { select: { code: true } } },
      });
      const existingByUpper = new Map(existingItems.map((i) => [i.name.trim().toUpperCase(), i]));

      const itemByName = new Map();
      const usedExistingIds = new Set();
      let createdItems = 0;

      for (const c of data.catalog) {
        const candidates = DB_ITEM_ALIASES[c.name] ?? [c.name];
        let found = null;
        for (const cand of candidates) {
          const hit = existingByUpper.get(cand.toUpperCase());
          if (hit) {
            found = hit;
            break;
          }
        }

        if (found) {
          usedExistingIds.add(found.id);
          // Pastikan trackMode & active cocok
          const row =
            found.trackMode !== c.trackMode || !found.active
              ? await tx.item.update({
                  where: { id: found.id },
                  data: { trackMode: c.trackMode, active: true },
                })
              : found;
          itemByName.set(c.name, { ...row, categoryCode: found.category.code });
        } else {
          const cat = await ensureCategory(c.category);
          const row = await tx.item.create({
            data: {
              name: c.name,
              categoryId: cat.id,
              unit: "PCS",
              trackMode: c.trackMode,
              minStock: 0,
              active: true,
            },
          });
          createdItems += 1;
          itemByName.set(c.name, { ...row, categoryCode: cat.code });
        }
      }

      // Hapus item lama yang sudah tidak ada di katalog Desember
      const unusedIds = existingItems.filter((i) => !usedExistingIds.has(i.id)).map((i) => i.id);
      const delUnusedItems =
        unusedIds.length > 0 ? await tx.item.deleteMany({ where: { id: { in: unusedIds } } }) : { count: 0 };

      // 4. Buat batch stok awal (OPNAME / FREE -> tidak membuat pengeluaran di Keuangan)
      const initBatchByItem = new Map();
      const itemBatches = new Map();
      for (const c of data.catalog) {
        itemBatches.set(c.name, []);
        if (c.initialQty <= 0) continue;
        const item = itemByName.get(c.name);
        const batch = await tx.stockBatch.create({
          data: {
            itemId: item.id,
            qtyIn: c.initialQty,
            qtyLeft: c.initialQty,
            unitCost: c.initialUnitCost ?? null,
            funding: "FREE",
            origin: "OPNAME",
            receivedAt: utcDate(c.initialDate),
            note: "Stok awal Desember 2026",
          },
        });
        initBatchByItem.set(c.name, batch);
        itemBatches.get(c.name).push({ id: batch.id, qtyLeft: batch.qtyLeft, receivedAt: batch.receivedAt });
      }

      // 5. Buat batch barang masuk Desember (BELI -> otomatis tercatat ke Keuangan)
      const financeEntriesToCreate = [];
      for (const p of data.decPurchases) {
        const item = itemByName.get(p.item);
        const when = utcDate(p.date);
        const batch = await tx.stockBatch.create({
          data: {
            itemId: item.id,
            qtyIn: p.qty,
            qtyLeft: p.qty,
            unitCost: p.unitCost,
            funding: "KAS_CT",
            origin: "BELI",
            receivedAt: when,
            note: "Pembelian Desember 2026",
          },
        });
        itemBatches.get(p.item).push({ id: batch.id, qtyLeft: batch.qtyLeft, receivedAt: batch.receivedAt });

        financeEntriesToCreate.push({
          fund: p.fund,
          kind: "PENGELUARAN",
          date: when,
          groupName: item.categoryCode,
          itemName: item.name,
          qty: p.qty,
          unitPrice: p.unitCost,
          debit: p.qty * p.unitCost,
          credit: 0,
          pj: null,
          note: "Pembelian Desember 2026",
          source: "BERANGKAS_MASUK",
          refId: batch.id,
        });
      }

      // Urutkan batch per item sesuai FIFO (receivedAt asc, id asc)
      for (const list of itemBatches.values()) {
        list.sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime() || a.id - b.id);
      }

      // 6. Masukkan seluruh 281 unit SN senjata awal (bulk createMany)
      await tx.vaultItem.createMany({
        data: data.weaponUnits.map((u) => {
          const item = itemByName.get(u.item);
          const batch = initBatchByItem.get(u.item);
          return {
            itemId: item.id,
            batchId: batch?.id ?? null,
            name: item.name,
            serialNumber: u.serialNumber,
            isWeapon: true,
            durability: u.durability ?? 100,
            status: u.initialStatus,
            holder: u.holder,
            enteredBy: u.enteredBy,
            acquiredAt: utcDate(u.acquiredAt),
            unitCost: u.unitCost ?? null,
            note: u.note,
          };
        }),
      });

      // 7. Proses seluruh transaksi keluar Desember secara kronologis (FIFO)
      const sortedOuts = [...data.stockOuts].sort((a, b) => a.date.localeCompare(b.date));
      const batchDecrements = new Map();

      for (const o of sortedOuts) {
        const item = itemByName.get(o.item);
        const when = utcDate(o.date);
        const batches = itemBatches.get(o.item);

        // Potong FIFO dari batch yang tersedia
        let remaining = o.qty;
        for (const b of batches) {
          if (remaining === 0) break;
          if (b.qtyLeft <= 0) continue;
          const take = Math.min(b.qtyLeft, remaining);
          b.qtyLeft -= take;
          batchDecrements.set(b.id, (batchDecrements.get(b.id) ?? 0) + take);
          remaining -= take;
        }
        if (remaining > 0) {
          throw new Error(`Stok ${o.item} kurang ${remaining} saat keluar tgl ${o.date}`);
        }

        const createdOut = await tx.stockOut.create({
          data: {
            itemId: item.id,
            kind: o.kind,
            qty: o.qty,
            unitValue: o.kind === "JUAL" ? o.unitValue : null,
            party: o.party,
            pj: o.pj,
            occurredAt: when,
            note: o.note,
          },
        });

        // Update unit SN senjata yang keluar
        if (o.serials && o.serials.length > 0) {
          const sns = o.serials.map((x) => x.sn);
          await tx.vaultItem.updateMany({
            where: { itemId: item.id, serialNumber: { in: sns } },
            data: {
              status: o.weaponStatus,
              outId: createdOut.id,
              holder: o.party,
              releasedBy: o.pj,
              leftAt: when,
              ...(o.kind === "JUAL" && o.unitValue !== null ? { salePrice: o.unitValue } : {}),
              ...(o.note ? { note: o.note } : {}),
            },
          });
          // Update durability per SN bila ada yang bukan 100% (mis. 90%)
          for (const x of o.serials) {
            if (x.durability !== null && x.durability !== 100) {
              await tx.vaultItem.update({
                where: { serialNumber: x.sn },
                data: { durability: x.durability },
              });
            }
          }
        }

        // Penjualan dengan harga -> masuk Keuangan
        if (o.kind === "JUAL" && o.unitValue && o.unitValue > 0 && o.fund) {
          financeEntriesToCreate.push({
            fund: o.fund,
            kind: "PENJUALAN",
            date: when,
            groupName: item.categoryCode,
            itemName: item.name,
            qty: o.qty,
            unitPrice: o.unitValue,
            debit: 0,
            credit: o.qty * o.unitValue,
            pj: o.pj ?? o.party,
            note: o.note,
            source: "BERANGKAS_JUAL",
            refId: createdOut.id,
          });
        }
      }

      // Terapkan pengurangan qtyLeft pada StockBatch
      for (const [batchId, dec] of batchDecrements.entries()) {
        await tx.stockBatch.update({
          where: { id: batchId },
          data: { qtyLeft: { decrement: dec } },
        });
      }

      // Masukkan seluruh catatan Keuangan (BERANGKAS_MASUK + BERANGKAS_JUAL)
      if (financeEntriesToCreate.length > 0) {
        await tx.financeEntry.createMany({ data: financeEntriesToCreate });
      }

      return {
        deleted: {
          vaultItems: delVault.count,
          stockOuts: delOut.count,
          stockBatches: delBatch.count,
          categoryMoves: delMove.count,
          unusedItems: delUnusedItems.count,
          financeEntries: delFin.count,
          craftingCosts: delCraftCost.count,
          craftingRuns: delCraftRun.count,
        },
        inserted: {
          totalItems: itemByName.size,
          createdItems,
          batches: initBatchByItem.size + data.decPurchases.length,
          vaultItems: data.weaponUnits.length,
          stockOuts: sortedOuts.length,
          financeEntries: financeEntriesToCreate.length,
        },
      };
    },
    { maxWait: 15000, timeout: 60000 },
  );

  console.log("\n[SELESAI] Data Berangkas & Keuangan Desember 2026 berhasil diimpor!");
  console.log("Dihapus   :", JSON.stringify(result.deleted));
  console.log("Dimasukkan:", JSON.stringify(result.inserted));
} finally {
  await prisma.$disconnect();
}
