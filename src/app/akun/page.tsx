"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, ApiRequestError } from "@/lib/api-client";
import { Modal } from "@/components/modal";
import {
  Badge,
  Button,
  Field,
  IconButton,
  PageHeader,
  Panel,
  inputClass,
} from "@/components/ui";
import { IconCheck, IconPencil, IconPlus, IconTrash, IconX } from "@/components/icons";
import { useToast } from "@/components/toast";

type UserRow = {
  id: number;
  username: string;
  name: string;
  active: boolean;
  createdAt: string;
};

type Me = {
  id: number;
  username: string;
  name: string;
};

export default function AkunPage() {
  const toast = useToast();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [addErrors, setAddErrors] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);

  const [editUser, setEditUser] = useState<UserRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editActive, setEditActive] = useState(true);
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleting, setDeleting] = useState<UserRow | null>(null);

  const load = useCallback(async () => {
    try {
      const [usersRes, meRes] = await Promise.all([
        api<{ data: UserRow[] }>("/api/users"),
        api<{ data: Me | null }>("/api/auth/me"),
      ]);
      setUsers(usersRes.data);
      setMe(meRes.data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat data akun");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function addAccount(e: FormEvent) {
    e.preventDefault();
    setAddErrors({});
    setAdding(true);
    try {
      const res = await api<{ data: UserRow }>("/api/users", {
        method: "POST",
        body: { username, name, password },
      });
      toast(`Akun @${res.data.username} ditambahkan`);
      setUsername("");
      setName("");
      setPassword("");
      await load();
    } catch (err) {
      if (err instanceof ApiRequestError && err.fields) setAddErrors(err.fields);
      else toast(err instanceof Error ? err.message : "Gagal menambah akun", "error");
    } finally {
      setAdding(false);
    }
  }

  function startEdit(u: UserRow) {
    setEditUser(u);
    setEditName(u.name);
    setEditPassword("");
    setEditActive(u.active);
    setEditErrors({});
  }

  async function saveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editUser) return;
    setEditErrors({});
    setSavingEdit(true);
    try {
      const body: Record<string, unknown> = {
        name: editName,
        active: editActive,
      };
      if (editPassword.trim() !== "") body.password = editPassword;
      await api(`/api/users/${editUser.id}`, { method: "PATCH", body });
      toast(`Akun @${editUser.username} diperbarui`);
      setEditUser(null);
      await load();
    } catch (err) {
      if (err instanceof ApiRequestError && err.fields) setEditErrors(err.fields);
      else toast(err instanceof Error ? err.message : "Gagal menyimpan", "error");
    } finally {
      setSavingEdit(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    try {
      await api(`/api/users/${deleting.id}`, { method: "DELETE" });
      toast(`Akun @${deleting.username} dihapus`);
      setDeleting(null);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Gagal menghapus", "error");
      setDeleting(null);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Akun"
        description={me ? `Login sebagai ${me.name} (@${me.username})` : "Kelola akun login web"}
      />

      <Panel className="mb-4 p-4">
        <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-2">
          Tambah akun baru
        </h2>
        <form onSubmit={addAccount} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Username" error={addErrors.username}>
              <input
                className={inputClass}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="off"
              />
            </Field>
            <Field label="Nama" error={addErrors.name}>
              <input
                className={inputClass}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field label="Password" error={addErrors.password}>
              <input
                type="password"
                className={inputClass}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
            </Field>
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={adding}>
              <IconPlus size={14} /> {adding ? "Menambah…" : "Tambah akun"}
            </Button>
          </div>
        </form>
      </Panel>

      {error && (
        <div className="mb-3 flex items-center gap-2 rounded-field border border-bad/25 bg-bad-soft px-3 py-2 text-[12.5px] text-bad">
          {error}
          <button type="button" className="underline" onClick={load}>
            coba lagi
          </button>
        </div>
      )}

      {loading ? (
        <p className="text-[13px] text-ink-3">Memuat…</p>
      ) : (
        <Panel>
          <ul>
            {users.map((u) => {
              const isSelf = me?.id === u.id;
              return (
                <li
                  key={u.id}
                  className="border-b border-line/60 px-3.5 py-2.5 last:border-0"
                >
                  {editUser?.id === u.id ? (
                    <form onSubmit={saveEdit} className="space-y-2.5">
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <Field label="Nama" error={editErrors.name}>
                          <input
                            className={inputClass}
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            autoFocus
                          />
                        </Field>
                        <Field label="Password baru (kosongkan jika tetap)" error={editErrors.password}>
                          <input
                            type="password"
                            className={inputClass}
                            value={editPassword}
                            onChange={(e) => setEditPassword(e.target.value)}
                            autoComplete="new-password"
                          />
                        </Field>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-[12.5px] text-ink-2">
                          <input
                            type="checkbox"
                            className="h-3.5 w-3.5 accent-ink"
                            checked={editActive}
                            disabled={isSelf}
                            onChange={(e) => setEditActive(e.target.checked)}
                          />
                          Aktif
                        </label>
                        <div className="flex items-center gap-1">
                          <IconButton label="Simpan perubahan" type="submit" disabled={savingEdit}>
                            <IconCheck size={14} />
                          </IconButton>
                          <IconButton label="Batal" onClick={() => setEditUser(null)}>
                            <IconX size={14} />
                          </IconButton>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[13.5px] font-medium text-ink">{u.name}</span>
                          <span className="font-mono text-[11.5px] text-ink-3">@{u.username}</span>
                          {isSelf && <Badge className="text-ink">Anda</Badge>}
                          {!u.active && <Badge className="text-bad">Nonaktif</Badge>}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <IconButton label={`Edit @${u.username}`} onClick={() => startEdit(u)}>
                          <IconPencil size={14} />
                        </IconButton>
                        <IconButton
                          label={isSelf ? "Tidak bisa menghapus akun sendiri" : `Hapus @${u.username}`}
                          tone="danger"
                          disabled={isSelf}
                          onClick={() => setDeleting(u)}
                        >
                          <IconTrash size={14} />
                        </IconButton>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>
      )}

      {deleting && (
        <Modal title="Hapus akun?" onClose={() => setDeleting(null)}>
          <p className="text-[13px] text-ink-2">
            Akun <b className="text-ink">@{deleting.username}</b> ({deleting.name}) akan dihapus
            permanen.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button onClick={() => setDeleting(null)}>Batal</Button>
            <Button variant="danger" onClick={confirmDelete}>
              Hapus
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
