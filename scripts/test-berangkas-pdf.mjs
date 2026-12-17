// node --experimental-strip-types --test scripts/test-berangkas-pdf.mjs (Node 22.15+)
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// Gunakan modul format aplikasi tanpa memuat Next.js.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@/lib/format") {
      return next(new URL("../src/lib/format.ts", import.meta.url).href, context);
    }
    return next(specifier, context);
  },
});
const { buildStokNotaHtml } = await import("../src/lib/berangkas-pdf.ts");
const report = {
  categories: [{ code: "ALAT", label: "Alat" }],
  categoryFilter: "ALAT",
  search: "Kunci & obeng",
  rows: [
    { name: "Kunci <A>", category: "ALAT", stock: 1250, unit: "PCS", value: 87654321 },
    { name: "Obeng", category: "ALAT", stock: 0, unit: "PCS" },
  ],
  pimpinan: "  Rani & Dewi  ",
  penanggungJawab: "Fajar <uji>",
};

test("nama kosong atau hanya spasi menghalangi cetak", () => {
  for (const field of ["pimpinan", "penanggungJawab"]) {
    for (const value of ["", "   "]) {
      assert.throws(() => buildStokNotaHtml({ ...report, [field]: value }), /wajib diisi/i);
    }
  }
});

test("nama tercetak sesuai peran, teks aman dan filter terlihat tanpa nominal", () => {
  const html = buildStokNotaHtml(report);
  const header = html.match(/<header>[^]*?<\/header>/)?.[0] ?? "";
  assert.match(header, /Pimpinan[^]*?>Rani &amp; Dewi</);
  assert.match(header, /PJ[^]*?>Fajar &lt;uji&gt;</);
  assert.doesNotMatch(html, /tanda tangan|<footer/i);
  assert.match(html, /Alat[^]*Kunci &amp; obeng/);
  assert.match(html, /Kunci &lt;A&gt;[^]*1\.250/);
  assert.match(html, /Obeng[^]*Habis/);
  assert.doesNotMatch(html, /87\.?654\.?321|Rp |<uji>|<A>/);
});

test("tabel senjata panjang memuat seluruh baris dan satu total stok akhir", () => {
  const rows = Array.from({ length: 65 }, (_, i) => ({
    name: `Unit seri ${i + 1}`, trackMode: "SERIAL", unit: "PCS",
    ledger: { awal: 4, keluar: 1, akhir: 3 },
  }));
  const html = buildStokNotaHtml({ ...report, categoryFilter: "", search: "", rows });
  assert.equal(html.match(/Unit seri /g)?.length, 65);
  assert.match(html, /<thead>[^]*Senjata[^]*Stok akhir[^]*<\/thead>/i);
  assert.match(html, /Total senjata[^]*195/i);
  assert.equal(html.match(/Fajar &lt;uji&gt;/g)?.length, 1);
});
