import { useEffect, useRef } from "react";
import Link from "next/link";
import { VAULT_STATUS_OPTIONS, type VaultItem } from "@/lib/types";
import { IconButton, Panel, tableClass, tdClass, thClass, theadRowClass } from "@/components/ui";
import { IconCopy, IconDuplicate, IconPencil, IconTrash } from "@/components/icons";
import { formatRp, formatTanggal } from "@/lib/format";

/** Tabel unit senjata per nomor seri (satu SN = satu unit) dengan ceklis & aksi cepat salin. */
export function SnUnitTable({
  items,
  search,
  showWeaponName = false,
  selectedIds,
  onToggle,
  onToggleAll,
  onCopy,
  onDuplicate,
  onEdit,
  onDelete,
}: {
  items: VaultItem[];
  search: string;
  showWeaponName?: boolean;
  selectedIds?: Set<number>;
  onToggle?: (id: number) => void;
  onToggleAll?: () => void;
  onCopy?: (item: VaultItem) => void;
  onDuplicate?: (item: VaultItem) => void;
  onEdit: (item: VaultItem) => void;
  onDelete: (item: VaultItem) => void;
}) {
  const selectable = Boolean(selectedIds && onToggle);
  const selectedCount = selectable ? items.filter((it) => selectedIds!.has(it.id)).length : 0;
  const allSelected = selectable && items.length > 0 && selectedCount === items.length;
  const someSelected = selectable && selectedCount > 0 && selectedCount < items.length;

  const masterRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (masterRef.current) masterRef.current.indeterminate = someSelected;
  }, [someSelected]);

  return (
    <Panel>
      <div className="overflow-x-auto">
        <table className={`${tableClass} ${showWeaponName ? "min-w-[1320px]" : "min-w-[1240px]"}`}>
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
                    aria-label="Pilih semua unit di halaman ini"
                  />
                </th>
              )}
              {showWeaponName && <th className={thClass}>Barang</th>}
              <th className={thClass}>SN</th>
              <th className={thClass}>Tgl masuk</th>
              <th className={thClass}>Tgl keluar</th>
              <th className={thClass}>Nama setor</th>
              <th className={thClass}>Penanggung jawab</th>
              <th className={`${thClass} text-right`}>Durab</th>
              <th className={thClass}>Status</th>
              <th className={thClass}>Catatan</th>
              <th className={thClass}>Pembeli</th>
              <th className={`${thClass} text-right`}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => {
              const s = VAULT_STATUS_OPTIONS.find((o) => o.value === it.status);
              const out = ["TERJUAL", "DIPINJAM", "JAMINAN", "HILANG", "DILOOTING", "RUSAK"].includes(it.status);
              const allocated = it.status === "DIALOKASIKAN";
              // Keluar / dialokasikan → yang menangani; masih di gudang → yang memasukkan.
              const pj = out || allocated
                ? (it.releasedBy ?? it.holder ?? null)
                : (it.holder ?? it.enteredBy ?? null);
              // Nama pembeli/pemegang relevan untuk unit yang keluar atau sedang di-hold.
              const buyer = out || allocated ? it.holder : null;
              const checked = selectable ? selectedIds!.has(it.id) : false;

              return (
                <tr
                  key={it.id}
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
                        onChange={() => onToggle?.(it.id)}
                        aria-label={`Pilih ${it.serialNumber ?? it.name}`}
                      />
                    </td>
                  )}
                  {showWeaponName && (
                    <td className={`${tdClass} whitespace-nowrap font-medium`}>
                      {it.itemId ? (
                        <Link
                          href={`/berangkas/senjata/${it.itemId}`}
                          className="text-ink hover:underline"
                        >
                          <Highlight text={it.name} query={search} />
                        </Link>
                      ) : (
                        <Highlight text={it.name} query={search} />
                      )}
                    </td>
                  )}
                  <td className={`${tdClass} whitespace-nowrap font-mono text-[11.5px] text-ink`}>
                    <Highlight text={it.serialNumber ?? "—"} query={search} />
                  </td>
                  <td className={`${tdClass} tnum whitespace-nowrap text-ink-2`}>
                    {formatTanggal(it.acquiredAt)}
                  </td>
                  <td className={`${tdClass} tnum whitespace-nowrap text-ink-2`}>
                    {formatTanggal(it.leftAt)}
                  </td>
                  <td className={`${tdClass} whitespace-nowrap text-ink-2`}>
                    {it.depositedBy ? (
                      <Highlight text={it.depositedBy} query={search} />
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </td>
                  <td className={`${tdClass} whitespace-nowrap text-ink-2`}>
                    {pj ? <Highlight text={pj} query={search} /> : <span className="text-ink-3">—</span>}
                    {out && it.enteredBy && (
                      <span className="block text-[10.5px] font-normal text-ink-3">
                        masuk: <Highlight text={it.enteredBy} query={search} />
                      </span>
                    )}
                  </td>
                  <td className={`${tdClass} tnum whitespace-nowrap text-right text-ink-2`}>
                    {it.durability === null ? "—" : `${it.durability}%`}
                  </td>
                  <td className={tdClass}>
                    <span className={`font-medium ${s?.textClass ?? "text-ink-2"}`}>
                      {s?.label ?? it.status}
                    </span>
                  </td>
                  <td className={`${tdClass} max-w-[260px] truncate text-ink-2`} title={it.note ?? ""}>
                    {it.note ? <Highlight text={it.note} query={search} /> : <span className="text-ink-3">—</span>}
                  </td>
                  <td className={`${tdClass} whitespace-nowrap text-ink-2`}>
                    {buyer ? (
                      <Highlight text={buyer} query={search} />
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                    {(out || allocated) && it.salePrice !== null && (
                      <span className="block tnum text-[10.5px] font-normal text-ink-3">
                        {formatRp(it.salePrice)}
                      </span>
                    )}
                  </td>
                  <td className={`${tdClass} text-right`}>
                    <div className="flex justify-end gap-0.5">
                      {onCopy && (
                        <IconButton label={`Salin ${it.serialNumber ?? it.name}`} onClick={() => onCopy(it)}>
                          <IconCopy size={14} />
                        </IconButton>
                      )}
                      {onDuplicate && (
                        <IconButton label={`Duplikat ${it.serialNumber ?? it.name}`} onClick={() => onDuplicate(it)}>
                          <IconDuplicate size={14} />
                        </IconButton>
                      )}
                      <IconButton label="Edit" onClick={() => onEdit(it)}>
                        <IconPencil size={14} />
                      </IconButton>
                      <IconButton label="Hapus" tone="danger" onClick={() => onDelete(it)}>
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
    </Panel>
  );
}

/** Tandai potongan teks yang cocok dengan pencarian. */
function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const at = text.toLowerCase().indexOf(q.toLowerCase());
  if (at === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-[2px] bg-warn-soft px-0.5 text-ink">
        {text.slice(at, at + q.length)}
      </mark>
      {text.slice(at + q.length)}
    </>
  );
}
