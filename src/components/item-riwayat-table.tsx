import { useEffect, useRef } from "react";
import { Badge, IconButton, Panel, tableClass, tdClass, thClass, theadRowClass } from "@/components/ui";
import { IconCopy, IconDuplicate, IconPencil, IconTrash } from "@/components/icons";
import { formatNum, formatRp, formatTanggal } from "@/lib/format";
import { fundLabel } from "@/lib/keuangan-format";
import type { ItemTxRow } from "@/lib/stok-riwayat";

/** Riwayat transaksi satu barang (satu baris per masuk / keluar) dengan ceklis & aksi cepat salin. */
export function ItemRiwayatTable({
  rows,
  unit,
  showDurab = false,
  selectedKeys,
  onToggle,
  onToggleAll,
  onCopy,
  onDuplicate,
  onEdit,
  onDelete,
}: {
  rows: ItemTxRow[];
  unit: string;
  showDurab?: boolean;
  selectedKeys?: Set<string>;
  onToggle?: (key: string) => void;
  onToggleAll?: () => void;
  onCopy?: (row: ItemTxRow) => void;
  onDuplicate?: (row: ItemTxRow) => void;
  onEdit: (row: ItemTxRow) => void;
  onDelete: (row: ItemTxRow) => void;
}) {
  const hasDurabCol = showDurab || rows.some((r) => r.quality !== null);
  const selectable = Boolean(selectedKeys && onToggle);
  const selectedCount = selectable ? rows.filter((r) => selectedKeys!.has(r.key)).length : 0;
  const allSelected = selectable && rows.length > 0 && selectedCount === rows.length;
  const someSelected = selectable && selectedCount > 0 && selectedCount < rows.length;

  const masterRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (masterRef.current) masterRef.current.indeterminate = someSelected;
  }, [someSelected]);

  return (
    <Panel>
      <div className="border-b border-line bg-surface-2/60 px-3 py-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-2">
        Riwayat transaksi
      </div>
      {rows.length === 0 ? (
        <p className="px-3 py-3 text-[12.5px] text-ink-3">Belum ada transaksi.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className={`${tableClass} min-w-[1060px]`}>
            <thead>
              <tr className={theadRowClass}>
                {selectable && (
                  <th className={`${thClass} w-10`}>
                    <input
                      ref={masterRef}
                      type="checkbox"
                      className="h-3.5 w-3.5 cursor-pointer accent-ink"
                      checked={allSelected}
                      onChange={() => onToggleAll?.()}
                      aria-label="Pilih semua transaksi"
                    />
                  </th>
                )}
                <th className={thClass}>Tanggal</th>
                <th className={thClass}>Jenis</th>
                <th className={`${thClass} text-right`}>Jumlah</th>
                {hasDurabCol && <th className={`${thClass} text-right`}>Durab</th>}
                <th className={`${thClass} text-right`}>Harga / Nilai</th>
                <th className={thClass}>Nama setor</th>
                <th className={thClass}>Penanggung jawab</th>
                <th className={thClass}>Pembeli / Pihak</th>
                <th className={thClass}>Catatan</th>
                <th className={`${thClass} text-right`}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const isMasuk = r.mode === "masuk";
                const partial = isMasuk && r.qtyLeft > 0 && r.qtyLeft < r.qty;
                const habis = isMasuk && r.qtyLeft <= 0;
                const checked = selectable ? selectedKeys!.has(r.key) : false;

                return (
                  <tr
                    key={r.key}
                    className={`border-b border-line/60 last:border-0 transition-colors ${
                      checked ? "bg-surface-2/80" : "hover:bg-surface-2/50"
                    }`}
                  >
                    {selectable && (
                      <td className={`${tdClass} w-10`}>
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5 cursor-pointer accent-ink"
                          checked={checked}
                          onChange={() => onToggle?.(r.key)}
                          aria-label={`Pilih transaksi ${formatTanggal(r.date)}`}
                        />
                      </td>
                    )}
                    <td className={`${tdClass} tnum whitespace-nowrap text-ink-2`}>
                      {formatTanggal(r.date)}
                    </td>
                    <td className={tdClass}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge className={isMasuk ? "text-ok" : "text-warn"}>
                          {isMasuk ? "Masuk" : r.label === "Jual" ? "Terjual" : "Keluar"}
                        </Badge>
                        <span className="text-[11px] text-ink-3">{r.label}</span>
                      </div>
                    </td>
                    <td
                      className={`${tdClass} tnum whitespace-nowrap text-right font-medium ${
                        isMasuk ? "text-ok" : "text-ink"
                      }`}
                    >
                      {isMasuk ? "+" : "−"}
                      {formatNum(r.qty)}{" "}
                      <span className="text-[11px] font-normal text-ink-3">{unit}</span>
                      {partial && (
                        <span className="block text-[10.5px] font-normal text-ink-3">
                          sisa {formatNum(r.qtyLeft)}
                        </span>
                      )}
                      {habis && (
                        <span className="block text-[10.5px] font-normal text-ink-3">habis</span>
                      )}
                    </td>
                    {hasDurabCol && (
                      <td
                        className={`${tdClass} tnum whitespace-nowrap text-right ${
                          r.quality === null
                            ? "text-ink-3"
                            : r.quality <= 25
                              ? "font-medium text-bad"
                              : r.quality <= 50
                                ? "font-medium text-warn"
                                : "text-ink-2"
                        }`}
                      >
                        {r.quality === null ? "—" : `${r.quality}%`}
                      </td>
                    )}
                    <td className={`${tdClass} tnum whitespace-nowrap text-right text-ink-2`}>
                      {r.totalValue === null ? (
                        <span className="text-ink-3">—</span>
                      ) : (
                        <>
                          <div>{formatRp(r.totalValue)}</div>
                          <div className="text-[10.5px] text-ink-3">
                            {formatRp(r.unitPrice ?? 0)}/{unit.toLowerCase()}
                            {r.fund ? ` · ${fundLabel(r.fund)}` : ""}
                          </div>
                        </>
                      )}
                    </td>
                    <td className={`${tdClass} whitespace-nowrap text-ink-2`}>
                      {r.depositedBy ?? <span className="text-ink-3">—</span>}
                    </td>
                    <td className={`${tdClass} whitespace-nowrap text-ink-2`}>
                      {r.pj ?? <span className="text-ink-3">—</span>}
                    </td>
                    <td className={`${tdClass} whitespace-nowrap text-ink-2`}>
                      {r.buyer ?? <span className="text-ink-3">—</span>}
                    </td>
                    <td className={`${tdClass} max-w-[240px] truncate text-ink-2`} title={r.note ?? ""}>
                      {r.note ?? <span className="text-ink-3">—</span>}
                    </td>
                    <td className={`${tdClass} whitespace-nowrap text-right`}>
                      <div className="flex justify-end gap-0.5">
                        {onCopy && (
                          <IconButton label="Salin transaksi" onClick={() => onCopy(r)}>
                            <IconCopy size={14} />
                          </IconButton>
                        )}
                        {onDuplicate && (
                          <IconButton label="Duplikat transaksi" onClick={() => onDuplicate(r)}>
                            <IconDuplicate size={14} />
                          </IconButton>
                        )}
                        <IconButton label="Edit transaksi" onClick={() => onEdit(r)}>
                          <IconPencil size={14} />
                        </IconButton>
                        <IconButton label="Hapus transaksi" tone="danger" onClick={() => onDelete(r)}>
                          <IconTrash size={14} />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
