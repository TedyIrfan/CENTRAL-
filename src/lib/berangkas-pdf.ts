import type { StockCategory, StockRow } from "@/lib/types";
import { formatNum } from "@/lib/format";

function esc(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function formatNowWib() {
  const now = new Date();
  const dateFmt = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(now);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const docNo = `STK-${get("year")}${get("month")}${get("day")}-${get("hour")}${get("minute")}`;
  const printedAt = `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")} WIB`;
  return { dateFmt, docNo, printedAt };
}

export type StokNames = { pimpinan: string; penanggungJawab: string };

type StokPrintOptions = StokNames & {
  rows: StockRow[];
  categories: StockCategory[];
  categoryFilter: string;
  search: string;
};

function stockOf(row: StockRow) {
  return row.trackMode === "SERIAL" ? (row.ledger?.akhir ?? 0) : row.stock;
}

function sectionHeader(index: number, label: string, meta: string, cols: number) {
  return `<tr><th colspan="${cols}" class="section">
    <div><span><b>${pad2(index)}</b>${esc(label)}</span><small>${esc(meta)}</small></div>
  </th></tr>`;
}

function weaponTable(weapons: StockRow[]) {
  if (!weapons.length) return "";
  const columns: [string, (row: StockRow) => number][] = [
    ["Awal", (r) => r.ledger?.awal ?? 0],
    ["Keluar", (r) => r.ledger?.keluar ?? 0],
    ["Alokasi", (r) => r.units?.dialokasikan ?? 0],
    ["Pinjam", (r) => r.units?.dipinjam ?? 0],
    ["Jaminan", (r) => r.units?.jaminan ?? 0],
    ["Hilang", (r) => r.units?.hilang ?? 0],
    ["Dilooting", (r) => r.units?.dilooting ?? 0],
    ["Stok akhir", stockOf],
  ];

  return `<table class="weapons">
    <colgroup><col style="width:25%"><col span="7"><col style="width:13%"></colgroup>
    <thead>
      ${sectionHeader(1, "Senjata", `${weapons.length} jenis · satuan PCS`, columns.length + 1)}
      <tr><th>Nama senjata</th>${columns.map(([label]) => `<th>${label}</th>`).join("")}</tr>
    </thead>
    <tbody>
      ${weapons.map((w) => `<tr>
        <td>${esc(w.name)}</td>
        ${columns.map(([, get]) => `<td>${formatNum(get(w))}</td>`).join("")}
      </tr>`).join("")}
      <tr class="total">
        <td>Total senjata</td>
        ${columns.map(([, get]) => `<td>${formatNum(weapons.reduce((n, w) => n + get(w), 0))}</td>`).join("")}
      </tr>
    </tbody>
  </table>`;
}

function stockTable(index: number, label: string, rows: StockRow[]) {
  const available = rows.filter((r) => r.stock > 0).length;
  const meta = `${rows.length} jenis · ${available} tersedia · ${rows.length - available} habis`;
  return `<table class="goods">
    <colgroup><col style="width:11mm"><col><col style="width:32mm"><col style="width:24mm"><col style="width:28mm"></colgroup>
    <thead>
      ${sectionHeader(index, label, meta, 5)}
      <tr><th>No.</th><th>Nama barang</th><th>Stok akhir</th><th>Satuan</th><th>Status</th></tr>
    </thead>
    <tbody>
      ${rows.map((r, i) => `<tr>
        <td>${pad2(i + 1)}</td>
        <td>${esc(r.name)}</td>
        <td class="qty">${formatNum(r.stock)}</td>
        <td>${esc(r.unit)}</td>
        <td class="${r.stock > 0 ? "ok" : "empty"}">${r.stock > 0 ? "Tersedia" : "Habis"}</td>
      </tr>`).join("")}
    </tbody>
  </table>`;
}

export function buildStokNotaHtml({
  rows, categories, categoryFilter, search, pimpinan, penanggungJawab,
}: StokPrintOptions) {
  if (!pimpinan.trim() || !penanggungJawab.trim()) {
    throw new Error("Nama pimpinan dan penanggung jawab wajib diisi");
  }
  const { dateFmt, docNo, printedAt } = formatNowWib();
  const weaponRows = rows.filter((r) => r.trackMode === "SERIAL");
  const otherRows = rows.filter((r) => r.trackMode !== "SERIAL");
  const groups = categories
    .map((category) => ({
      label: category.label,
      rows: otherRows.filter((r) => r.category === category.code),
    }))
    .filter((group) => group.rows.length)
    .sort((a, b) => Date.parse(b.rows[0].createdAt) - Date.parse(a.rows[0].createdAt));

  const scope = categoryFilter
    ? (categories.find((c) => c.code === categoryFilter)?.label ?? categoryFilter)
    : "Semua kategori";
  const available = rows.filter((r) => stockOf(r) > 0).length;
  const weapons = weaponRows.reduce((n, row) => n + stockOf(row), 0);

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>Stok Berangkas - ${docNo}</title>
<style>
  @page {
    size: A4 portrait;
    margin: 15mm 14mm 18mm;
    @top-left { content: "CENTRAL T     /     BERANGKAS"; }
    @top-right { content: "${docNo}"; }
    @bottom-left { content: "Dokumen internal     /     ${printedAt}"; }
    @bottom-right { content: "Halaman " counter(page) " dari " counter(pages); }
    font: 8pt Arial, sans-serif;
    color: #59626b;
  }
  @page :first {
    @top-left { content: none; }
    @top-right { content: none; }
  }
  * { box-sizing: border-box; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  body {
    margin: 0; color: #19242e; font: 10pt/1.35 Arial, sans-serif;
    font-variant-numeric: tabular-nums; overflow-wrap: anywhere;
  }
  header { break-inside: avoid; }
  .masthead {
    display: flex; align-items: center; gap: 4mm;
    border-bottom: 2pt solid #19242e; padding-bottom: 4mm;
  }
  header img { width: 15mm; height: 21mm; object-fit: contain; }
  .org, dt, .doc-id {
    font-size: 8pt; letter-spacing: 1.1pt; text-transform: uppercase; font-weight: bold;
  }
  .org { color: #846123; letter-spacing: 2pt; }
  h1 { font: bold 24pt/1.2 Georgia, serif; letter-spacing: -.5pt; margin: 1mm 0; }
  .scope { font-size: 9pt; color: #4a5963; }
  .meta { flex: none; margin-left: auto; text-align: right; font-size: 9pt; }
  .doc-id { letter-spacing: .6pt; display: block; margin-bottom: 2mm; }
  dl {
    display: flex; margin: 0 0 5mm; padding: 3mm 0;
    border-bottom: .8pt solid #b7bfc5; break-inside: avoid;
  }
  dl div { flex: 1; padding-left: 5mm; border-left: 1px solid #cbd1d4; }
  dl div:first-child { padding: 0; border: 0; }
  dt { color: #52616b; letter-spacing: .55pt; }
  dd { font-size: 18pt; font-weight: bold; margin: .6mm 0 0; line-height: 1.1; }
  .ok { color: #156654; }
  .empty { color: #9d3f27; }

  table {
    width: 100%; border-spacing: 0; table-layout: fixed;
    margin-bottom: 4mm; font-size: 9.5pt;
  }
  thead { display: table-header-group; break-after: avoid; }
  tr { break-inside: avoid; }
  th, td { text-align: left; padding: 1.48mm 2mm; border-bottom: .5pt solid #d9dfe2; }
  th { font-size: 8.5pt; color: #40515d; background: #eff2f4; }
  th.section {
    background: white; padding: 0 0 1.6mm; color: #19242e;
    font-size: 12pt; border-bottom: 1pt solid #253746;
  }
  .section div { display: flex; align-items: baseline; justify-content: space-between; gap: 2mm; }
  .section b { color: #846123; font-size: 9pt; margin-right: 2.5mm; }
  small { font-size: 8.5pt; font-weight: normal; color: #52616b; flex: none; }
  .goods tr:not(:first-child) th:first-child, .goods td:first-child {
    color: #61707b; text-align: center; font-size: 8.5pt;
  }
  .goods :is(th, td):nth-child(3) { text-align: right; }
  .qty, .goods td:last-child { font-weight: bold; }
  .goods td:nth-child(4) { color: #52616b; font-size: 8.5pt; }
  .goods td:last-child { font-size: 9pt; }
  .weapons { font-size: 9pt; }
  .weapons :is(th, td):not(:first-child) { text-align: right; padding-inline: 1mm; }
  .weapons th:not(.section) { font-size: 8pt; }
  .weapons td:last-child, .total td { font-weight: bold; background: #eff2f4; }
  .total { break-before: avoid; }
  .total td { border-top: 1pt solid #53626d; }
  .people {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4mm;
    padding: 2.5mm 0; border-bottom: .8pt solid #b7bfc5; font-size: 10pt;
  }
  .people div { display: flex; gap: 3mm; align-items: baseline; }
  .people span { font-size: 9pt; color: #52616b; flex: none; }
  .people strong { min-width: 0; }
</style>
</head>
<body>
  <header>
    <div class="masthead">
      <img src="/logo.png" alt="">
      <div>
        <div class="org">Central T</div>
        <h1>Stok Berangkas</h1>
        <div class="scope">${esc(scope)}${search.trim() ? ` · Pencarian “${esc(search.trim())}”` : ""}</div>
      </div>
      <div class="meta">
        <span class="doc-id">${docNo}</span>
        ${esc(dateFmt)}<br>${printedAt.split(" ").slice(1).join(" ")}
      </div>
    </div>
    <div class="people">
      <div><span>Pimpinan</span><strong>${esc(pimpinan.trim())}</strong></div>
      <div><span>PJ</span><strong>${esc(penanggungJawab.trim())}</strong></div>
    </div>
  </header>
  <dl>
    <div><dt>Jenis barang</dt><dd>${formatNum(rows.length)}</dd></div>
    <div><dt>Jenis tersedia</dt><dd class="ok">${formatNum(available)}</dd></div>
    <div><dt>Jenis habis</dt><dd class="${rows.length > available ? "empty" : ""}">${formatNum(rows.length - available)}</dd></div>
    ${weaponRows.length ? `<div><dt>Unit senjata</dt><dd>${formatNum(weapons)}</dd></div>` : ""}
  </dl>
  ${weaponTable(weaponRows)}
  ${groups.map((g, i) => stockTable(i + (weaponRows.length ? 2 : 1), g.label, g.rows)).join("")}
</body>
</html>`;
}

export function printStokNotaPdf(options: StokPrintOptions) {
  const html = buildStokNotaHtml(options);
  document.getElementById("ct-pdf-print-frame")?.remove();
  const iframe = document.createElement("iframe");
  iframe.id = "ct-pdf-print-frame";
  iframe.title = "Cetak stok Berangkas";
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  if (!win) {
    iframe.remove();
    throw new Error("Dialog cetak tidak tersedia");
  }
  win.document.open();
  win.document.write(html);
  win.document.close();

  win.addEventListener("afterprint", () => iframe.remove(), { once: true });
  const print = () => {
    if (!iframe.isConnected) return;
    win.focus();
    win.print();
  };
  // Logo yang gagal dimuat tidak boleh menghalangi pencetakan.
  const logo = win.document.images[0];
  if (!logo || logo.complete) {
    window.setTimeout(print, 0);
  } else {
    const onReady = () => {
      logo.onload = logo.onerror = null;
      window.clearTimeout(fallback);
      print();
    };
    const fallback = window.setTimeout(onReady, 2500);
    logo.onload = logo.onerror = onReady;
  }
}
