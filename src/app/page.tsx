"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { AnimatePresence, MotionConfig } from "motion/react";
import {
  Plus,
  Search,
  X,
} from "lucide-react";
import { api } from "@/lib/api-client";
import type { GroupMember, PositionGroup } from "@/lib/types";
import { MemberForm, type EditingMember } from "@/components/member-form";
import { Modal } from "@/components/modal";
import { Button, EmptyState, PageHeader, Panel } from "@/components/ui";
import { useToast } from "@/components/toast";
import { StrukturInspector } from "@/components/struktur-inspector";
import { RankIcon, StrukturMemberCard } from "@/components/struktur-member-card";
import { tierTheme } from "@/lib/struktur-theme";

type FormState = { member?: EditingMember; defaultPositionId?: number } | null;

export default function StrukturPage() {
  const toast = useToast();
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const animatedOnceRef = useRef(false);
  const animCtxRef = useRef<gsap.Context | null>(null);

  const [groups, setGroups] = useState<PositionGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [flashId, setFlashId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState<FormState>(null);
  const [deleting, setDeleting] = useState<GroupMember | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api<{ data: PositionGroup[] }>("/api/members/grouped");
      setGroups(res.data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  // Pintasan keyboard: "/" fokus cari, "Esc" bersihkan seleksi / pencarian.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (e.key === "/" && !inInput && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape") {
        if (document.activeElement === searchRef.current && query) {
          setQuery("");
        } else if (selectedId !== null && !form && !deleting) {
          setSelectedId(null);
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [query, selectedId, form, deleting]);

  // Reset penanda animasi saat keluar dari halaman (termasuk React <Activity> di Next.js 16),
  // supaya ketika kembali dari /anggota atau halaman lain, animasi masuk diputar lagi.
  useEffect(() => {
    return () => {
      animCtxRef.current?.revert();
      animCtxRef.current = null;
      animatedOnceRef.current = false;
    };
  }, []);

  // Koreografi masuk halus GSAP untuk bagan piramida saat baru dibuka atau kembali dari halaman lain.
  useLayoutEffect(() => {
    if (loading || groups.length === 0 || animatedOnceRef.current || !rootRef.current) return;
    animatedOnceRef.current = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    animCtxRef.current?.revert();
    animCtxRef.current = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.fromTo(
        ".gsap-tier",
        { opacity: 0, y: 20, scale: 0.975 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.45,
          stagger: 0.08,
          clearProps: "transform,opacity",
        },
      )
        .fromTo(
          ".gsap-connector",
          { opacity: 0, scaleY: 0, transformOrigin: "top center" },
          {
            opacity: 1,
            scaleY: 1,
            duration: 0.25,
            stagger: 0.08,
            clearProps: "transform,opacity",
          },
          0.08,
        )
        .fromTo(
          ".gsap-member",
          { opacity: 0, y: 8, scale: 0.96 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.3,
            stagger: { amount: 0.32, from: "start" },
            ease: "power2.out",
            clearProps: "transform,opacity",
          },
          0.12,
        );
    }, rootRef);
  }, [loading, groups.length]);

  // Highlight pop GSAP saat anggota baru pindah jabatan.
  useEffect(() => {
    if (!flashId || !rootRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = rootRef.current.querySelector(`[data-member-id="${flashId}"]`);
    if (!el) return;
    const tween = gsap.fromTo(
      el,
      { scale: 0.94 },
      { scale: 1, duration: 0.45, ease: "back.out(2.4)", clearProps: "transform" },
    );
    return () => {
      tween.kill();
    };
  }, [flashId, groups]);

  const total = useMemo(
    () => groups.reduce((n, g) => n + g.members.length, 0),
    [groups],
  );

  let selected: { member: GroupMember; position: PositionGroup; tierIndex: number } | null = null;
  if (selectedId !== null) {
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      const member = g.members.find((m) => m.id === selectedId);
      if (member) {
        selected = { member, position: g, tierIndex: i };
        break;
      }
    }
  }

  const q = query.trim().toLowerCase();
  const filtering = Boolean(q);

  const visibleGroups = groups
    .map((g, tierIndex) => {
      const filteredMembers = g.members.filter((m) => {
        if (!q) return true;
        return m.name.toLowerCase().includes(q) || (m.hex ?? "").toLowerCase().includes(q);
      });
      return {
        ...g,
        tierIndex,
        totalInTier: g.members.length,
        activeInTier: g.members.filter((m) => m.status === "AKTIF").length,
        members: filteredMembers,
      };
    })
    .filter((g) => (filtering ? g.members.length > 0 : true));

  const visibleTotal = visibleGroups.reduce((n, g) => n + g.members.length, 0);
  const firstPositionId = groups[0]?.id;
  const lastPositionId = groups[groups.length - 1]?.id;

  function selectMember(memberId: number) {
    setSelectedId((prev) => (prev === memberId ? null : memberId));
  }

  async function move(member: GroupMember, dir: "promote" | "demote") {
    setBusy(true);
    try {
      const res = await api<{ data: { position: { name: string } } }>(
        `/api/members/${member.id}/${dir}`,
        { method: "POST" },
      );
      setFlashId(member.id);
      await load();
      toast(
        `${member.name} ${dir === "promote" ? "naik" : "turun"} ke ${res.data.position.name}`,
      );
      setTimeout(() => setFlashId((id) => (id === member.id ? null : id)), 1100);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Gagal", "error");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    try {
      await api(`/api/members/${deleting.id}`, { method: "DELETE" });
      toast(`${deleting.name} dihapus`);
      if (selectedId === deleting.id) setSelectedId(null);
      setDeleting(null);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Gagal menghapus", "error");
    }
  }

  function copy(text: string, label = "Teks") {
    navigator.clipboard?.writeText(text).then(
      () => toast(`${label} disalin`),
      () => toast("Gagal menyalin", "error"),
    );
  }

  const gridClass = "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6";

  return (
    <MotionConfig reducedMotion="user">
      <div ref={rootRef}>
        <PageHeader
          title="Struktur"
          description={
            loading
              ? "Memuat struktur organisasi…"
              : filtering
                ? `Menampilkan ${visibleTotal} dari ${total} anggota`
                : `${total} anggota · ${groups.length} tingkat jabatan · urut dari tertinggi ke terendah`
          }
          actions={
            <div className="relative w-full sm:w-56">
              <Search
                size={14}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3"
              />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama atau hex…"
                aria-label="Cari anggota"
                className="h-9 w-full rounded-field border border-line-2 bg-surface pl-8 pr-7 text-[12.5px] text-ink placeholder:text-ink-3 transition-colors hover:border-ink-3/60 focus:border-ink focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Hapus pencarian"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-3 hover:bg-surface-2 hover:text-ink"
                >
                  <X size={13} />
                </button>
              ) : (
                <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-surface-2 px-1 font-mono text-[10px] text-ink-3 sm:inline">
                  /
                </kbd>
              )}
            </div>
          }
        />

        {error && (
          <div className="mb-3 flex items-center gap-2 rounded-field border border-bad/25 bg-bad-soft px-3 py-2 text-[12.5px] text-bad">
            {error}
            <button type="button" className="underline" onClick={() => load()}>
              coba lagi
            </button>
          </div>
        )}

        <div>
          <div className="min-w-0">
            {loading ? (
              <div className="space-y-3">
                {[0, 1, 2, 3].map((row) => (
                  <Panel key={row} className="p-4">
                    <div className="mb-3 flex items-center gap-2">
                      <div className="h-5 w-24 animate-pulse rounded-md bg-surface-2" />
                      <div className="h-4 w-16 animate-pulse rounded-md bg-surface-2" />
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                      {[0, 1, 2, 3].map((chip) => (
                        <div key={chip} className="h-12 animate-pulse rounded-field bg-surface-2" />
                      ))}
                    </div>
                  </Panel>
                ))}
              </div>
            ) : visibleGroups.length === 0 ? (
              <Panel className="p-4">
                <EmptyState
                  title="Tidak ada anggota yang cocok"
                  action={
                    <Button size="sm" onClick={() => setQuery("")}>
                      Reset pencarian
                    </Button>
                  }
                >
                  {`Tidak ada anggota yang cocok dengan “${query}”.`}
                </EmptyState>
              </Panel>
            ) : (
              <div className="flex flex-col items-center">
                {visibleGroups.map((g, visIdx) => {
                  const theme = tierTheme(g.tierIndex);
                  const isLeaderTier = g.tierIndex <= 1 && g.totalInTier <= 6;
                  const canAddHere =
                    g.name.trim().toUpperCase() === "LIL HOMIES" ||
                    (!groups.some((p) => p.name.trim().toUpperCase() === "LIL HOMIES") &&
                      g.id === lastPositionId);
                  // Lebar container makin lega untuk tingkatan yang lebih banyak anggotanya (efek piramida alami!)
                  const maxWidthClass =
                    g.members.length <= 2
                      ? "max-w-[540px]"
                      : g.members.length <= 4
                        ? "max-w-[780px]"
                        : "max-w-full";

                  return (
                    <div
                      key={g.id}
                      id={`tier-${g.id}`}
                      className="gsap-tier flex w-full flex-col items-center"
                    >
                      {/* Garis penghubung vertikal dari jabatan di atasnya */}
                      {visIdx > 0 && (
                        <div className="gsap-connector flex flex-col items-center py-0.5" aria-hidden="true">
                          <div className="h-5 w-px bg-line-2" />
                          <div className="h-1.5 w-1.5 rounded-full bg-ink/40" />
                          <div className="h-2.5 w-px bg-line-2" />
                        </div>
                      )}

                      <div
                        className={`w-full ${maxWidthClass} overflow-hidden rounded-card border border-line bg-surface shadow-[0_1px_4px_rgba(20,19,15,0.04)]`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/80 bg-surface px-3.5 py-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.07em] ${theme.badgeBg} ${theme.badgeText} ${theme.badgeBorder}`}
                            >
                              <RankIcon name={theme.icon} size={12} />
                              {g.name}
                            </span>
                            <span className="tnum text-[11.5px] text-ink-3">
                              {g.activeInTier}/{g.totalInTier} aktif
                            </span>
                          </div>
                          {canAddHere && (
                            <button
                              type="button"
                              onClick={() => setForm({ defaultPositionId: g.id })}
                              className="inline-flex h-6 items-center gap-1 rounded-[6px] px-1.5 text-[11px] font-medium text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
                            >
                              <Plus size={12} /> Tambah
                            </button>
                          )}
                        </div>

                        <div className="p-3">
                          {g.members.length === 0 ? (
                            canAddHere ? (
                              <button
                                type="button"
                                onClick={() => setForm({ defaultPositionId: g.id })}
                                className="flex h-10 w-full items-center justify-center gap-1 rounded-field border border-dashed border-line-2 text-[11.5px] text-ink-3 hover:border-ink-3 hover:text-ink-2"
                              >
                                <Plus size={12} /> Tambah anggota di {g.name}
                              </button>
                            ) : (
                              <p className="py-2 text-center text-[11.5px] text-ink-3">
                                Belum ada anggota
                              </p>
                            )
                          ) : (
                            <div
                              className={`grid gap-2 ${
                                g.members.length === 1
                                  ? "mx-auto max-w-[280px] grid-cols-1"
                                  : g.members.length === 2
                                    ? "grid-cols-1 sm:grid-cols-2"
                                    : gridClass
                              }`}
                            >
                              <AnimatePresence initial={false}>
                                {g.members.map((m) => (
                                  <StrukturMemberCard
                                    key={m.id}
                                    member={m}
                                    theme={theme}
                                    isSelected={m.id === selectedId}
                                    isLeaderTier={isLeaderTier}
                                    isCompact
                                    showHex
                                    isFlashed={flashId === m.id}
                                    onSelect={() => selectMember(m.id)}
                                    onCopyHex={(hex) => copy(hex, "Steam Hex")}
                                  />
                                ))}
                              </AnimatePresence>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Pop-up detail anggota di tengah layar */}
        <StrukturInspector
          selected={!form && !deleting ? selected : null}
          busy={busy}
          firstPositionId={firstPositionId}
          lastPositionId={lastPositionId}
          onClearSelection={() => setSelectedId(null)}
          onCopy={copy}
          onMove={move}
          onEdit={(member, positionId) =>
            setForm({ member: { ...member, positionId } })
          }
          onDelete={(member) => setDeleting(member)}
        />

        {form && (
          <MemberForm
            positions={groups}
            member={form.member}
            defaultPositionId={form.defaultPositionId}
            lockPosition={!form.member}
            onClose={() => setForm(null)}
            onSaved={() => {
              setForm(null);
              load();
            }}
          />
        )}

        {deleting && (
          <Modal title="Hapus anggota?" onClose={() => setDeleting(null)}>
            <p className="text-[13px] text-ink-2">
              <b className="text-ink">{deleting.name}</b> akan dihapus permanen. Tindakan ini tidak
              bisa dibatalkan.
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
    </MotionConfig>
  );
}
