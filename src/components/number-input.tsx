"use client";

import { useRef, type ChangeEvent, type InputHTMLAttributes } from "react";
import { inputClass } from "@/components/ui";

/** 200000 -> "200.000". Hanya digit yang dipertahankan. */
export function formatNumberInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "onChange" | "min" | "max" | "step"
> & {
  value: string;
  onValueChange: (digits: string) => void;
};

/**
 * Input angka dengan pemisah ribuan gaya Indonesia ("200.000"). Nilai di state
 * tetap digit mentah ("200000") supaya aman di-Number() saat dikirim ke API.
 */
export function NumberInput({ value, onValueChange, className = inputClass, ...rest }: Props) {
  const ref = useRef<HTMLInputElement>(null);

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const caret = input.selectionStart ?? input.value.length;
    const digitsBefore = input.value.slice(0, caret).replace(/\D/g, "").length;
    const digits = input.value.replace(/\D/g, "");
    onValueChange(digits);

    // Kembalikan posisi kursor setelah titik ribuan disisipkan ulang.
    const formatted = formatNumberInput(digits);
    let pos = 0;
    let seen = 0;
    while (pos < formatted.length && seen < digitsBefore) {
      if (/\d/.test(formatted[pos])) seen += 1;
      pos += 1;
    }
    requestAnimationFrame(() => {
      ref.current?.setSelectionRange(pos, pos);
    });
  }

  return (
    <input
      {...rest}
      ref={ref}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      className={className}
      value={formatNumberInput(value)}
      onChange={handleChange}
    />
  );
}
