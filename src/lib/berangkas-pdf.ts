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

/**
 * Bangun dokumen HTML bergaya nota resmi inventaris (tanpa harga/nilai, dengan
 * watermark logo blur di tengah halaman) lalu cetak ke PDF lewat iframe terisolasi.
 */
export function printStokNotaPdf({
  rows,
  categories,
  categoryFilter,
}: {
  rows: StockRow[];
  categories: StockCategory[];
  categoryFilter: string;
}) {
  const { dateFmt, docNo, printedAt } = formatNowWib();
  const logoUrl = `${window.location.origin}/logo.png`;

  const weaponRows = rows.filter((r) => r.trackMode === "SERIAL");
  const otherRows = rows.filter((r) => r.trackMode !== "SERIAL");
  const groups = categories
    .map((cat) => ({
      code: cat.code,
      label: cat.label,
      rows: otherRows.filter((r) => r.category === cat.code),
    }))
    .filter((g) => g.rows.length > 0)
    .sort(
      (a, b) =>
        new Date(b.rows[0].createdAt).getTime() - new Date(a.rows[0].createdAt).getTime(),
    );

  const scopeLabel = categoryFilter
    ? (categories.find((c) => c.code === categoryFilter)?.label ?? categoryFilter)
    : "Semua Kategori";

  const totalWeaponUnits = weaponRows.reduce((n, r) => n + (r.ledger?.akhir ?? 0), 0);
  const availableCount = rows.filter((r) =>
    r.trackMode === "SERIAL" ? (r.ledger?.akhir ?? 0) > 0 : r.stock > 0,
  ).length;
  const emptyCount = rows.length - availableCount;

  let sectionNum = 0;

  const weaponSectionHtml =
    weaponRows.length > 0
      ? (() => {
          sectionNum += 1;
          const sumAwal = weaponRows.reduce((n, w) => n + (w.ledger?.awal ?? 0), 0);
          const sumKeluar = weaponRows.reduce((n, w) => n + (w.ledger?.keluar ?? 0), 0);
          const sumAlok = weaponRows.reduce((n, w) => n + (w.units?.dialokasikan ?? 0), 0);
          const sumPinjam = weaponRows.reduce((n, w) => n + (w.units?.dipinjam ?? 0), 0);
          const sumJamin = weaponRows.reduce((n, w) => n + (w.units?.jaminan ?? 0), 0);
          const sumHilang = weaponRows.reduce((n, w) => n + (w.units?.hilang ?? 0), 0);
          const sumDilooting = weaponRows.reduce((n, w) => n + (w.units?.dilooting ?? 0), 0);
          const sumAkhir = weaponRows.reduce((n, w) => n + (w.ledger?.akhir ?? 0), 0);

          const body = weaponRows
            .map(
              (w, i) => `
              <tr>
                <td class="num muted">${i + 1}</td>
                <td class="name">${esc(w.name)}</td>
                <td class="num">${formatNum(w.ledger?.awal ?? 0)}</td>
                <td class="num">${formatNum(w.ledger?.keluar ?? 0)}</td>
                <td class="num">${formatNum(w.units?.dialokasikan ?? 0)}</td>
                <td class="num">${formatNum(w.units?.dipinjam ?? 0)}</td>
                <td class="num">${formatNum(w.units?.jaminan ?? 0)}</td>
                <td class="num">${formatNum(w.units?.hilang ?? 0)}</td>
                <td class="num">${formatNum(w.units?.dilooting ?? 0)}</td>
                <td class="num strong">${formatNum(w.ledger?.akhir ?? 0)} <span class="unit">${esc(w.unit)}</span></td>
              </tr>`,
            )
            .join("");

          return `
            <section class="sec">
              <div class="sec-head">
                <span class="sec-title">${pad2(sectionNum)} &middot; SENJATA (PER NOMOR SERI)</span>
                <span class="sec-meta">${weaponRows.length} jenis</span>
              </div>
              <table>
                <thead>
                  <tr>
                    <th class="w-no">No</th>
                    <th>Nama Senjata</th>
                    <th class="num">Awal</th>
                    <th class="num">Keluar</th>
                    <th class="num">Alokasi</th>
                    <th class="num">Pinjam</th>
                    <th class="num">Jaminan</th>
                    <th class="num">Hilang</th>
                    <th class="num">Dilooting</th>
                    <th class="num">Stok Akhir</th>
                  </tr>
                </thead>
                <tbody>${body}</tbody>
                <tfoot>
                  <tr>
                    <td colspan="2">TOTAL SENJATA</td>
                    <td class="num">${formatNum(sumAwal)}</td>
                    <td class="num">${formatNum(sumKeluar)}</td>
                    <td class="num">${formatNum(sumAlok)}</td>
                    <td class="num">${formatNum(sumPinjam)}</td>
                    <td class="num">${formatNum(sumJamin)}</td>
                    <td class="num">${formatNum(sumHilang)}</td>
                    <td class="num">${formatNum(sumDilooting)}</td>
                    <td class="num strong">${formatNum(sumAkhir)} PCS</td>
                  </tr>
                </tfoot>
              </table>
            </section>`;
        })()
      : "";

  const groupSectionsHtml = groups
    .map((group) => {
      sectionNum += 1;
      const body = group.rows
        .map((r, i) => {
          const isHabis = r.stock <= 0;
          return `
            <tr>
              <td class="num muted">${i + 1}</td>
              <td class="name">${esc(r.name)}</td>
              <td class="num strong ${isHabis ? "bad" : ""}">${formatNum(r.stock)}</td>
              <td class="unit-col">${esc(r.unit)}</td>
              <td class="status-col">
                <span class="stamp ${isHabis ? "stamp-bad" : "stamp-ok"}">${isHabis ? "HABIS" : "TERSEDIA"}</span>
              </td>
            </tr>`;
        })
        .join("");

      const avail = group.rows.filter((r) => r.stock > 0).length;
      const empty = group.rows.length - avail;

      return `
        <section class="sec">
          <div class="sec-head">
            <span class="sec-title">${pad2(sectionNum)} &middot; ${esc(group.label.toUpperCase())}</span>
            <span class="sec-meta">${group.rows.length} item &middot; ${avail} tersedia${empty > 0 ? ` &middot; ${empty} habis` : ""}</span>
          </div>
          <table>
            <thead>
              <tr>
                <th class="w-no">No</th>
                <th>Nama Barang</th>
                <th class="num w-qty">Stok Akhir</th>
                <th class="w-unit">Satuan</th>
                <th class="w-status">Status</th>
              </tr>
            </thead>
            <tbody>${body}</tbody>
          </table>
        </section>`;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Nota Stok Akhir Berangkas — Central T (${esc(docNo)})</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 15mm 16mm 15mm;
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
      font-size: 11px;
      line-height: 1.45;
    }

    /* Watermark logo blur di tengah setiap halaman PDF */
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

    /* Kop Nota Resmi */
    .kop {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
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
      height: 54px;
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
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.06em;
      color: #27272a;
    }
    .brand-sub {
      margin-top: 2px;
      font-size: 9.5px;
      color: #71717a;
      letter-spacing: 0.02em;
    }

    .meta-box {
      border: 1px dashed #a1a1aa;
      border-radius: 6px;
      padding: 7px 10px;
      background: rgba(250, 250, 250, 0.85);
      min-width: 215px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 9.5px;
    }
    .meta-row {
      display: flex;
      justify-content: space-between;
      gap: 10px;
      padding: 1.5px 0;
    }
    .meta-k {
      color: #71717a;
    }
    .meta-v {
      font-weight: 600;
      color: #111113;
      text-align: right;
    }

    /* Strip Ringkasan Nota */
    .summary {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin: 16px 0 14px 0;
    }
    .sum-card {
      border: 1px solid #d4d4d8;
      border-radius: 6px;
      padding: 7px 10px;
      background: rgba(255, 255, 255, 0.82);
    }
    .sum-label {
      font-size: 8.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #71717a;
    }
    .sum-val {
      margin-top: 2px;
      font-size: 15px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      color: #111113;
    }
    .sum-val.ok { color: #1d7a4c; }
    .sum-val.bad { color: #a32e2a; }

    /* Seksi Kategori */
    .sec {
      margin-bottom: 14px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sec-head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      padding: 5px 9px;
      background: #18181b;
      color: #ffffff;
      border-radius: 5px 5px 0 0;
    }
    .sec-title {
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.09em;
    }
    .sec-meta {
      font-size: 9px;
      color: #d4d4d8;
      font-variant-numeric: tabular-nums;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      background: rgba(255, 255, 255, 0.8);
      border: 1px solid #d4d4d8;
      border-top: none;
    }
    th {
      text-align: left;
      font-size: 9px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #52525b;
      background: rgba(244, 244, 245, 0.9);
      padding: 5px 8px;
      border-bottom: 1px solid #d4d4d8;
    }
    td {
      padding: 5px 8px;
      border-bottom: 1px dotted #d4d4d8;
      vertical-align: middle;
    }
    tbody tr:last-child td {
      border-bottom: none;
    }
    tbody tr:nth-child(even) {
      background: rgba(244, 244, 245, 0.45);
    }
    tfoot td {
      padding: 6px 8px;
      border-top: 1.5px solid #18181b;
      background: rgba(244, 244, 245, 0.92);
      font-weight: 700;
      font-size: 10px;
    }

    .w-no { width: 32px; }
    .w-qty { width: 92px; }
    .w-unit { width: 68px; }
    .w-status { width: 82px; text-align: center; }

    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .muted { color: #71717a; }
    .name { font-weight: 600; color: #111113; }
    .strong { font-weight: 700; }
    .bad { color: #a32e2a; }
    .unit { font-size: 9px; font-weight: 500; color: #71717a; }
    .unit-col { font-size: 9.5px; color: #52525b; }
    .status-col { text-align: center; }

    .stamp {
      display: inline-block;
      padding: 1.5px 7px;
      border-radius: 3px;
      font-size: 8.5px;
      font-weight: 700;
      letter-spacing: 0.06em;
    }
    .stamp-ok {
      border: 1px solid #1d7a4c;
      color: #1d7a4c;
      background: rgba(231, 242, 236, 0.75);
    }
    .stamp-bad {
      border: 1px solid #a32e2a;
      color: #a32e2a;
      background: rgba(251, 233, 231, 0.75);
    }

    /* Penutup & Tanda Tangan Khas Nota */
    .closing {
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1px dashed #a1a1aa;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .note {
      font-size: 9.5px;
      color: #52525b;
      margin: 0 0 18px 0;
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
    .sig-space {
      height: 52px;
    }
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
      margin-top: 16px;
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
          <div class="brand-title">NOTA HASIL AKHIR STOK BERANGKAS</div>
          <div class="brand-sub">Rekap Fisik Inventaris &middot; Tanpa Harga &amp; Nilai Nominal</div>
        </div>
      </div>
      <div class="meta-box">
        <div class="meta-row"><span class="meta-k">NO. NOTA</span><span class="meta-v">${esc(docNo)}</span></div>
        <div class="meta-row"><span class="meta-k">TANGGAL</span><span class="meta-v">${esc(dateFmt)}</span></div>
        <div class="meta-row"><span class="meta-k">CAKUPAN</span><span class="meta-v">${esc(scopeLabel)}</span></div>
        <div class="meta-row"><span class="meta-k">TOTAL ITEM</span><span class="meta-v">${formatNum(rows.length)} jenis</span></div>
      </div>
    </header>

    <div class="summary">
      <div class="sum-card">
        <div class="sum-label">Jenis Barang</div>
        <div class="sum-val">${formatNum(rows.length)}</div>
      </div>
      <div class="sum-card">
        <div class="sum-label">Stok Senjata</div>
        <div class="sum-val">${formatNum(totalWeaponUnits)} <span class="unit">PCS</span></div>
      </div>
      <div class="sum-card">
        <div class="sum-label">Tersedia</div>
        <div class="sum-val ok">${formatNum(availableCount)}</div>
      </div>
      <div class="sum-card">
        <div class="sum-label">Stok Habis</div>
        <div class="sum-val ${emptyCount > 0 ? "bad" : ""}">${formatNum(emptyCount)}</div>
      </div>
    </div>

    ${weaponSectionHtml}
    ${groupSectionsHtml}

    <div class="closing">
      <p class="note">
        Catatan: Nota ini merangkum hasil akhir jumlah stok fisik Berangkas Central T per waktu cetak.
        Seluruh informasi harga modal maupun nilai rupiah sengaja tidak ditampilkan pada dokumen ini.
      </p>
      <div class="sigs">
        <div>
          <div class="sig-role">Penanggung Jawab Berangkas</div>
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
        <span>CENTRAL T &middot; DOKUMEN STOK INTERNAL</span>
        <span>${esc(docNo)} &middot; Dicetak ${esc(printedAt)}</span>
      </div>
    </div>
  </div>
</body>
</html>`;

  // Cetak lewat iframe tersembunyi supaya 100% terpisah dari layout web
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

  // Tunggu logo selesai termuat agar kop & watermark pasti muncul di PDF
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
