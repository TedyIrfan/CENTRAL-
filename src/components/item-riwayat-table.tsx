import { Badge, Panel, tableClass, tdClass, thClass, theadRowClass } from "@/components/ui";
import { formatNum, formatTanggal } from "@/lib/format";
import type { RiwayatRow } from "@/lib/stok-riwayat";

/** Riwayat transaksi satu barang: satu baris per batch masuk + barang keluarnya. */
export function ItemRiwayatTable({ rows, unit }: { rows: RiwayatRow[]; unit: string }) {
  return (
    <Panel>
      <div className="border-b border-line bg-surface-2/60 px-3 py-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-2">
        Riwayat
      </div>
      {rows.length === 0 ? (
        <p className="px-3 py-3 text-[12.5px] text-ink-3">Belum ada transaksi.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className={`${tableClass} min-w-[860px]`}>
            <thead>
              <tr className={theadRowClass}>
                <th className={thClass}>Tgl masuk</th>
                <th className={thClass}>Tgl keluar</th>
                <th className={thClass}>Penanggung jawab</th>
                <th className={thClass}>Status</th>
                <th className={`${thClass} text-right`}>Jumlah</th>
                <th className={thClass}>Catatan</th>
                <th className={thClass}>Pembeli</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-b border-line/60 last:border-0">
                  <td className={`${tdClass} tnum whitespace-nowrap text-ink-2`}>
                    {r.receivedAt ? (
                      formatTanggal(r.receivedAt)
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </td>
                  <td className={`${tdClass} tnum whitespace-nowrap text-ink-2`}>
                    {r.leftAt ? (
                      formatTanggal(r.leftAt)
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </td>
                  <td className={`${tdClass} whitespace-nowrap text-ink-2`}>
                    {r.pj ?? <span className="text-ink-3">—</span>}
                    {r.status !== "stored" && r.enteredBy && r.enteredBy !== r.pj && (
                      <span className="block text-[10.5px] font-normal text-ink-3">
                        masuk: {r.enteredBy}
                      </span>
                    )}
                  </td>
                  <td className={tdClass}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        className={
                          r.status === "stored"
                            ? "text-ok"
                            : r.status === "partial"
                              ? "text-warn"
                              : "text-ink-2"
                        }
                      >
                        {r.status === "stored"
                          ? "Tersimpan"
                          : r.status === "partial"
                            ? "Sebagian"
                            : r.kindLabel === "Jual"
                              ? "Terjual"
                              : "Keluar"}
                      </Badge>
                      {r.kindLabel && (
                        <span className="text-[10.5px] text-ink-3">{r.kindLabel}</span>
                      )}
                    </div>
                  </td>
                  <td className={`${tdClass} tnum whitespace-nowrap text-right`}>
                    {formatNum(r.qty)}{" "}
                    <span className="text-[11px] text-ink-3">{unit}</span>
                    {r.status === "partial" && (
                      <span className="block text-[10.5px] font-normal text-ink-3">
                        sisa {formatNum(r.qtyLeft ?? 0)}
                      </span>
                    )}
                  </td>
                  <td className={`${tdClass} text-ink-2`}>
                    {r.note ?? <span className="text-ink-3">—</span>}
                  </td>
                  <td className={`${tdClass} whitespace-nowrap text-ink-2`}>
                    {r.buyer ?? <span className="text-ink-3">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
