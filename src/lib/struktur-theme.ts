import type { MemberStatus } from "@/lib/types";

export type RankIconKey = "crown" | "shield" | "award" | "users" | "user";

export type TierTheme = {
  icon: RankIconKey;
  accentBar: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  spineBg: string;
  spineText: string;
  avatarBg: string;
  avatarText: string;
  avatarRing: string;
  cardHover: string;
  cardSelected: string;
  progressFill: string;
  bannerBg: string;
};

/**
 * Palet putih bersih & tinta monokrom — membedakan hierarki jabatan lewat
 * kontras tinta yang halus tanpa warna terang yang mencolok.
 */
const TIER_PALETTE: TierTheme[] = [
  // 01 — OG (Tinta pekat di atas putih)
  {
    icon: "crown",
    accentBar: "bg-ink",
    badgeBg: "bg-ink",
    badgeText: "text-white",
    badgeBorder: "border-ink",
    spineBg: "bg-ink",
    spineText: "text-white",
    avatarBg: "bg-ink",
    avatarText: "text-white",
    avatarRing: "ring-ink/15",
    cardHover: "hover:border-ink/45 hover:shadow-[0_4px_14px_rgba(20,19,15,0.06)]",
    cardSelected: "border-ink bg-surface ring-1 ring-ink/20 shadow-[0_6px_18px_rgba(20,19,15,0.08)]",
    progressFill: "bg-ink",
    bannerBg: "bg-surface",
  },
  // 02 — UNDER OG (Putih bersih, border tegas)
  {
    icon: "shield",
    accentBar: "bg-ink/75",
    badgeBg: "bg-surface",
    badgeText: "text-ink",
    badgeBorder: "border-ink/40",
    spineBg: "bg-surface border border-ink/50",
    spineText: "text-ink",
    avatarBg: "bg-surface-2",
    avatarText: "text-ink",
    avatarRing: "ring-line-2",
    cardHover: "hover:border-ink/40 hover:shadow-[0_4px_14px_rgba(20,19,15,0.05)]",
    cardSelected: "border-ink bg-surface ring-1 ring-ink/20 shadow-[0_6px_18px_rgba(20,19,15,0.08)]",
    progressFill: "bg-ink/80",
    bannerBg: "bg-surface",
  },
  // 03 — BIG HOMIES
  {
    icon: "award",
    accentBar: "bg-ink/55",
    badgeBg: "bg-surface",
    badgeText: "text-ink",
    badgeBorder: "border-line-2",
    spineBg: "bg-surface border border-line-2",
    spineText: "text-ink-2",
    avatarBg: "bg-surface-2",
    avatarText: "text-ink-2",
    avatarRing: "ring-line",
    cardHover: "hover:border-ink/35 hover:shadow-[0_4px_14px_rgba(20,19,15,0.05)]",
    cardSelected: "border-ink bg-surface ring-1 ring-ink/20 shadow-[0_6px_18px_rgba(20,19,15,0.08)]",
    progressFill: "bg-ink/65",
    bannerBg: "bg-surface",
  },
  // 04 — HOMIES
  {
    icon: "users",
    accentBar: "bg-ink/40",
    badgeBg: "bg-surface",
    badgeText: "text-ink-2",
    badgeBorder: "border-line-2",
    spineBg: "bg-surface border border-line-2",
    spineText: "text-ink-2",
    avatarBg: "bg-surface-2",
    avatarText: "text-ink-2",
    avatarRing: "ring-line",
    cardHover: "hover:border-ink/35 hover:shadow-[0_4px_14px_rgba(20,19,15,0.05)]",
    cardSelected: "border-ink bg-surface ring-1 ring-ink/20 shadow-[0_6px_18px_rgba(20,19,15,0.08)]",
    progressFill: "bg-ink/55",
    bannerBg: "bg-surface",
  },
  // 05 — LIL HOMIES
  {
    icon: "user",
    accentBar: "bg-ink/30",
    badgeBg: "bg-surface",
    badgeText: "text-ink-2",
    badgeBorder: "border-line",
    spineBg: "bg-surface border border-line",
    spineText: "text-ink-3",
    avatarBg: "bg-surface-2",
    avatarText: "text-ink-2",
    avatarRing: "ring-line",
    cardHover: "hover:border-ink/35 hover:shadow-[0_4px_14px_rgba(20,19,15,0.05)]",
    cardSelected: "border-ink bg-surface ring-1 ring-ink/20 shadow-[0_6px_18px_rgba(20,19,15,0.08)]",
    progressFill: "bg-ink/45",
    bannerBg: "bg-surface",
  },
];

export function tierTheme(index: number): TierTheme {
  return TIER_PALETTE[index % TIER_PALETTE.length];
}

export const STATUS_DOT: Record<MemberStatus, string> = {
  AKTIF: "bg-ok",
  TIDAK_AKTIF: "bg-ink-3/55",
  DITURUNKAN: "bg-bad",
  TIDAK_DIKETAHUI: "bg-line-2",
};

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}
