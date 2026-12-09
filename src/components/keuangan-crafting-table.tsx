import { IconButton, tableClass, tdClass, thClass, theadRowClass } from "@/components/ui";
import { IconPencil, IconTrash } from "@/components/icons";
import { formatNum, formatRp, formatTanggal } from "@/lib/format";
import { fundLabel, tone } from "@/lib/keuangan-format";
import type { CraftingRun } from "@/lib/types";

/** Tabel batch crafting: HPP bahan vs hasil jual, plus laba per batch. */
export function KeuanganCraftingTable({
  runs,
  onEdit,
  onDelete,
}: {
  runs: CraftingRun[];
  onEdit: (run: CraftingRun) => void;
  onDelete: (run: CraftingRun) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className={`${tableClass} min-w-[680px] print:min-w-0`}>
        <thead>
          <tr className={theadRowClass}>
            <th className={thClass}>Batch</th>
            <th className={thClass}>Tanggal</th>
            <th className={`${thClass} text-right`}>HPP</th>
            <th className={`${thClass} text-right`}>Jual</th>
            <th className={`${thClass} text-right`}>Laba</th>
            <th className={`${thClass} text-right print-hide`}>Aksi</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((r) => (
            <tr key={r.id} className="border-b border-line/60 last:border-0 hover:bg-surface-2/50">
              <td className={tdClass}>
                <span className="font-medium text-ink">{r.title}</span>
                <div className="text-[10.5px] text-ink-3">
                  {fundLabel(r.fund)}
                  {r.note ? ` · ${r.note}` : ""}
                </div>
                {r.costs.length > 0 && (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-[11px] text-ink-3 hover:text-ink">
                      Rincian biaya ({r.costs.length})
                    </summary>
                    <ul className="mt-1 space-y-0.5 text-[11px] text-ink-2">
                      {r.costs.map((c) => (
                        <li key={c.id}>
                          {c.itemName} · {formatNum(c.qty)} × {formatRp(c.unitPrice)} ={" "}
                          {formatRp(c.amount)}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </td>
              <td className={`${tdClass} tnum whitespace-nowrap text-ink-2`}>
                {formatTanggal(r.date)}
              </td>
              <td className={`${tdClass} tnum whitespace-nowrap text-right text-bad`}>
                {formatRp(r.expenseTotal)}
              </td>
              <td className={`${tdClass} tnum whitespace-nowrap text-right text-ok`}>
                {formatRp(r.saleTotal)}
              </td>
              <td className={`${tdClass} tnum whitespace-nowrap text-right font-semibold ${tone(r.laba)}`}>
                {formatRp(r.laba)}
              </td>
              <td className={`${tdClass} text-right print-hide`}>
                <div className="flex justify-end gap-0.5">
                  <IconButton label="Edit" onClick={() => onEdit(r)}>
                    <IconPencil size={14} />
                  </IconButton>
                  <IconButton label="Hapus" tone="danger" onClick={() => onDelete(r)}>
                    <IconTrash size={14} />
                  </IconButton>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
