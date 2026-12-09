import type { FinanceFund } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { FUNDS } from "@/lib/keuangan-parse";
import { serializeFinanceEntry } from "@/lib/keuangan-serialize";

export type KasFundSummary = {
  kasMasuk: number;
  kasKeluar: number;
  kasBersih: number;
  penjualan: number;
  pengeluaran: number;
  hutang: number;
  saldoAkhir: number;
};

const emptyKasSummary = (): KasFundSummary => ({
  kasMasuk: 0,
  kasKeluar: 0,
  kasBersih: 0,
  penjualan: 0,
  pengeluaran: 0,
  hutang: 0,
  saldoAkhir: 0,
});

function finishKasSummary(s: KasFundSummary): KasFundSummary {
  s.kasBersih = s.kasMasuk - s.kasKeluar;
  s.saldoAkhir = s.penjualan - s.pengeluaran + s.kasBersih - s.hutang;
  return s;
}

/** Ringkasan saldo uang kas (Uang Putih & Uang Merah) + seluruh riwayat mutasi KAS. */
export async function kasOverview() {
  const [allEntries, kasEntries] = await Promise.all([
    prisma.financeEntry.findMany({
      select: { fund: true, kind: true, debit: true, credit: true },
    }),
    prisma.financeEntry.findMany({
      where: { kind: "KAS" },
      orderBy: [{ date: "desc" }, { id: "desc" }],
    }),
  ]);

  const byFund = new Map<FinanceFund, KasFundSummary>(
    FUNDS.map((f) => [f as FinanceFund, emptyKasSummary()]),
  );

  for (const e of allEntries) {
    const s = byFund.get(e.fund);
    if (!s) continue;
    if (e.kind === "PENGELUARAN") s.pengeluaran += e.debit;
    else if (e.kind === "PENJUALAN") s.penjualan += e.credit;
    else if (e.kind === "HUTANG") s.hutang += e.debit;
    else if (e.kind === "KAS") {
      s.kasMasuk += e.credit;
      s.kasKeluar += e.debit;
    }
  }

  const summary = Object.fromEntries(
    FUNDS.map((f) => [f, finishKasSummary(byFund.get(f as FinanceFund)!)]),
  ) as Record<FinanceFund, KasFundSummary>;

  const total = emptyKasSummary();
  for (const f of FUNDS) {
    const s = summary[f as FinanceFund];
    total.kasMasuk += s.kasMasuk;
    total.kasKeluar += s.kasKeluar;
    total.penjualan += s.penjualan;
    total.pengeluaran += s.pengeluaran;
    total.hutang += s.hutang;
  }
  finishKasSummary(total);

  return {
    summary,
    total,
    entries: kasEntries.map(serializeFinanceEntry),
  };
}
