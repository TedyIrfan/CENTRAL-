import {
  categoryLabel,
  type FinanceEntry,
  type FinanceFund,
  type FinanceOverview,
  type StockCategory,
} from "@/lib/types";
import { formatNum, formatRp, formatTanggal } from "@/lib/format";
import { formatEntryNote, fundLabel } from "@/lib/keuangan-format";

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
  const docNo = `KEU-${get("year")}${get("month")}${get("day")}-${get("hour")}${get("minute")}`;
  const printedAt = `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")} WIB`;
  return { dateFmt, docNo, printedAt };
}

type CategoryGroup = {
  code: string;
  label: string;
  entries: FinanceEntry[];
  totalAmount: number;
  totalQty: number;
  hasQty: boolean;
};

function resolveGroupKey(raw: string | null | undefined): string {
  const cleaned = raw?.trim().toUpperCase();
  return cleaned || "LAINNYA";
}

function resolveGroupLabel(code: string, categories: StockCategory[]): string {
  const fromCatalog = categories.find(
    (c) => c.code.toUpperCase() === code || c.label.toUpperCase() === code,
  );
  if (fromCatalog) return fromCatalog.label;
  const fallback = categoryLabel(code, categories);
  return fallback;
}

function groupByCategory(
  entries: FinanceEntry[],
  side: "debit" | "credit",
  categories: StockCategory[],
): CategoryGroup[] {
  const map = new Map<string, FinanceEntry[]>();
  for (const e of entries) {
    const key = resolveGroupKey(e.groupName);
    const list = map.get(key);
    if (list) list.push(e);
    else map.set(key, [e]);
  }

  const catOrder = new Map<string, number>();
  categories.forEach((c, idx) => {
    catOrder.set(c.code.toUpperCase(), c.sortOrder ?? idx);
    catOrder.set(c.label.toUpperCase(), c.sortOrder ?? idx);
  });

  const groups: CategoryGroup[] = Array.from(map.entries()).map(([code, list]) => {
    const sorted = [...list].sort((a, b) =>
      a.date === b.date ? a.itemName.localeCompare(b.itemName) : b.date.localeCompare(a.date),
    );
    let totalAmount = 0;
    let totalQty = 0;
    let hasQty = false;
    for (const e of sorted) {
      totalAmount += side === "debit" ? e.debit : e.credit;
      if (e.qty !== null) {
        totalQty += e.qty;
        hasQty = true;
      }
    }
    return {
      code,
      label: resolveGroupLabel(code, categories),
      entries: sorted,
      totalAmount,
      totalQty,
      hasQty,
    };
  });

  groups.sort((a, b) => {
    if (a.code === "LAINNYA" && b.code !== "LAINNYA") return 1;
    if (b.code === "LAINNYA" && a.code !== "LAINNYA") return -1;
    const ordA = catOrder.get(a.code);
    const ordB = catOrder.get(b.code);
    if (ordA !== undefined && ordB !== undefined && ordA !== ordB) return ordA - ordB;
    if (ordA !== undefined && ordB === undefined) return -1;
    if (ordA === undefined && ordB !== undefined) return 1;
    return b.totalAmount - a.totalAmount || a.label.localeCompare(b.label);
  });

  return groups;
}

type FundTotals = {
  penjualan: number;
  pengeluaran: number;
  labaKotor: number;
  kasMasuk: number;
  kasKeluar: number;
  kas: number;
  hutang: number;
  labaBersih: number;
};

function computeTotals(entries: FinanceEntry[]): FundTotals {
  let penjualan = 0;
  let pengeluaran = 0;
  let kasMasuk = 0;
  let kasKeluar = 0;
  let hutang = 0;
  for (const e of entries) {
    if (e.kind === "PENJUALAN") penjualan += e.credit;
    else if (e.kind === "PENGELUARAN") pengeluaran += e.debit;
    else if (e.kind === "KAS") {
      kasMasuk += e.credit;
      kasKeluar += e.debit;
    } else if (e.kind === "HUTANG") {
      hutang += e.debit;
    }
  }
  const labaKotor = penjualan - pengeluaran;
  const kas = kasMasuk - kasKeluar;
  const labaBersih = labaKotor + kas - hutang;
  return { penjualan, pengeluaran, labaKotor, kasMasuk, kasKeluar, kas, hutang, labaBersih };
}

