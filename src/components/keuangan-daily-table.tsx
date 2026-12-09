import { Panel, tableClass, tdClass, thClass, theadRowClass } from "@/components/ui";
import { formatHari, formatRp } from "@/lib/format";
import { tone } from "@/lib/keuangan-format";
import type { FinanceDaySummary } from "@/lib/types";

/** Rekap aktivitas keuangan per hari (untuk tab Mingguan & ringkas Bulanan). */
export function KeuanganDailyTable({
  title,
  subtitle,
  days,
  onPickDay,
}: {
  title: string;
  subtitle?: string;
  days: FinanceDaySummary[];
  onPickDay: (isoDate: string) => void;
}) {
  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/70 px-3 py-2">
        <div>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2">
            {title}
          </h2>
          {subtitle ? <p className="text-[10.5px] text-ink-3">{subtitle}</p> : null}
        </div>
        <span className="text-[10.5px] text-ink-3">Klik tanggal untuk lihat harian</span>
      </div>

      <div className="overflow-x-auto">
        <table className={`${tableClass} min-w-[640px]`}>
          <thead>
            <tr className={theadRowClass}>
              <th className={thClass}>Hari / Tanggal</th>
              <th className={`${thClass} text-right`}>Tx</th>
              <th className={`${thClass} text-right`}>Pengeluaran</th>
              <th className={`${thClass} text-right`}>Penjualan</th>
              <th className={`${thClass} text-right`}>Kas</th>
              <th className={`${thClass} text-right`}>Hutang</th>
              <th className={`${thClass} text-right`}>Laba Bersih</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => {
              const empty = d.txCount === 0;
              return (
                <tr
                  key={d.date}
                  onClick={() => onPickDay(d.date)}
                  className={`cursor-pointer border-b border-line/60 last:border-0 transition-colors hover:bg-surface-2/60 ${
                    empty ? "text-ink-3" : ""
                  }`}
                >
                  <td className={`${tdClass} whitespace-nowrap font-medium ${empty ? "text-ink-3" : "text-ink"}`}>
                    {formatHari(d.date)}
                  </td>
                  <td className={`${tdClass} tnum text-right text-ink-2`}>
                    {d.txCount || "—"}
                  </td>
                  <td className={`${tdClass} tnum whitespace-nowrap text-right ${d.pengeluaran ? "text-bad" : "text-ink-3"}`}>
                    {d.pengeluaran ? formatRp(d.pengeluaran) : "—"}
                  </td>
                  <td className={`${tdClass} tnum whitespace-nowrap text-right ${d.penjualan ? "text-ok" : "text-ink-3"}`}>
                    {d.penjualan ? formatRp(d.penjualan) : "—"}
                  </td>
                  <td className={`${tdClass} tnum whitespace-nowrap text-right ${d.kas ? "text-ink" : "text-ink-3"}`}>
                    {d.kas ? formatRp(d.kas) : "—"}
                  </td>
                  <td className={`${tdClass} tnum whitespace-nowrap text-right ${d.hutang ? "text-warn" : "text-ink-3"}`}>
                    {d.hutang ? formatRp(d.hutang) : "—"}
                  </td>
                  <td
                    className={`${tdClass} tnum whitespace-nowrap text-right font-semibold ${
                      empty ? "text-ink-3" : tone(d.labaBersih)
                    }`}
                  >
                    {empty ? "—" : formatRp(d.labaBersih)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
