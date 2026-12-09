"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api-client";

const links = [
  { href: "/", label: "Struktur" },
  { href: "/anggota", label: "Anggota" },
  // Fitur WD di-cut sementara. Halaman disimpan di `central-t/disabled/wd-page.tsx`,
  // data wd_records tetap ada di database.
  { href: "/kegiatan", label: "Kegiatan" },
  { href: "/berangkas", label: "Berangkas" },
  { href: "/keuangan", label: "Keuangan" },
  { href: "/positions", label: "Jabatan" },
];

export function Nav() {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  if (pathname === "/login") return null;

  async function logout() {
    setLoggingOut(true);
    try {
      await api("/api/auth/logout", { method: "POST" });
    } finally {
      setLoggingOut(false);
      router.replace("/login");
      router.refresh();
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur">
      <div className="mx-auto flex h-[52px] max-w-[1400px] items-center justify-between gap-4 px-4">
        <Link href="/" className="flex items-center gap-2.5">
          <Image
            src="/logo.png"
            alt="Central T"
            width={250}
            height={360}
            unoptimized
            priority
            className="h-9 w-auto"
          />
          <span className="text-[15px] font-semibold tracking-[-0.01em]">Central T</span>
        </Link>

        <nav
          aria-label="Navigasi utama"
          className="no-scrollbar -mr-1 flex items-center gap-0.5 overflow-x-auto pr-1"
        >
          {links.map((l) => {
            const active = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`whitespace-nowrap rounded-[6px] px-2.5 py-1.5 text-[13px] transition-colors ${
                  active
                    ? "bg-ink text-white"
                    : "text-ink-2 hover:bg-surface-2 hover:text-ink"
                }`}
              >
                {l.label}
              </Link>
            );
          })}

          <span className="mx-1 h-4 w-px shrink-0 bg-line" aria-hidden="true" />

          <Link
            href="/akun"
            aria-current={pathname.startsWith("/akun") ? "page" : undefined}
            className={`whitespace-nowrap rounded-[6px] px-2.5 py-1.5 text-[13px] transition-colors ${
              pathname.startsWith("/akun")
                ? "bg-ink text-white"
                : "text-ink-2 hover:bg-surface-2 hover:text-ink"
            }`}
          >
            Akun
          </Link>

          <button
            type="button"
            onClick={logout}
            disabled={loggingOut}
            className="whitespace-nowrap rounded-[6px] px-2.5 py-1.5 text-[13px] text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-50"
          >
            {loggingOut ? "Keluar…" : "Keluar"}
          </button>
        </nav>
      </div>
    </header>
  );
}
