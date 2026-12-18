// Uji end-to-end Berangkas -> Crafting Keuangan (FIFO HPP & sync).
// Jalankan saat dev server aktif: node --env-file=.env scripts/test-crafting-sync.mjs [baseUrl]
import assert from "node:assert/strict";
import pkg from "@prisma/client";

const base = process.argv[2] ?? "http://localhost:3001";
const secret = process.env.BOT_API_SECRET;
assert.ok(secret, "BOT_API_SECRET harus ada di .env");

const prisma = new pkg.PrismaClient();

async function api(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-bot-secret": secret,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json();
  return { status: res.status, json };
}

const tag = Date.now().toString(36).toUpperCase();
const testDate = "2099-05-10";
const cleanupItemIds = [];
const cleanupRunIds = [];

try {
  // 1. Cek endpoint kategori crafting
  const catRes = await api("GET", "/api/keuangan/crafting/categories");
  assert.equal(catRes.status, 200, `GET categories status ${catRes.status}`);
  const cats = catRes.json.data.categories;
  assert.deepEqual(
    cats.map((c) => c.name),
    ["Ammo", "Vest Pulau", "Perkakas"],
  );
  const ammoCat = cats.find((c) => c.name === "Ammo");

  // 2. Buat 2 item bahan uji (untuk menguji multi-batch FIFO + gabung 1 batch)
  const itemA = await api("POST", "/api/stok/items", {
    name: `TEST ZAT KIMIA ${tag}`,
    category: "BAHAN",
  });
  assert.equal(itemA.status, 201);
  const itemAId = itemA.json.data.id;
  cleanupItemIds.push(itemAId);

  const itemB = await api("POST", "/api/stok/items", {
    name: `TEST EMAS ${tag}`,
    category: "BAHAN",
  });
  assert.equal(itemB.status, 201);
  const itemBId = itemB.json.data.id;
  cleanupItemIds.push(itemBId);

  // 3. Barang masuk item A: 37 @ 7.000 lalu 500 @ 7.500 (tanpa fund? fund wajib bila harga > 0)
  const inA1 = await api("POST", "/api/stok/masuk", {
    itemId: itemAId,
    qty: 37,
    unitCost: 7000,
    fund: "UANG_PUTIH",
    party: "Tester",
    date: "2099-05-01",
  });
  assert.equal(inA1.status, 201);

  const inA2 = await api("POST", "/api/stok/masuk", {
    itemId: itemAId,
    qty: 500,
    unitCost: 7500,
    fund: "UANG_PUTIH",
    party: "Tester",
    date: "2099-05-02",
  });
  assert.equal(inA2.status, 201);

  const inB1 = await api("POST", "/api/stok/masuk", {
    itemId: itemBId,
    qty: 1000,
    unitCost: 10,
    fund: "UANG_PUTIH",
    party: "Tester",
    date: "2099-05-02",
  });
  assert.equal(inB1.status, 201);

  // 4. Keluar item A 489 untuk "Dipakai crafting ammo" -> harus pecah jadi 2 slice FIFO (37 @ 7000 + 452 @ 7500 = 3.649.000)
  const outA = await api("POST", "/api/stok/keluar", {
    itemId: itemAId,
    qty: 489,
    kind: "CRAFTING",
    craftingCategoryId: ammoCat.id,
    party: "Crafter",
    pj: "PJ Tester",
    date: testDate,
  });
  assert.equal(outA.status, 201);
  assert.equal(outA.json.data.stock, 48);
  const outAId = outA.json.data.out.id;

  // 5. Keluar item B 200 di tanggal & kategori sama -> harus gabung ke batch yang sama
  const outB = await api("POST", "/api/stok/keluar", {
    itemId: itemBId,
    qty: 200,
    kind: "CRAFTING",
    craftingCategoryId: ammoCat.id,
    party: "Crafter",
    pj: "PJ Tester",
    date: testDate,
  });
  assert.equal(outB.status, 201);
  const outBId = outB.json.data.out.id;

  // 6. Cek di Keuangan overview periode harian 2099-05-10
  let ov = await api("GET", `/api/keuangan?period=harian&date=${testDate}`);
  assert.equal(ov.status, 200);
  const runs1 = ov.json.data.crafting.filter((r) => r.categoryId === ammoCat.id);
  assert.equal(runs1.length, 1, "Harus tergabung jadi 1 batch Ammo pada tanggal yang sama");
  const runId = runs1[0].id;
  cleanupRunIds.push(runId);

  assert.equal(runs1[0].costs.length, 3, "2 slice item A + 1 slice item B");
  assert.equal(runs1[0].expenseTotal, 37 * 7000 + 452 * 7500 + 200 * 10);

  // 7. Edit judul batch & total jual di Keuangan -> rincian Berangkas harus tetap aman
  const patchRun = await api("PATCH", `/api/keuangan/crafting/${runId}`, {
    categoryId: ammoCat.id,
    fund: "UANG_PUTIH",
    title: `5.000 AMMO TEST ${tag}`,
    date: testDate,
    saleTotal: 5000000,
    costs: [],
  });
  assert.equal(patchRun.status, 200);
  assert.equal(patchRun.json.data.costs.length, 3, "Costs Berangkas tidak boleh terhapus saat edit judul/jual");
  assert.equal(patchRun.json.data.laba, 5000000 - (37 * 7000 + 452 * 7500 + 200 * 10));

  // 8. Hapus batch dari Keuangan saat masih ada bahan Berangkas -> harus ditolak 422
  const delBlocked = await api("DELETE", `/api/keuangan/crafting/${runId}`);
  assert.equal(delBlocked.status, 422);

  // 9. Edit qty keluar item A dari 489 -> 100 -> FIFO slice harus menyusut (37 @ 7000 + 63 @ 7500)
  const patchOutA = await api("PATCH", `/api/stok/keluar/${outAId}`, {
    qty: 100,
    kind: "CRAFTING",
    craftingCategoryId: ammoCat.id,
  });
  assert.equal(patchOutA.status, 200);
  assert.equal(patchOutA.json.data.stock, 437);

  ov = await api("GET", `/api/keuangan?period=harian&date=${testDate}`);
  const runAfterEdit = ov.json.data.crafting.find((r) => r.id === runId);
  assert.equal(runAfterEdit.expenseTotal, 37 * 7000 + 63 * 7500 + 200 * 10);

  // 10. Hapus kedua transaksi keluar -> CraftingCost terhapus, reset saleTotal 0 dulu baru hapus run otomatis jika kosong
  await api("PATCH", `/api/keuangan/crafting/${runId}`, { saleTotal: 0 });
  const delOutA = await api("DELETE", `/api/stok/keluar/${outAId}`);
  assert.equal(delOutA.status, 200);
  assert.equal(delOutA.json.data.stock, 537);

  const delOutB = await api("DELETE", `/api/stok/keluar/${outBId}`);
  assert.equal(delOutB.status, 200);

  ov = await api("GET", `/api/keuangan?period=harian&date=${testDate}`);
  assert.equal(
    ov.json.data.crafting.some((r) => r.id === runId),
    false,
    "Batch kosong (saleTotal=0, costs=0) otomatis terhapus saat semua keluar dihapus",
  );

  console.log("PASS  test-crafting-sync (FIFO split, batch join, edit sync, delete guard & cleanup)");
} finally {
  for (const runId of cleanupRunIds) {
    await prisma.craftingRun.deleteMany({ where: { id: runId } });
  }
  for (const itemId of cleanupItemIds) {
    const batches = await prisma.stockBatch.findMany({ where: { itemId }, select: { id: true } });
    const outs = await prisma.stockOut.findMany({ where: { itemId }, select: { id: true } });
    if (batches.length) {
      await prisma.financeEntry.deleteMany({
        where: { source: "BERANGKAS_MASUK", refId: { in: batches.map((b) => b.id) } },
      });
    }
    if (outs.length) {
      await prisma.financeEntry.deleteMany({
        where: { source: "BERANGKAS_JUAL", refId: { in: outs.map((o) => o.id) } },
      });
    }
    await prisma.stockOut.deleteMany({ where: { itemId } });
    await prisma.stockBatch.deleteMany({ where: { itemId } });
    await prisma.item.deleteMany({ where: { id: itemId } });
  }
  await prisma.$disconnect();
}
