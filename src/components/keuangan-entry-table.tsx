import Link from "next/link";
import { IconButton, tableClass, tdClass, thClass, theadRowClass } from "@/components/ui";
import { IconDuplicate, IconPencil, IconTrash } from "@/components/icons";
import { formatNum, formatRp, formatTanggal } from "@/lib/format";
import { formatEntryNote, fundClass, fundLabel, kindClass, kindLabel, showDateLabel } from "@/lib/keuangan-format";
import type { FinanceEntry } from "@/lib/types";

/** Tabel transaksi keuangan. Hanya baris manual yang bisa diedit/dihapus, semua baris bisa diduplikat. */
export function KeuanganEntryTable({
  rows,
  onDuplicate,
  onEdit,
  onDelete,
}: {
  rows: FinanceEntry[];
  onDuplicate: (entry: FinanceEntry) => void;
  onEdit: (entry: FinanceEntry) => void;
  onDelete: (entry: FinanceEntry) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className={`${tableClass} min-w-[920px] print:min-w-0`}>
        <thead>
          <tr className={theadRowClass}>
            <th className={thClass}>Tanggal</th>
            <th className={thClass}>Kantong</th>
            <th className={thClass}>Jenis</th>
            <th className={thClass}>Uraian</th>
            <th className={`${thClass} text-right`}>Qty</th>
            <th className={`${thClass} text-right`}>Debit</th>
            <th className={`${thClass} text-right`}>Kredit</th>
            <th className={thClass}>PJ</th>
            <th className={thClass}>Catatan</th>
            <th className={`${thClass} text-right print-hide`}>Aksi</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.id} className="border-b border-line/60 last:border-0 hover:bg-surface-2/50">
              <td className={`${tdClass} tnum whitespace-nowrap text-ink-2`}>
                {formatTanggal(e.date)}
                {showDateLabel(e.dateLabel) && (
                  <span className="block max-w-[150px] truncate text-[10.5px] font-normal text-ink-3" title={e.dateLabel ?? ""}>
                    {e.dateLabel}
                  </span>
                )}
              </td>
              <td className={`${tdClass} whitespace-nowrap`}>
                <span className={`font-medium ${fundClass(e.fund)}`}>{fundLabel(e.fund)}</span>
              </td>
              <td className={`${tdClass} whitespace-nowrap`}>
                <span className={`font-medium ${kindClass(e.kind)}`}>{kindLabel(e.kind)}</span>
              </td>
              <td className={tdClass}>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-ink">{e.itemName}</span>
                  {e.source !== "MANUAL" &&
                    (e.berangkasHref ? (
                      <Link
                        href={e.berangkasHref}
                        className="inline-flex shrink-0 whitespace-nowrap items-center rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-ink-2 transition-colors hover:bg-ink hover:text-white"
                        title="Lihat riwayat barang ini di Berangkas"
                      >
                        Berangkas ↗
                      </Link>
                    ) : (
                      <span className="shrink-0 whitespace-nowrap rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-ink-3">
                        Berangkas
                      </span>
                    ))}
                </div>
                <div className="text-[10.5px] text-ink-3">
                  {e.groupName ?? "—"}
                  {e.unitPrice ? ` · ${formatRp(e.unitPrice)}/unit` : ""}
                </div>
              </td>
              <td className={`${tdClass} tnum whitespace-nowrap text-right text-ink-2`}>
                {e.qtyText ?? (e.qty !== null ? formatNum(e.qty) : "—")}
              </td>
              <td className={`${tdClass} tnum whitespace-nowrap text-right ${e.debit ? "text-bad" : "text-ink-3"}`}>
                {e.debit ? formatRp(e.debit) : "—"}
              </td>
              <td className={`${tdClass} tnum whitespace-nowrap text-right ${e.credit ? "text-ok" : "text-ink-3"}`}>
                {e.credit ? formatRp(e.credit) : "—"}
              </td>
              <td className={`${tdClass} whitespace-nowrap text-ink`}>
                {e.pj ?? <span className="text-ink-3">—</span>}
              </td>
              <td className={`${tdClass} min-w-[180px] whitespace-normal break-words leading-snug text-ink-2`}>
                {formatEntryNote(e) ?? <span className="text-ink-3">—</span>}
              </td>
              <td className={`${tdClass} text-right print-hide`}>
                <div className="flex items-center justify-end gap-0.5">
                  <IconButton label={`Duplikat ${e.itemName}`} onClick={() => onDuplicate(e)}>
                    <IconDuplicate size={14} />
                  </IconButton>
                  {e.source === "MANUAL" ? (
                    <>
                      <IconButton label="Edit" onClick={() => onEdit(e)}>
                        <IconPencil size={14} />
                      </IconButton>
                      <IconButton label="Hapus" tone="danger" onClick={() => onDelete(e)}>
                        <IconTrash size={14} />
                      </IconButton>
                    </>
                  ) : !e.berangkasHref ? (
                    <IconButton
                      label="Hapus transaksi yatim (data Berangkas sudah tidak ada)"
                      tone="danger"
                      onClick={() => onDelete(e)}
                    >
                      <IconTrash size={14} />
                    </IconButton>
                  ) : (
                    <span
                      className="ml-1 text-[10.5px] text-ink-3"
                      title="Dibuat otomatis dari Berangkas — ubah di halaman Berangkas"
                    >
                      otomatis
                    </span>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
