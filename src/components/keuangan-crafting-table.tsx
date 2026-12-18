import { Fragment } from "react";
import Link from "next/link";
import { Button, IconButton, Panel, tableClass, tdClass, thClass } from "@/components/ui";
import { IconDuplicate, IconPencil, IconPlus, IconTrash } from "@/components/icons";
import { formatNum, formatRp, formatTanggal } from "@/lib/format";
import { fundLabel, tone } from "@/lib/keuangan-format";
import {
  craftingCategoryDisplayName,
  craftingTableHeading,
  type CraftingRun,
} from "@/lib/types";

/**
 * Panel tabel Crafting per kategori (terpisah per Ammo / Vest Pulau / Perkakas Besar & Kecil),
 * mengikuti format tabel Excel: header kategori hijau, sub-header batch biru, daftar bahan
 * (NO | TANGGAL | NAMA BARANG | KUANTITAS | HPP | JUMLAH), dan baris Total Pengeluaran /
 * Total Jual / Laba Bersih.
 */
export function KeuanganCraftingCategoryPanel({
  categoryName,
  runs,
  onCreate,
  onDuplicate,
  onEdit,
  onDelete,
}: {
  categoryName: string;
  runs: CraftingRun[];
  onCreate?: () => void;
  onDuplicate: (run: CraftingRun) => void;
  onEdit: (run: CraftingRun) => void;
  onDelete: (run: CraftingRun) => void;
}) {
  const totalExpense = runs.reduce((n, r) => n + r.expenseTotal, 0);
  const totalSale = runs.reduce((n, r) => n + r.saleTotal, 0);
  const totalLaba = totalSale - totalExpense;
  const heading =
    categoryName === "Lainnya"
      ? "TOTAL PENGELUARAN CRAFTING LAINNYA"
      : craftingTableHeading(categoryName);

  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-ok-soft/75 px-3 py-2">
        <div>
          <h3 className="text-[11.5px] font-bold uppercase tracking-[0.07em] text-ink">
            {heading}
          </h3>
          <p className="tnum text-[11px] text-ink-2">
            {runs.length} batch · Pengeluaran{" "}
            <span className="font-medium text-bad">{formatRp(totalExpense)}</span> · Jual{" "}
            <span className="font-medium text-ok">{formatRp(totalSale)}</span> · Laba{" "}
            <span className={`font-semibold ${tone(totalLaba)}`}>{formatRp(totalLaba)}</span>
          </p>
        </div>
        {onCreate && (
          <Button size="sm" className="print-hide" onClick={onCreate}>
            <IconPlus /> Catat
          </Button>
        )}
      </div>

      {runs.length === 0 ? (
        <p className="px-3 py-3 text-[12.5px] text-ink-3">
          Belum ada crafting {craftingCategoryDisplayName(categoryName).toLowerCase()} pada periode ini.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className={`${tableClass} min-w-[760px] print:min-w-0`}>
            <thead>
              <tr className="border-b border-line bg-warn-soft/55">
                <th className={`${thClass} w-12 text-center`}>No</th>
                <th className={`${thClass} w-28 text-center`}>Tanggal</th>
                <th className={thClass}>Nama Barang</th>
                <th className={`${thClass} w-28 text-right`}>Kuantitas</th>
                <th className={`${thClass} w-32 text-right`}>HPP</th>
                <th className={`${thClass} w-36 text-right`}>Jumlah</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => {
                const hasLinkedBerangkas = r.costs.some((c) => Boolean(c.stockOutId));
                // Baris batch: 1 baris header biru + max(1, costs.length) baris bahan
                const costCount = Math.max(1, r.costs.length);
                const dateRowSpan = 1 + costCount;

                return (
                  <Fragment key={r.id}>
                    <tr className="border-b border-line/70 bg-sky-50/90">
                      <td className={`${tdClass} text-center font-medium text-ink-3`}>—</td>
                      <td
                        rowSpan={dateRowSpan}
                        className={`${tdClass} tnum border-x border-line/60 bg-surface text-center align-middle font-medium whitespace-nowrap text-ink-2`}
                      >
                        {formatTanggal(r.date)}
                      </td>
                      <td colSpan={4} className={`${tdClass} py-1.5`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-bold tracking-[0.01em] text-ink">{r.title}</span>
                            <span className="ml-2 text-[11px] font-normal text-ink-3">
                              {fundLabel(r.fund)}
                              {hasLinkedBerangkas ? " · otomatis Berangkas" : ""}
                              {r.note ? ` · ${r.note}` : ""}
                            </span>
                          </div>
                          <div className="flex items-center gap-0.5 print-hide">
                            <IconButton label={`Duplikat ${r.title}`} onClick={() => onDuplicate(r)}>
                              <IconDuplicate size={14} />
                            </IconButton>
                            <IconButton label={`Edit ${r.title}`} onClick={() => onEdit(r)}>
                              <IconPencil size={14} />
                            </IconButton>
                            <IconButton
                              label={
                                hasLinkedBerangkas
                                  ? "Berisi bahan otomatis Berangkas — hapus catatan keluarnya di Berangkas"
                                  : `Hapus ${r.title}`
                              }
                              tone="danger"
                              disabled={hasLinkedBerangkas}
                              onClick={() => onDelete(r)}
                            >
                              <IconTrash size={14} />
                            </IconButton>
                          </div>
                        </div>
                      </td>
                    </tr>

                    {r.costs.length === 0 ? (
                      <tr className="border-b border-line/60">
                        <td className={`${tdClass} text-center text-ink-3`}>—</td>
                        <td colSpan={4} className={`${tdClass} italic text-ink-3`}>
                          Belum ada rincian bahan
                        </td>
                      </tr>
                    ) : (
                      r.costs.map((c, idx) => (
                        <tr key={c.id} className="border-b border-line/60 hover:bg-surface-2/40">
                          <td className={`${tdClass} tnum text-center text-ink-3`}>{idx + 1}</td>
                          <td className={`${tdClass} font-medium text-ink`}>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span>{c.itemName}</span>
                              {c.stockOutId &&
                                (c.berangkasHref ? (
                                  <Link
                                    href={c.berangkasHref}
                                    className="inline-flex shrink-0 whitespace-nowrap items-center rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-ink-2 transition-colors hover:bg-ink hover:text-white print-hide"
                                    title="Lihat riwayat bahan ini di Berangkas"
                                  >
                                    Berangkas ↗
                                  </Link>
                                ) : (
                                  <span className="shrink-0 whitespace-nowrap rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-ink-3 print-hide">
                                    Berangkas
                                  </span>
                                ))}
                            </div>
                          </td>
                          <td className={`${tdClass} tnum text-right text-ink-2`}>
                            {formatNum(c.qty)}
                          </td>
                          <td className={`${tdClass} tnum text-right text-ink-2`}>
                            {formatRp(c.unitPrice)}
                          </td>
                          <td className={`${tdClass} tnum text-right font-medium text-ink`}>
                            {formatRp(c.amount)}
                          </td>
                        </tr>
                      ))
                    )}

                    <tr className="border-b border-line/60 bg-warn-soft/45">
                      <td colSpan={5} className={`${tdClass} text-center text-[11.5px] font-semibold tracking-[0.04em] text-ink`}>
                        TOTAL PENGELUARAN
                      </td>
                      <td className={`${tdClass} tnum bg-bad-soft/50 text-right font-bold text-bad`}>
                        {formatRp(r.expenseTotal)}
                      </td>
                    </tr>
                    <tr className="border-b border-line/60 bg-warn-soft/45">
                      <td colSpan={5} className={`${tdClass} text-center text-[11.5px] font-semibold tracking-[0.04em] text-ink`}>
                        TOTAL JUAL
                      </td>
                      <td className={`${tdClass} tnum bg-ok-soft/40 text-right font-bold text-ok`}>
                        <div className="flex items-center justify-end gap-1.5">
                          {r.saleTotal === 0 && (
                            <button
                              type="button"
                              onClick={() => onEdit(r)}
                              className="cursor-pointer text-[10.5px] font-medium text-ink-2 underline hover:text-ink print-hide"
                            >
                              Isi jual
                            </button>
                          )}
                          <span>{r.saleTotal > 0 ? formatRp(r.saleTotal) : "—"}</span>
                        </div>
                      </td>
                    </tr>
                    <tr className="border-b-2 border-line-2 bg-warn-soft/55">
                      <td colSpan={5} className={`${tdClass} text-center text-[11.5px] font-semibold tracking-[0.04em] text-ink`}>
                        LABA BERSIH
                      </td>
                      <td className={`${tdClass} tnum text-right font-bold ${tone(r.laba)}`}>
                        {formatRp(r.laba)}
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