function renderCategoryTablesHtml(
  groups: CategoryGroup[],
  side: "debit" | "credit",
  toneClass: "ok" | "bad",
  totalLabel: string,
): string {
  if (groups.length === 0) {
    return `<p class="empty-note">Tidak ada transaksi pada bagian ini.</p>`;
  }

  let grandAmount = 0;
  let grandTx = 0;

  const sections = groups
    .map((g, idx) => {
      grandAmount += g.totalAmount;
      grandTx += g.entries.length;

      const body = g.entries
        .map((e, i) => {
          const amount = side === "debit" ? e.debit : e.credit;
          const qtyCell = e.qtyText
            ? esc(e.qtyText)
            : e.qty !== null
              ? formatNum(e.qty)
              : "—";
          const unitPx = e.unitPrice ? formatRp(e.unitPrice) : "—";
          const note = formatEntryNote(e);
          return `
            <tr>
              <td class="num muted">${i + 1}</td>
              <td class="date-col">${esc(formatTanggal(e.date))}</td>
              <td class="name">
                <div>${esc(e.itemName)}</div>
                ${note ? `<div class="sub-note">${esc(note)}</div>` : ""}
              </td>
              <td class="num">${qtyCell}</td>
              <td class="num muted">${esc(unitPx)}</td>
              <td class="num strong ${toneClass}">${esc(formatRp(amount))}</td>
              <td class="pj-col">${e.pj ? esc(e.pj) : '<span class="muted">—</span>'}</td>
            </tr>`;
        })
        .join("");

      return `
        <section class="sec">
          <div class="sec-head">
            <span class="sec-title">${pad2(idx + 1)} &middot; ${esc(g.label.toUpperCase())}</span>
            <span class="sec-meta">${g.entries.length} transaksi${g.hasQty ? ` &middot; ${formatNum(g.totalQty)} qty` : ""} &middot; ${esc(formatRp(g.totalAmount))}</span>
          </div>
          <table>
            <thead>
              <tr>
                <th class="w-no">No</th>
                <th class="w-date">Tanggal</th>
                <th>Nama Barang / Uraian</th>
                <th class="num w-qty">Qty</th>
                <th class="num w-unitpx">Harga/Unit</th>
                <th class="num w-amt">Total</th>
                <th class="w-pj">PJ</th>
              </tr>
            </thead>
            <tbody>${body}</tbody>
            <tfoot>
              <tr>
                <td colspan="3">SUBTOTAL ${esc(g.label.toUpperCase())}</td>
                <td class="num">${g.hasQty ? formatNum(g.totalQty) : "—"}</td>
                <td class="num muted">—</td>
                <td class="num strong ${toneClass}">${esc(formatRp(g.totalAmount))}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </section>`;
    })
    .join("");

  return `
    ${sections}
    <div class="sub-total-bar">
      <span>${esc(totalLabel)} (${grandTx} transaksi &middot; ${groups.length} kategori)</span>
      <span class="num strong ${toneClass}">${esc(formatRp(grandAmount))}</span>
    </div>`;
}

