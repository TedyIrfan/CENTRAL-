import { formatNum } from "@/lib/format";

export type RingkasanItem = { label: string; value: number; unit: string; strong?: boolean };

/** Ringkasan angka mendatar (ke kanan), bukan daftar ke bawah. */
export function RingkasanStrip({ items }: { items: RingkasanItem[] }) {
  const cols =
    items.length >= 8
      ? "grid-cols-2 sm:grid-cols-4"
      : items.length >= 7
        ? "grid-cols-2 sm:grid-cols-4 lg:grid-cols-7"
        : "grid-cols-2 sm:grid-cols-4";

  return (
    <div className={`mb-4 grid ${cols} gap-px overflow-hidden rounded-card border border-line bg-line`}>
      {items.map((it) => (
        <div key={it.label} className="bg-surface px-3 py-2.5">
          <span className="block text-[11px] font-medium uppercase tracking-[0.08em] text-ink-3">
            {it.label}
          </span>
          <span className="tnum mt-0.5 block text-[19px] font-semibold leading-tight">
            {formatNum(it.value)}
            <span className="ml-1 text-[11px] font-normal text-ink-3">{it.unit}</span>
          </span>
        </div>
      ))}
    </div>
  );
}
