// node --experimental-strip-types --test scripts/test-keuangan-pdf.mjs (Node 22.15+)
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/lib/")) {
      return next(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
    }
    return next(specifier, context);
  },
});

const { buildKeuanganNotaHtml } = await import("@/lib/keuangan-pdf");
const { financeOverviewPath, filterFinanceEntries } = await import("@/lib/keuangan-format");

const sale = {
  fund: "UANG_PUTIH", kind: "PENJUALAN", date: "2027-01-01", itemName: "Obeng",
  groupName: "Alat", debit: 0, credit: 12000, pj: "PJ transaksi", qty: 1, unitPrice: 12000,
};
const data = {
  period: "mingguan", date: "2027-01-01", month: "2027-01",
  rangeStart: "2026-12-28", rangeEnd: "2027-01-03",
  entries: [
    sale,
    { ...sale, itemName: "Kunci", credit: 123456 },
    { ...sale, itemName: "Obeng merah", fund: "UANG_MERAH", credit: 999999 },
    { ...sale, itemName: "Obeng beli", kind: "PENGELUARAN", debit: 21500, credit: 0 },
  ],
};
const options = {
  data, categories: [], pimpinan: "  Ardi & Budi  ", penanggungJawab: "Rani <uji>",
  fundFilter: "UANG_PUTIH", kindFilter: "PEMASUKAN", search: "obeng",
};

test("masing-masing periode meminta data pada tanggal atau bulan pilihan", () => {
  assert.equal(financeOverviewPath("harian", "2027-01-01"), "/api/keuangan?period=harian&date=2027-01-01");
  assert.equal(financeOverviewPath("mingguan", "2027-01-01"), "/api/keuangan?period=mingguan&week=2027-01-01");
  assert.equal(financeOverviewPath("bulanan", "2027-01"), "/api/keuangan?period=bulanan&month=2027-01");
});

test("nama pimpinan dan PJ wajib diisi", () => {
  for (const key of ["pimpinan", "penanggungJawab"]) {
    assert.throws(() => buildKeuanganNotaHtml({ ...options, [key]: "  " }), /wajib diisi/);
  }
});

test("kop menampilkan dua nama tanpa tanda tangan serta periode yang berasal dari data", () => {
  const html = buildKeuanganNotaHtml(options);
  const header = html.match(/<header[^>]*>[^]*?<\/header>/)?.[0] ?? "";
  assert.match(header, /Pimpinan[^]*?>Ardi &amp; Budi</);
  assert.match(header, /PJ[^]*?>Rani &lt;uji&gt;</);
  assert.match(header, /28\/12\/2026 – 03\/01\/2027/);
  assert.doesNotMatch(html, /Tanda Tangan|sig-space|<uji>/i);
  for (const [period, label] of [["harian", "Harian &middot; Jumat, 1 Januari 2027"], ["bulanan", "Bulanan &middot; Januari 2027"]]) {
    const content = buildKeuanganNotaHtml({ ...options, data: { ...data, period } });
    assert.ok(content.includes(label));
    assert.doesNotMatch(content, /28\/12\/2026 – 03\/01\/2027/);
  }
});

test("filter halaman dan cetak konsisten, PJ transaksi tidak diganti PJ laporan", () => {
  assert.deepEqual(filterFinanceEntries(data.entries, options), [sale]);
  const html = buildKeuanganNotaHtml(options);
  assert.match(html, /PJ transaksi/);
  assert.match(html, /Rp 12\.000/);
  assert.doesNotMatch(html, /Kunci|Obeng merah|Obeng beli|999\.999|123\.456|21\.500/);
});

test("periode kosong tidak membawa transaksi lama ke cetakan", () => {
  const html = buildKeuanganNotaHtml({ ...options, data: { ...data, entries: [] } });
  assert.match(html, /0 transaksi/);
  assert.match(html, /Tidak ada transaksi/);
  assert.doesNotMatch(html, /PJ transaksi|Rp 12\.000/);
});