function renderOtherEntriesHtml(entries: FinanceEntry[]): string {
  if (entries.length === 0) return "";
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  let sumDebit = 0;
  let sumCredit = 0;
  const body = sorted
    .map((e, i) => {
      sumDebit += e.debit;
      sumCredit += e.credit;
      const note = formatEntryNote(e);
      const kindBadge = e.kind === "KAS" ? "KAS" : "HUTANG";
      return `
        <tr>
          <td class="num muted">${i + 1}</td>
          <td class="date-col">${esc(formatTanggal(e.date))}</td>
          <td><span class="stamp ${e.kind === "KAS" ? "stamp-kas" : "stamp-warn"}">${kindBadge}</span></td>
          <td class="name">
            <div>${esc(e.itemName)}</div>
            ${note ? `<div class="sub-note">${esc(note)}</div>` : ""}
          </td>
          <td class="num ${e.debit ? "bad" : "muted"}">${e.debit ? esc(formatRp(e.debit)) : "—"}</td>
          <td class="num ${e.credit ? "ok" : "muted"}">${e.credit ? esc(formatRp(e.credit)) : "—"}</td>
          <td class="pj-col">${e.pj ? esc(e.pj) : '<span class="muted">—</span>'}</td>
        </tr>`;
    })
    .join("");

  return `
    <div class="kind-block">
      <div class="kind-heading kind-other">KAS &amp; HUTANG</div>
      <section class="sec">
        <table>
          <thead>
            <tr>
              <th class="w-no">No</th>
              <th class="w-date">Tanggal</th>
              <th class="w-kind">Jenis</th>
              <th>Uraian</th>
              <th class="num w-amt">Debit</th>
              <th class="num w-amt">Kredit</th>
              <th class="w-pj">PJ</th>
            </tr>
          </thead>
          <tbody>${body}</tbody>
          <tfoot>
            <tr>
              <td colspan="4">TOTAL KAS &amp; HUTANG</td>
              <td class="num bad">${sumDebit ? esc(formatRp(sumDebit)) : "—"}</td>
              <td class="num ok">${sumCredit ? esc(formatRp(sumCredit)) : "—"}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </section>
    </div>`;
}

/**
 * Bangun dokumen HTML bergaya nota resmi Keuangan Central T:
 * dipisah per kantong (Uang Putih & Uang Merah), lalu Penjualan dan Pengeluaran/Pembelian
 * dikelompokkan per kategori barang, lalu cetak ke PDF lewat iframe terisolasi.
 */
