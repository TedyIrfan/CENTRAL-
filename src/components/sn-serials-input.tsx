"use client";

import { inputClass } from "@/components/ui";

/** Hitung SN dari textarea: dipisah spasi, koma, titik-koma, atau pipa. */
export function countSerials(value: string): number {
  return value.split(/[\s,;|]+/).filter(Boolean).length;
}

/** Textarea SN yang dipakai bersama oleh modal barang masuk & keluar senjata. */
export function SnSerialsInput({
  value,
  onChange,
  unit,
}: {
  value: string;
  onChange: (value: string) => void;
  unit: string;
}) {
  const count = countSerials(value);
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] font-medium text-ink-2">
        SN <span className="font-normal text-ink-3">(wajib)</span>
      </span>
      <textarea
        className={`${inputClass} min-h-[130px] resize-y font-mono text-[12px]`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={" Tempel SN bisa lebih dari satu"}
        autoFocus
      />
      <span className="mt-1 block text-[11.5px] text-ink-3">
        {count > 0
          ? `${count} SN terbaca · ${unit}`
          : "Belum ada SN — barang masuk dan keluar wajib memakai SN."}
      </span>
    </label>
  );
}
