import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

export type AuthUser = {
  id: number;
  username: string;
  name: string;
};

type Fields = Record<string, string>;

function fail(fields: Fields): never {
  throw new ApiError(422, "Validasi gagal", fields);
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  try {
    const derived = scryptSync(password, salt, 64);
    const expected = Buffer.from(hexHash, "hex");
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/** Baca sesi user dari cookie. Mengembalikan null jika belum login atau akun nonaktif. */
export async function getSessionUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const payload = await verifySession(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.uid },
    select: { id: true, username: true, name: true, active: true },
  });
  if (!user || !user.active) return null;
  return { id: user.id, username: user.username, name: user.name };
}

export async function requireSessionUser(): Promise<AuthUser> {
  const user = await getSessionUser();
  if (!user) throw new ApiError(401, "Silakan login terlebih dahulu");
  return user;
}

export async function authenticateUser(usernameRaw: unknown, passwordRaw: unknown): Promise<AuthUser> {
  const errors: Fields = {};
  const username = typeof usernameRaw === "string" ? usernameRaw.trim().toLowerCase() : "";
  const password = typeof passwordRaw === "string" ? passwordRaw : "";

  if (!username) errors.username = "Username wajib diisi";
  if (!password) errors.password = "Password wajib diisi";
  if (Object.keys(errors).length) fail(errors);

  const user = await prisma.user.findUnique({
    where: { username },
    select: { id: true, username: true, name: true, passwordHash: true, active: true },
  });
  if (!user || !verifyPassword(password, user.passwordHash)) {
    throw new ApiError(401, "Username atau password salah");
  }
  if (!user.active) {
    throw new ApiError(403, "Akun dinonaktifkan. Hubungi admin.");
  }
  return { id: user.id, username: user.username, name: user.name };
}

// ---------- Manajemen akun (hanya oleh user yang sudah login) ----------

function validateUsername(raw: unknown, errors: Fields): string | undefined {
  if (typeof raw !== "string" || raw.trim() === "") {
    errors.username = "Username wajib diisi";
    return;
  }
  const username = raw.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    errors.username = "Username 3–32 karakter (huruf, angka, titik, _ atau -)";
    return;
  }
  return username;
}

function validateName(raw: unknown, errors: Fields): string | undefined {
  if (typeof raw !== "string" || raw.trim() === "") {
    errors.name = "Nama wajib diisi";
    return;
  }
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 60) {
    errors.name = "Nama 2–60 karakter";
    return;
  }
  return name;
}

function validatePassword(raw: unknown, errors: Fields): string | undefined {
  if (typeof raw !== "string" || raw.length < 6) {
    errors.password = "Password minimal 6 karakter";
    return;
  }
  if (raw.length > 100) {
    errors.password = "Password maksimal 100 karakter";
    return;
  }
  return raw;
}

export async function listUsers() {
  const rows = await prisma.user.findMany({
    orderBy: [{ id: "asc" }],
    select: { id: true, username: true, name: true, active: true, createdAt: true },
  });
  return rows.map((u) => ({
    id: u.id,
    username: u.username,
    name: u.name,
    active: u.active,
    createdAt: u.createdAt.toISOString(),
  }));
}

export async function createUserAccount(input: Record<string, unknown>) {
  const errors: Fields = {};
  const username = validateUsername(input.username, errors);
  const name = validateName(input.name, errors);
  const password = validatePassword(input.password, errors);
  if (Object.keys(errors).length) fail(errors);

  const existing = await prisma.user.findUnique({
    where: { username: username! },
    select: { id: true },
  });
  if (existing) {
    throw new ApiError(409, "Validasi gagal", { username: "Username sudah dipakai" });
  }

  const created = await prisma.user.create({
    data: {
      username: username!,
      name: name!,
      passwordHash: hashPassword(password!),
      active: true,
    },
    select: { id: true, username: true, name: true, active: true, createdAt: true },
  });

  return {
    id: created.id,
    username: created.username,
    name: created.name,
    active: created.active,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function updateUserAccount(
  id: number,
  input: Record<string, unknown>,
  actorId: number,
) {
  const current = await prisma.user.findUnique({
    where: { id },
    select: { id: true, username: true, name: true, active: true },
  });
  if (!current) throw new ApiError(404, "Akun tidak ditemukan");

  const errors: Fields = {};
  const data: { name?: string; active?: boolean; passwordHash?: string } = {};

  if ("name" in input) data.name = validateName(input.name, errors);
  if ("active" in input) {
    const nextActive = input.active !== false;
    if (!nextActive && id === actorId) {
      throw new ApiError(409, "Akun yang sedang dipakai login tidak bisa dinonaktifkan");
    }
    data.active = nextActive;
  }
  if ("password" in input && input.password !== undefined && input.password !== "") {
    const pwd = validatePassword(input.password, errors);
    if (pwd) data.passwordHash = hashPassword(pwd);
  }
  if (Object.keys(errors).length) fail(errors);
  if (Object.keys(data).length === 0) throw new ApiError(400, "Tidak ada perubahan");

  const updated = await prisma.user.update({
    where: { id },
    data,
    select: { id: true, username: true, name: true, active: true, createdAt: true },
  });
  return {
    id: updated.id,
    username: updated.username,
    name: updated.name,
    active: updated.active,
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function deleteUserAccount(id: number, actorId: number) {
  if (id === actorId) {
    throw new ApiError(409, "Akun yang sedang dipakai login tidak bisa dihapus");
  }
  const current = await prisma.user.findUnique({
    where: { id },
    select: { id: true, username: true },
  });
  if (!current) throw new ApiError(404, "Akun tidak ditemukan");

  const totalActive = await prisma.user.count({ where: { active: true, id: { not: id } } });
  if (totalActive === 0) {
    throw new ApiError(409, "Minimal harus ada 1 akun aktif");
  }

  await prisma.user.delete({ where: { id } });
  return { id: current.id, username: current.username };
}