export function printKeuanganNotaPdf({
  data,
  entries,
  periodLabel,
  fundFilter,
  kindFilter,
  search,
  categories,
}: {
  data: FinanceOverview;
  entries: FinanceEntry[];
  periodLabel: string;
  fundFilter: string;
  kindFilter: string;
  search: string;
  categories: StockCategory[];
}) {
  const { dateFmt, docNo, printedAt } = formatNowWib();
  const logoUrl = `${window.location.origin}/logo.png`;

  const periodName =
    data.period === "harian" ? "Harian" : data.period === "mingguan" ? "Mingguan" : "Bulanan";

  const fundsToShow: FinanceFund[] =
    fundFilter === "UANG_PUTIH"
      ? ["UANG_PUTIH"]
      : fundFilter === "UANG_MERAH"
        ? ["UANG_MERAH"]
        : ["UANG_PUTIH", "UANG_MERAH"];

  const showSales = kindFilter !== "PENGELUARAN";
  const showExpenses = kindFilter !== "PEMASUKAN";

  const scopeParts: string[] = [];
  scopeParts.push(
    fundFilter ? fundLabel(fundFilter as FinanceFund) : "Uang Putih & Uang Merah",
  );
  if (kindFilter === "PENGELUARAN") scopeParts.push("Pengeluaran / Pembelian");
  else if (kindFilter === "PEMASUKAN") scopeParts.push("Penjualan / Pemasukan");
  else scopeParts.push("Penjualan & Pengeluaran");
  if (search.trim()) scopeParts.push(`Cari: "${search.trim()}"`);
  const scopeLabel = scopeParts.join(" · ");

  const uputEntries = entries.filter((e) => e.fund === "UANG_PUTIH");
  const umerEntries = entries.filter((e) => e.fund === "UANG_MERAH");
  const uputTotals = computeTotals(uputEntries);
  const umerTotals = computeTotals(umerEntries);
  const grandTotals = computeTotals(entries);

  const fundBlocksHtml = fundsToShow
    .map((fund) => {
      const fundRows = fund === "UANG_PUTIH" ? uputEntries : umerEntries;
      const totals = fund === "UANG_PUTIH" ? uputTotals : umerTotals;
      const isMerah = fund === "UANG_MERAH";
      const label = fund === "UANG_PUTIH" ? "UANG PUTIH" : "UANG MERAH";

      const salesRows = fundRows.filter((e) => e.kind === "PENJUALAN");
      const expenseRows = fundRows.filter((e) => e.kind === "PENGELUARAN");
      const otherRows = fundRows.filter((e) => e.kind === "KAS" || e.kind === "HUTANG");

      const salesGroups = groupByCategory(salesRows, "credit", categories);
      const expenseGroups = groupByCategory(expenseRows, "debit", categories);

      const salesBlockHtml = showSales
        ? `
          <div class="kind-block">
            <div class="kind-heading kind-sale">
              <span>HASIL PENJUALAN &mdash; ${label} (PER KATEGORI BARANG)</span>
              <span>${salesRows.length} transaksi &middot; ${esc(formatRp(totals.penjualan))}</span>
            </div>
            ${renderCategoryTablesHtml(salesGroups, "credit", "ok", `TOTAL PENJUALAN ${label}`)}
          </div>`
        : "";

      const expenseBlockHtml = showExpenses
        ? `
          <div class="kind-block">
            <div class="kind-heading kind-exp">
              <span>PENGELUARAN / PEMBELIAN &mdash; ${label} (PER KATEGORI BARANG)</span>
              <span>${expenseRows.length} transaksi &middot; ${esc(formatRp(totals.pengeluaran))}</span>
            </div>
            ${renderCategoryTablesHtml(expenseGroups, "debit", "bad", `TOTAL PENGELUARAN ${label}`)}
          </div>`
        : "";

      const otherBlockHtml = renderOtherEntriesHtml(otherRows);

      return `
        <div class="fund-block ${isMerah ? "fund-merah" : "fund-putih"}">
          <div class="fund-banner ${isMerah ? "banner-merah" : "banner-putih"}">
            <div>
              <div class="fund-name">KANTONG ${label}</div>
              <div class="fund-sub">${fundRows.length} transaksi tercatat pada periode ${esc(periodLabel)}</div>
            </div>
            <div class="fund-stats">
              <div><span class="fs-k">Penjualan</span><span class="fs-v">${esc(formatRp(totals.penjualan))}</span></div>
              <div><span class="fs-k">Pengeluaran</span><span class="fs-v">${esc(formatRp(totals.pengeluaran))}</span></div>
              <div><span class="fs-k">Laba Bersih</span><span class="fs-v strong">${esc(formatRp(totals.labaBersih))}</span></div>
            </div>
          </div>

          ${
            fundRows.length === 0
              ? `<p class="empty-note">Tidak ada transaksi ${label.toLowerCase()} pada periode / filter ini.</p>`
              : `${salesBlockHtml}${expenseBlockHtml}${otherBlockHtml}`
          }

          ${
            fundRows.length > 0
              ? `
                <div class="fund-recap">
                  <div><span class="recap-k">Penjualan</span><span class="recap-v ok">${esc(formatRp(totals.penjualan))}</span></div>
                  <div><span class="recap-k">Pengeluaran</span><span class="recap-v bad">${esc(formatRp(totals.pengeluaran))}</span></div>
                  <div><span class="recap-k">Laba Kotor</span><span class="recap-v">${esc(formatRp(totals.labaKotor))}</span></div>
                  <div><span class="recap-k">Kas / Hutang</span><span class="recap-v">${esc(formatRp(totals.kas - totals.hutang))}</span></div>
                  <div><span class="recap-k">Laba Bersih ${label}</span><span class="recap-v strong">${esc(formatRp(totals.labaBersih))}</span></div>
                </div>`
              : ""
          }
        </div>`;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Nota Laporan Keuangan — Central T (${esc(docNo)})</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 13mm 14mm 15mm 14mm;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #111113;
      font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
      font-size: 10.5px;
      line-height: 1.42;
    }

    .watermark {
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      z-index: 0;
    }
    .watermark img {
      width: 320px;
      max-width: 62%;
      height: auto;
      opacity: 0.08;
      filter: blur(3px) grayscale(100%);
    }

    .doc {
      position: relative;
      z-index: 1;
    }

    .kop {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 14px;
      padding-bottom: 12px;
      border-bottom: 2.5px solid #111113;
      position: relative;
    }
    .kop::after {
      content: "";
      position: absolute;
      left: 0;
      right: 0;
      bottom: -5px;
      border-bottom: 1px solid #a1a1aa;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand img {
      height: 52px;
      width: auto;
      object-fit: contain;
    }
    .brand-org {
      font-size: 18px;
      font-weight: 800;
      letter-spacing: 0.1em;
      line-height: 1.1;
      color: #111113;
    }
    .brand-title {
      margin-top: 2px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.06em;
      color: #27272a;
    }
    .brand-sub {
      margin-top: 2px;
      font-size: 9.5px;
      color: #71717a;
    }

    .meta-box {
      border: 1px dashed #a1a1aa;
      border-radius: 6px;
      padding: 7px 10px;
      background: rgba(250, 250, 250, 0.85);
      min-width: 225px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 9px;
    }
    .meta-row {
      display: flex;
      justify-content: space-between;
      gap: 10px;
      padding: 1.5px 0;
    }
    .meta-k { color: #71717a; }
    .meta-v { font-weight: 600; color: #111113; text-align: right; }

    .summary {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin: 16px 0 14px 0;
    }
    .sum-card {
      border: 1px solid #d4d4d8;
      border-radius: 6px;
      padding: 7px 9px;
      background: rgba(255, 255, 255, 0.85);
    }
    .sum-label {
      font-size: 8.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      color: #71717a;
    }
    .sum-val {
      margin-top: 2px;
      font-size: 13px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      color: #111113;
    }
    .sum-break {
      margin-top: 3px;
      font-size: 8.5px;
      color: #52525b;
      font-variant-numeric: tabular-nums;
      line-height: 1.35;
    }

    .fund-block {
      margin-top: 14px;
    }
    .fund-block + .fund-block {
      margin-top: 20px;
      padding-top: 14px;
      border-top: 2px dashed #d4d4d8;
    }

    .fund-banner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 9px 12px;
      border-radius: 6px;
      margin-bottom: 10px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .banner-putih {
      background: #18181b;
      color: #ffffff;
    }
    .banner-merah {
      background: #881337;
      color: #ffffff;
    }
    .fund-name {
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.09em;
    }
    .fund-sub {
      font-size: 9px;
      opacity: 0.82;
      margin-top: 1px;
    }
    .fund-stats {
      display: flex;
      gap: 14px;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .fs-k {
      display: block;
      font-size: 8px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      opacity: 0.78;
    }
    .fs-v {
      font-size: 10.5px;
      font-weight: 600;
    }

    .kind-block {
      margin-bottom: 12px;
    }
    .kind-heading {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      padding: 5px 9px;
      margin-bottom: 7px;
      border-radius: 4px;
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.07em;
      break-after: avoid;
      page-break-after: avoid;
    }
    .kind-sale {
      background: rgba(231, 242, 236, 0.9);
      color: #166534;
      border-left: 3.5px solid #1d7a4c;
    }
    .kind-exp {
      background: rgba(251, 233, 231, 0.9);
      color: #991b1b;
      border-left: 3.5px solid #a32e2a;
    }
    .kind-other {
      background: rgba(244, 244, 245, 0.95);
      color: #3f3f46;
      border-left: 3.5px solid #52525b;
    }

    .sec {
      margin-bottom: 10px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sec-head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      padding: 4px 8px;
      background: #27272a;
      color: #ffffff;
      border-radius: 4px 4px 0 0;
    }
    .sec-title {
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.08em;
    }
    .sec-meta {
      font-size: 8.5px;
      color: #e4e4e7;
      font-variant-numeric: tabular-nums;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      background: rgba(255, 255, 255, 0.82);
      border: 1px solid #d4d4d8;
      border-top: none;
    }
    th {
      text-align: left;
      font-size: 8.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #52525b;
      background: rgba(244, 244, 245, 0.9);
      padding: 4.5px 7px;
      border-bottom: 1px solid #d4d4d8;
    }
    td {
      padding: 4.5px 7px;
      border-bottom: 1px dotted #d4d4d8;
      vertical-align: top;
    }
    tbody tr:last-child td { border-bottom: none; }
    tbody tr:nth-child(even) { background: rgba(244, 244, 245, 0.45); }
    tfoot td {
      padding: 5px 7px;
      border-top: 1.5px solid #27272a;
      background: rgba(244, 244, 245, 0.92);
      font-weight: 700;
      font-size: 9.5px;
    }

    .sub-total-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 5.5px 9px;
      border: 1px solid #d4d4d8;
      border-radius: 4px;
      background: rgba(250, 250, 250, 0.92);
      font-size: 9.5px;
      font-weight: 700;
      margin-top: -2px;
      margin-bottom: 8px;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .fund-recap {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 6px;
      padding: 7px 9px;
      border: 1px solid #d4d4d8;
      border-radius: 5px;
      background: rgba(244, 244, 245, 0.82);
      margin-top: 6px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .recap-k {
      display: block;
      font-size: 8px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #71717a;
    }
    .recap-v {
      font-size: 10px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      color: #111113;
    }

    .w-no { width: 26px; }
    .w-date { width: 72px; }
    .w-kind { width: 62px; }
    .w-qty { width: 52px; }
    .w-unitpx { width: 76px; }
    .w-amt { width: 92px; }
    .w-pj { width: 74px; }

    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .date-col {
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
      color: #52525b;
      font-size: 9.5px;
    }
    .pj-col {
      font-size: 9.5px;
      color: #3f3f46;
      white-space: nowrap;
    }
    .name { font-weight: 600; color: #111113; }
    .sub-note {
      margin-top: 1px;
      font-size: 8.5px;
      font-weight: 400;
      color: #71717a;
    }
    .muted { color: #71717a; }
    .strong { font-weight: 700; }
    .ok { color: #1d7a4c; }
    .bad { color: #a32e2a; }

    .empty-note {
      margin: 4px 0 10px 0;
      padding: 6px 9px;
      border: 1px dashed #d4d4d8;
      border-radius: 4px;
      font-size: 9.5px;
      color: #71717a;
      background: rgba(255, 255, 255, 0.75);
    }

    .stamp {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 3px;
      font-size: 8px;
      font-weight: 700;
      letter-spacing: 0.05em;
    }
    .stamp-kas {
      border: 1px solid #3f3f46;
      color: #27272a;
      background: #f4f4f5;
    }
    .stamp-warn {
      border: 1px solid #b45309;
      color: #92400e;
      background: #fef3c7;
    }

    .closing {
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1px dashed #a1a1aa;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .note {
      font-size: 9px;
      color: #52525b;
      margin: 0 0 16px 0;
    }
    .sigs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 40px;
      text-align: center;
      margin-top: 6px;
    }
    .sig-role {
      font-size: 9.5px;
      font-weight: 600;
      color: #3f3f46;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .sig-space { height: 48px; }
    .sig-line {
      width: 175px;
      margin: 0 auto;
      border-bottom: 1px solid #52525b;
    }
    .sig-cap {
      margin-top: 4px;
      font-size: 9px;
      color: #71717a;
    }
    .foot-bar {
      margin-top: 14px;
      padding-top: 6px;
      border-top: 1px solid #e4e4e7;
      display: flex;
      justify-content: space-between;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 8.5px;
      color: #71717a;
    }
  </style>
</head>
<body>
  <div class="watermark" aria-hidden="true">
    <img src="${esc(logoUrl)}" alt="" />
  </div>

  <div class="doc">
    <header class="kop">
      <div class="brand">
        <img src="${esc(logoUrl)}" alt="Central T" />
        <div>
          <div class="brand-org">CENTRAL T</div>
          <div class="brand-title">NOTA LAPORAN KEUANGAN PER KATEGORI BARANG</div>
          <div class="brand-sub">Rekap Penjualan &amp; Pengeluaran/Pembelian &middot; Uang Putih &amp; Uang Merah</div>
        </div>
      </div>
      <div class="meta-box">
        <div class="meta-row"><span class="meta-k">NO. NOTA</span><span class="meta-v">${esc(docNo)}</span></div>
        <div class="meta-row"><span class="meta-k">PERIODE</span><span class="meta-v">${esc(periodName)} &middot; ${esc(periodLabel)}</span></div>
        <div class="meta-row"><span class="meta-k">CAKUPAN</span><span class="meta-v">${esc(scopeLabel)}</span></div>
        <div class="meta-row"><span class="meta-k">DICETAK</span><span class="meta-v">${esc(dateFmt)}</span></div>
      </div>
    </header>

    <div class="summary">
      <div class="sum-card">
        <div class="sum-label">Total Penjualan</div>
        <div class="sum-val ok">${esc(formatRp(grandTotals.penjualan))}</div>
        <div class="sum-break">Uput: ${esc(formatRp(uputTotals.penjualan))}<br/>Umer: ${esc(formatRp(umerTotals.penjualan))}</div>
      </div>
      <div class="sum-card">
        <div class="sum-label">Total Pengeluaran</div>
        <div class="sum-val bad">${esc(formatRp(grandTotals.pengeluaran))}</div>
        <div class="sum-break">Uput: ${esc(formatRp(uputTotals.pengeluaran))}<br/>Umer: ${esc(formatRp(umerTotals.pengeluaran))}</div>
      </div>
      <div class="sum-card">
        <div class="sum-label">Laba Kotor</div>
        <div class="sum-val ${grandTotals.labaKotor < 0 ? "bad" : ""}">${esc(formatRp(grandTotals.labaKotor))}</div>
        <div class="sum-break">Uput: ${esc(formatRp(uputTotals.labaKotor))}<br/>Umer: ${esc(formatRp(umerTotals.labaKotor))}</div>
      </div>
      <div class="sum-card">
        <div class="sum-label">Laba Bersih</div>
        <div class="sum-val ${grandTotals.labaBersih < 0 ? "bad" : "ok"}">${esc(formatRp(grandTotals.labaBersih))}</div>
        <div class="sum-break">Uput: ${esc(formatRp(uputTotals.labaBersih))}<br/>Umer: ${esc(formatRp(umerTotals.labaBersih))}</div>
      </div>
    </div>

    ${fundBlocksHtml}

    <div class="closing">
      <p class="note">
        Catatan: Laporan ini mengelompokkan seluruh transaksi penjualan dan pengeluaran/pembelian
        keuangan Central T berdasarkan kantong dana (Uang Putih &amp; Uang Merah) serta kategori barang.
        Laba kotor = Penjualan &minus; Pengeluaran. Laba bersih = Laba kotor + Kas &minus; Hutang.
      </p>
      <div class="sigs">
        <div>
          <div class="sig-role">Penanggung Jawab Keuangan</div>
          <div class="sig-space"></div>
          <div class="sig-line"></div>
          <div class="sig-cap">Nama &amp; Tanda Tangan</div>
        </div>
        <div>
          <div class="sig-role">Mengetahui / Pimpinan</div>
          <div class="sig-space"></div>
          <div class="sig-line"></div>
          <div class="sig-cap">Nama &amp; Tanda Tangan</div>
        </div>
      </div>
      <div class="foot-bar">
        <span>CENTRAL T &middot; DOKUMEN KEUANGAN INTERNAL</span>
        <span>${esc(docNo)} &middot; Dicetak ${esc(printedAt)}</span>
      </div>
    </div>
  </div>
</body>
</html>`;

  const prev = document.getElementById("ct-pdf-print-frame");
  if (prev) prev.remove();

  const iframe = document.createElement("iframe");
  iframe.id = "ct-pdf-print-frame";
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = iframe.contentDocument ?? win?.document;
  if (!win || !doc) return;

  doc.open();
  doc.write(html);
  doc.close();

  const triggerPrint = () => {
    win.focus();
    win.print();
  };

  const imgs = Array.from(doc.images);
  if (imgs.length === 0 || imgs.every((img) => img.complete)) {
    setTimeout(triggerPrint, 80);
  } else {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      setTimeout(triggerPrint, 80);
    };
    let pending = imgs.filter((img) => !img.complete).length;
    for (const img of imgs) {
      if (img.complete) continue;
      img.onload = img.onerror = () => {
        pending -= 1;
        if (pending <= 0) finish();
      };
    }
    setTimeout(finish, 1500);
  }
}
