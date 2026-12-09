"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui";
import { NumberInput } from "@/components/number-input";

type Props = {
  page: number;
  totalPages: number;
  total: number;
  /** Kata benda setelah angka total, mis. "unit" / "catatan" / "kegiatan". */
  unit: string;
  /** Catatan tambahan setelah unit, mis. " (terfilter)". */
  note?: string;
  onPageChange: (page: number) => void;
};

const jumpInputClass =
  "h-8 w-14 rounded-field border border-line-2 bg-surface px-2 text-center text-[12.5px] text-ink placeholder:text-ink-3 transition-colors hover:border-ink-3/60 focus:border-ink focus:outline-none";

/** Nomor halaman yang ditampilkan: 1, sekitar halaman aktif, dan halaman terakhir. */
function pageItems(current: number, max: number): (number | "gap")[] {
  if (max <= 7) return Array.from({ length: max }, (_, i) => i + 1);

  const wanted = new Set([1, max, current - 1, current, current + 1]);
  if (current <= 3) {
    wanted.add(2).add(3);
  }
  if (current >= max - 2) {
    wanted.add(max - 1).add(max - 2);
  }

  const nums = [...wanted].filter((n) => n >= 1 && n <= max).sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  let prev = 0;
  for (const n of nums) {
    if (prev !== 0 && n - prev > 1) out.push("gap");
    out.push(n);
    prev = n;
  }
  return out;
}

export function Pagination({ page, totalPages, total, unit, note = "", onPageChange }: Props) {
  const maxPage = Math.max(1, totalPages);
  const current = Math.min(Math.max(1, page), maxPage);
  const [jump, setJump] = useState("");

  function go(next: number) {
    const clamped = Math.min(Math.max(1, Math.trunc(next)), maxPage);
    if (clamped !== page) onPageChange(clamped);
  }

  function submitJump(e: FormEvent) {
    e.preventDefault();
    const n = Number(jump);
    if (!jump || !Number.isFinite(n) || n < 1) return;
    go(n);
    setJump("");
  }

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-ink-3">
      <span className="tnum">
        {total} {unit}
        {note} · halaman {current} dari {maxPage}
      </span>

      <nav aria-label="Navigasi halaman" className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" disabled={current <= 1} onClick={() => go(current - 1)}>
          Sebelumnya
        </Button>

        {pageItems(current, maxPage).map((item, i) =>
          item === "gap" ? (
            <span key={`gap-${i}`} aria-hidden="true" className="px-1 text-ink-3">
              …
            </span>
          ) : (
            <Button
              key={item}
              size="sm"
              variant={item === current ? "primary" : "secondary"}
              aria-current={item === current ? "page" : undefined}
              aria-label={`Halaman ${item}`}
              className="min-w-8 px-2"
              onClick={() => go(item)}
            >
              {item}
            </Button>
          ),
        )}

        <Button size="sm" disabled={current >= maxPage} onClick={() => go(current + 1)}>
          Berikutnya
        </Button>

        <form onSubmit={submitJump} className="ml-1 flex items-center gap-1">
          <NumberInput
            value={jump}
            onValueChange={setJump}
            placeholder="No."
            aria-label="Lompat ke halaman"
            className={jumpInputClass}
          />
          <Button type="submit" size="sm" disabled={!jump}>
            Ke
          </Button>
        </form>
      </nav>
    </div>
  );
}
