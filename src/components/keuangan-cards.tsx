import { Panel } from "@/components/ui";
import { formatRp } from "@/lib/format";
import { fundLabel, tone } from "@/lib/keuangan-format";
import type { FinanceFund, FundSummary } from "@/lib/types";

/** Ringkasan satu kantong keuangan (Uang Putih / Uang Merah). */
export function FundCard({ fund, summary }: { fund: FinanceFund; summary: FundSummary }) {
  return (
    <Panel>
      <div className="flex items-center justify-between border-b border-line bg-surface-2/70 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${fund === "UANG_MERAH" ? "bg-bad" : "bg-ink"}`} />
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2">
            {fundLabel(fund)}
          </h2>
        </div>
        <span className="tnum text-[10.5px] text-ink-3">kas {formatRp(summary.kas)}</span>
      </div>
      <div className="px-3 py-2.5">
        <div className="mb-2.5 flex items-baseline justify-between gap-2 border-b border-line/70 pb-2">
          <span className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-ink-3">
            Laba bersih
          </span>
          <span className={`tnum text-[17px] font-semibold ${tone(summary.labaBersih)}`}>
            {formatRp(summary.labaBersih)}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          <Metric label="Pengeluaran" value={summary.pengeluaran} tone="text-bad" />
          <Metric label="Penjualan" value={summary.penjualan} tone="text-ok" />
          <Metric label="Laba kotor" value={summary.labaKotor} tone={tone(summary.labaKotor)} />
          <Metric label="Kas bersih" value={summary.kas} />
          <Metric label="Hutang" value={summary.hutang} tone="text-warn" />
        </div>
      </div>
    </Panel>
  );
}

/** Ringkasan gabungan kedua kantong untuk sidebar kanan. */
export function TotalSummaryCard({ periodLabel, total }: { periodLabel: string; total: FundSummary }) {
  return (
    <Panel>
      <div className="border-b border-line bg-surface-2/70 px-3 py-2">
        <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-3">
          Laba bersih gabungan · {periodLabel}
        </div>
        <div className={`tnum mt-0.5 text-[21px] font-semibold leading-tight ${tone(total.labaBersih)}`}>
          {formatRp(total.labaBersih)}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-2 px-3 py-2.5">
        <Mini label="Pengeluaran" value={total.pengeluaran} tone="text-bad" />
        <Mini label="Penjualan" value={total.penjualan} tone="text-ok" />
        <Mini label="Kas" value={total.kas} />
        <Mini label="Hutang" value={total.hutang} tone="text-warn" />
      </div>
    </Panel>
  );
}

function Metric({
  label,
  value,
  tone: valueTone = "text-ink",
  strong = false,
}: {
  label: string;
  value: number;
  tone?: string;
  strong?: boolean;
}) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-ink-3">{label}</div>
      <div className={`tnum truncate text-[12.5px] ${strong ? "font-semibold" : "font-medium"} ${valueTone}`}>
        {formatRp(value)}
      </div>
    </div>
  );
}

/** Angka ringkas di panel total gabungan. */
export function Mini({ label, value, tone: valueTone = "text-ink" }: { label: string; value: number; tone?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] uppercase tracking-[0.06em] text-ink-3">{label}</div>
      <div className={`tnum truncate text-[12.5px] font-medium ${valueTone}`}>{formatRp(value)}</div>
    </div>
  );
}
