"use client";

import { useState } from "react";
import { Modal } from "@/components/modal";
import { Button, Field, inputClass } from "@/components/ui";
import type { StokNames } from "@/lib/berangkas-pdf";

export function StokPrintModal({
  count, pending, error, onClose, onPrint,
}: {
  count: number;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onPrint: (names: StokNames) => void;
}) {
  const [pimpinan, setPimpinan] = useState("");
  const [penanggungJawab, setPenanggungJawab] = useState("");
  const [printError, setPrintError] = useState("");
  const ready = !pending && !error && count > 0 && !!pimpinan.trim() && !!penanggungJawab.trim();

  return (
    <Modal title="Cetak stok Berangkas" onClose={onClose}>
      <form
        autoComplete="off"
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!ready) return;
          try {
            onPrint({ pimpinan: pimpinan.trim(), penanggungJawab: penanggungJawab.trim() });
          } catch {
            setPrintError("Dialog cetak gagal dibuka. Silakan coba lagi.");
          }
        }}
      >
        <p className="text-[13px] text-ink-2" role="status">
          {error ? "Stok gagal dimuat. Tutup formulir dan muat ulang data."
            : pending ? "Memuat stok…"
            : !count ? "Tidak ada barang untuk dicetak. Coba ubah filter."
            : `${count} jenis barang akan dicetak tanpa harga. Isi kedua nama untuk ditampilkan di bagian atas PDF.`}
        </p>
        <Field label="Nama Pimpinan">
          <input className={inputClass} required maxLength={100} value={pimpinan}
            onChange={(event) => setPimpinan(event.target.value)} />
        </Field>
        <Field label="Nama Penanggung Jawab (PJ)">
          <input className={inputClass} required maxLength={100} value={penanggungJawab}
            onChange={(event) => setPenanggungJawab(event.target.value)} />
        </Field>
        {printError && <p role="alert" className="text-[12px] text-bad">{printError}</p>}
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button type="button" onClick={onClose}>Batal</Button>
          <Button type="submit" variant="primary" disabled={!ready}>Lanjut cetak</Button>
        </div>
      </form>
    </Modal>
  );
}
