// Impor laporan keuangan bulanan dari CSV export Google Sheets.
// Pemakaian:
//   node --env-file=.env scripts/import-keuangan.mjs <file.csv> --month=2026-10 [--replace]
//
// Format yang didukung: sheet "TOTAL PENGELUARAN DAN PENJUALAN <BULAN> <TAHUN>"
// dengan tabel pengeluaran, penjualan, kas, hutang, dan blok crafting di sisi kanan.

import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const monthArg = args.find((a) => a.startsWith("--month="))?.split("=")[1];
const replace = args.includes("--replace");

if (!file || !monthArg || !/^\d{4}-\d{2}$/.test(monthArg)) {
  console.error("Pemakaian: node scripts/import-keuangan.mjs <file.csv> --month=YYYY-MM [--replace]");
  process.exit(1);
}

const [SHEET_YEAR, SHEET_MONTH] = monthArg.split("-").map(Number);
const MONTH_NAMES = {
  JANUARI: 1,
  FEBRUARI: 2,
  MARET: 3,
  APRIL: 4,
  MEI: 5,
  JUNI: 6,
  JULI: 7,
  AGUSTUS: 8,
  SEPTEMBER: 9,
  OKTOBER: 10,
  NOVEMBER: 11,
  DESEMBER: 12,
};

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (c !== "\r") {
      field += c;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const clean = (v) => (v ?? "").replace(/\s+/g, " ").trim();

function money(v) {
  const t = clean(v);
  if (!t) return null;
  const n = t.replace(/\./g, "").replace(/\s/g, "");
  if (!/^-?\d+$/.test(n)) return null;
  const value = Number(n);
  return Number.isSafeInteger(value) ? value : null;
}

function quantity(v) {
  const t = clean(v);
  if (!t) return { qty: null, qtyText: null };
  if (/^\d+$/.test(t) || /^\d{1,3}(\.\d{3})*$/.test(t)) {
    return { qty: Number(t.replace(/\./g, "")), qtyText: null };
  }
  return { qty: null, qtyText: t };
}

function parseDateText(text, itemName) {
  const raw = clean(text);
  if (!raw) return null;
  const upper = raw.toUpperCase();
  const monthKey = Object.keys(MONTH_NAMES).find((m) => upper.includes(m));
  if (!monthKey) return null;
  let month = MONTH_NAMES[monthKey];
  let year = SHEET_YEAR;
  const four = upper.match(/20\d{2}/);
  if (four) {
    year = Number(four[0]);
  } else {
    const two = upper.match(new RegExp(`${monthKey}\\s*(\\d{2})`));
    if (two) year = 2000 + Number(two[1]);
  }
  let day = 1;
  const before = upper.slice(0, upper.indexOf(monthKey));
  const firstDay = before.match(/\d{1,2}/);
  if (firstDay) day = Number(firstDay[0]);

  // "SISA KAS ... SEPTEMBER" dicatat sebagai saldo awal di tabel kas bulan berikutnya.
  if (month < SHEET_MONTH && /SISA KAS/i.test(itemName)) {
    month = SHEET_MONTH;
    year = SHEET_YEAR;
    day = 1;
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return { date, dateLabel: raw };
}

function guessGroup(name) {
  const n = name.toUpperCase();
  if (n.includes("BIBIT")) return "BIBIT";
  if (n.includes("OLAHAN")) return "OLAHAN";
  if (n.includes("MENTAHAN")) return "MENTAHAN";
  if (n.includes("SPRAY")) return "SPRAY";
  if (n.includes("VEST")) return "VEST";
  if (n.includes("CRAFTING")) return "CRAFTING";
  if (/ZAT KIMIA|KRESEK|BOTOL|KULIT|BAHAN/.test(n)) return "BAHAN";
  if (/PERKAKAS/.test(n)) return "PERKAKAS";
  if (/DOUBLE ACTION|^DA\b|MUSKET|MOLOTOV|MINI MSG|AMMO|PELURU/.test(n)) return "SENJATA & AMMO";
  if (/TABIB|TARUHAN|SANDERA|NEGOSIASI|TIP|UFC|EVENT/.test(n)) return "OPERASIONAL";
  if (/BELI UANG MERAH/.test(n)) return "TRANSFER DANA";
  if (/MODAL|KAS|UANG LEBIH|UANG KURANG|SISA/.test(n)) return "KAS";
  return "LAINNYA";
}

function unitPriceFromNote(note) {
  if (!note) return null;
  const m = note.match(/([\d.]+)\s*\/\s*PCS/i);
  return m ? money(m[1]) : null;
}

function sectionOf(label) {
  if (/^TOTAL PENGELUARAN UANG (PUTIH|MERAH) KANTOR/.test(label)) return "PENGELUARAN";
  if (/^TOTAL PENJUALAN UANG (PUTIH|MERAH) KANTOR/.test(label)) return "PENJUALAN";
  if (/^KAS UANG (PUTIH|MERAH) KANTOR/.test(label)) return "KAS";
  if (/^HUTANG\/EVENT\/MINUS/.test(label)) return "HUTANG";
  return null;
}

function parseEntries(rows) {
  const entries = [];
  let fund = null;
  let section = null;
  let currentDate = null;
  let currentDateLabel = null;

  for (const row of rows) {
    const no = clean(row[1]);
    const label = no.toUpperCase();

    if (label === "UANG PUTIH") {
      fund = "UANG_PUTIH";
      section = null;
      continue;
    }
    if (label === "UANG MERAH") {
      fund = "UANG_MERAH";
      section = null;
      continue;
    }

    const nextSection = sectionOf(label);
    if (nextSection) {
      section = nextSection;
      continue;
    }
    if (/^(TOTAL|LABA|HUTANG)\b/.test(label)) {
      section = null;
      continue;
    }
    if (!fund || !section || !/^\d+$/.test(no)) continue;

    const dateText = clean(row[2]);
    const itemName = clean(row[3]);
    if (!itemName) continue;

    if (dateText) {
      const parsed = parseDateText(dateText, itemName);
      if (parsed) {
        currentDate = parsed.date;
        currentDateLabel = parsed.dateLabel;
      }
    }
    if (!currentDate) continue;

    const debit = money(row[5]) ?? 0;
    const credit = money(row[6]) ?? 0;
    if (debit === 0 && credit === 0) continue;

    const note = clean(row[7]) || null;
    const { qty, qtyText } = quantity(row[4]);
    entries.push({
      fund,
      kind: section,
      date: currentDate,
      dateLabel: dateText ? currentDateLabel : null,
      groupName: guessGroup(itemName),
      itemName,
      qty,
      qtyText,
      unitPrice: unitPriceFromNote(note),
      debit,
      credit,
      note,
    });
  }

  return entries;
}

function parseCrafting(rows) {
  const runs = [];
  let inCrafting = false;
  let current = null;

  for (const row of rows) {
    const label = clean(row[9]);
    const upper = label.toUpperCase();

    if (upper.startsWith("TOTAL PENGELUARAN CRAFTING")) {
      inCrafting = true;
      current = null;
      continue;
    }
    if (upper === "TANGGAL" && clean(row[10]).toUpperCase() === "UANG FISIK") {
      inCrafting = false;
      current = null;
      continue;
    }
    if (!inCrafting || !/^\d+$/.test(label)) continue;

    const dateText = clean(row[10]);
    const itemName = clean(row[11]);
    const qtyText = clean(row[12]);
    const hpp = money(row[13]);
    const amount = money(row[14]);

    if (itemName && !qtyText && hpp === null && amount === null) {
      const parsed = parseDateText(dateText, itemName);
      current = {
        fund: "UANG_PUTIH",
        title: itemName,
        date: parsed?.date ?? new Date(Date.UTC(SHEET_YEAR, SHEET_MONTH - 1, 1)),
        saleTotal: 0,
        note: null,
        costs: [],
      };
      runs.push(current);
      continue;
    }

    if (current && itemName && qtyText && amount !== null) {
      const { qty } = quantity(qtyText);
      if (qty === null) {
        throw new Error(`Qty crafting tidak valid: ${itemName} = ${qtyText}`);
      }
      current.costs.push({
        itemName,
        qty,
        unitPrice: hpp ?? 0,
        amount,
      });
    }
  }

  // Total jual ada di baris "TOTAL JUAL" — dipasangkan ke run terakhir yang belum ditutup.
  let openRun = null;
  for (const row of rows) {
    const label = clean(row[9]).toUpperCase();
    if (label.startsWith("TOTAL PENGELUARAN CRAFTING")) {
      openRun = null;
      continue;
    }
    if (label === "NO") continue;
    if (/^\d+$/.test(clean(row[9]))) {
      const itemName = clean(row[11]);
      const qtyText = clean(row[12]);
      const amount = money(row[14]);
      if (itemName && !qtyText && amount === null) {
        openRun = runs.find((r) => r.title === itemName && r.saleTotal === 0) ?? null;
      }
      continue;
    }
    if (label === "TOTAL JUAL" && openRun) {
      openRun.saleTotal = money(row[14]) ?? 0;
      openRun = null;
    }
  }

  return runs.filter((r) => r.costs.length > 0 || r.saleTotal > 0);
}

const rows = parseCsv(readFileSync(file, "utf8"));
const entries = parseEntries(rows);
const runs = parseCrafting(rows);

const start = new Date(Date.UTC(SHEET_YEAR, SHEET_MONTH - 1, 1));
const end = new Date(Date.UTC(SHEET_YEAR, SHEET_MONTH, 1));

const existing = await prisma.financeEntry.count({ where: { date: { gte: start, lt: end } } });
const existingRuns = await prisma.craftingRun.count({ where: { date: { gte: start, lt: end } } });
if ((existing > 0 || existingRuns > 0) && !replace) {
  console.error(
    `Sudah ada ${existing} transaksi dan ${existingRuns} crafting pada ${monthArg}. Jalankan ulang dengan --replace untuk menimpa.`,
  );
  await prisma.$disconnect();
  process.exit(1);
}

await prisma.$transaction(async (tx) => {
  if (replace) {
    // Hanya entri manual yang ditimpa; entri otomatis Berangkas jangan dihapus.
    await tx.financeEntry.deleteMany({ where: { date: { gte: start, lt: end }, source: "MANUAL" } });
    await tx.craftingRun.deleteMany({ where: { date: { gte: start, lt: end } } });
  }
  if (entries.length > 0) {
    await tx.financeEntry.createMany({ data: entries });
  }
  for (const run of runs) {
    await tx.craftingRun.create({
      data: {
        fund: run.fund,
        title: run.title,
        date: run.date,
        saleTotal: run.saleTotal,
        note: run.note,
        costs: { create: run.costs },
      },
    });
  }
});

async function check(label, actual, expected) {
  const ok = actual === expected;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}: ${actual}${ok ? "" : ` (harusnya ${expected})`}`);
  return ok;
}

console.log(`\nImpor ${monthArg}: ${entries.length} transaksi, ${runs.length} batch crafting.\n`);

const all = await prisma.financeEntry.findMany({ where: { date: { gte: start, lt: end } } });
const sum = (fund, kind, side = "debit") =>
  all
    .filter((e) => e.fund === fund && e.kind === kind)
    .reduce((n, e) => n + (side === "debit" ? e.debit : e.credit), 0);

const crafting = await prisma.craftingRun.findMany({
  where: { date: { gte: start, lt: end } },
  include: { costs: true },
});

const checks = [];
checks.push(await check("Putih · pengeluaran", sum("UANG_PUTIH", "PENGELUARAN"), 27461416));
checks.push(await check("Putih · penjualan", sum("UANG_PUTIH", "PENJUALAN", "credit"), 57981150));
checks.push(await check("Putih · kas", sum("UANG_PUTIH", "KAS", "credit"), 30500000));
checks.push(await check("Putih · hutang", sum("UANG_PUTIH", "HUTANG"), 44156170));
checks.push(await check("Merah · pengeluaran", sum("UANG_MERAH", "PENGELUARAN"), 71570000));
checks.push(await check("Merah · penjualan", sum("UANG_MERAH", "PENJUALAN", "credit"), 37900000));
checks.push(await check("Merah · kas", sum("UANG_MERAH", "KAS", "credit"), 51629814));
checks.push(await check("Merah · hutang", sum("UANG_MERAH", "HUTANG"), 6923000));

const craftingExpenses = crafting.reduce(
  (n, r) => n + r.costs.reduce((m, c) => m + c.amount, 0),
  0,
);
const craftingSales = crafting.reduce((n, r) => n + r.saleTotal, 0);
checks.push(await check("Crafting · total biaya", craftingExpenses, 1050528 + 5944732 + 6038160 + 468860));
checks.push(await check("Crafting · total jual", craftingSales, 3168000 + 15048000 + 16162000));

await prisma.$disconnect();
if (checks.some((ok) => !ok)) process.exitCode = 1;
