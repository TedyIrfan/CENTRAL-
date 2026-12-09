"use client";

import { useState, type FormEvent } from "react";
import { api, ApiRequestError } from "@/lib/api-client";
import { STATUS_OPTIONS, type GroupMember, type MemberStatus, type Position } from "@/lib/types";
import { Modal } from "@/components/modal";
import { Field, inputClass, selectClass } from "@/components/ui";
import { useToast } from "@/components/toast";

export type EditingMember = GroupMember & { positionId: number };

export function MemberForm({
  positions,
  member,
  defaultPositionId,
  lockPosition = false,
  onClose,
  onSaved,
}: {
  positions: Position[];
  member?: EditingMember;
  defaultPositionId?: number;
  lockPosition?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(member?.name ?? "");
  const [positionId, setPositionId] = useState<number | "">(
    member?.positionId ?? defaultPositionId ?? positions[0]?.id ?? "",
  );
  const fixedNew = !member && lockPosition;

  const [hex, setHex] = useState(member?.hex ?? "");
  const [discordId, setDiscordId] = useState(member?.discordId ?? "");
  const [status, setStatus] = useState<MemberStatus>(
    fixedNew ? "AKTIF" : (member?.status ?? "AKTIF"),
  );
  const [statusTouched, setStatusTouched] = useState(false);
  const [autoStatus, setAutoStatus] = useState<MemberStatus | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Pindah jabatan manual mengikuti aturan tombol naik/turun: turun -> Diturunkan,
  // naik dari Diturunkan -> Aktif. Selama admin belum mengubah status sendiri.
  function changePosition(nextId: number) {
    setPositionId(nextId);
    if (!member || statusTouched) return;

    const from = positions.find((p) => p.id === member.positionId);
    const to = positions.find((p) => p.id === nextId);
    if (!from || !to) return;

    if (nextId === member.positionId) {
      setStatus(member.status);
      setAutoStatus(null);
    } else if (to.sortOrder > from.sortOrder) {
      setStatus("DITURUNKAN");
      setAutoStatus("DITURUNKAN");
    } else if (to.sortOrder < from.sortOrder && status === "DITURUNKAN") {
      setStatus("AKTIF");
      setAutoStatus("AKTIF");
    } else {
      setAutoStatus(null);
    }
  }

  const autoStatusLabel = autoStatus
    ? STATUS_OPTIONS.find((s) => s.value === autoStatus)?.label
    : undefined;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    const body = { name, positionId, hex, discordId, status };
    try {
      if (member) {
        await api(`/api/members/${member.id}`, { method: "PATCH", body });
        toast(`${name.trim()} diperbarui`);
      } else {
        await api("/api/members", { method: "POST", body });
        toast(`${name.trim()} ditambahkan`);
      }
      onSaved();
    } catch (err) {
      if (err instanceof ApiRequestError && err.fields) setErrors(err.fields);
      else toast(err instanceof Error ? err.message : "Gagal menyimpan", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={member ? "Edit anggota" : "Tambah anggota"} onClose={onClose} size="lg" hideClose>
      <form onSubmit={submit} className="space-y-3">
        {fixedNew ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nama" error={errors.name}>
              <input
                className={inputClass}
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </Field>
            <Field label="Jabatan" error={errors.positionId}>
              <select
                className={selectClass}
                value={positionId}
                disabled
                onChange={(e) => changePosition(Number(e.target.value))}
              >
                {positions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        ) : (
          <>
            <Field label="Nama" error={errors.name}>
              <input
                className={inputClass}
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Jabatan" error={errors.positionId}>
                <select
                  className={selectClass}
                  value={positionId}
                  onChange={(e) => changePosition(Number(e.target.value))}
                >
                  {positions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Status"
                error={errors.status}
                hint={
                  autoStatus ? `Otomatis jadi "${autoStatusLabel}" karena jabatan berubah.` : undefined
                }
              >
                <select
                  className={selectClass}
                  value={status}
                  onChange={(e) => {
                    setStatusTouched(true);
                    setAutoStatus(null);
                    setStatus(e.target.value as MemberStatus);
                  }}
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Steam Hex" error={errors.hex}>
            <input
              className={`${inputClass} font-mono`}
              value={hex}
              onChange={(e) => setHex(e.target.value)}
            />
          </Field>
          <Field label="ID Discord" error={errors.discordId}>
            <input
              className={`${inputClass} font-mono`}
              value={discordId}
              onChange={(e) => setDiscordId(e.target.value)}
            />
          </Field>
        </div>

        <div className="flex justify-end gap-4 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer bg-transparent p-0 text-[13px] font-medium text-ink-3 transition-colors hover:text-ink"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="cursor-pointer bg-transparent p-0 text-[13px] font-semibold text-ink transition-colors hover:text-ink/75 disabled:pointer-events-none disabled:opacity-40"
          >
            {saving ? "Menyimpan…" : "Simpan"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
