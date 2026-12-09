"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Award, Check, Copy, Crown, Shield, User, Users } from "lucide-react";
import { STATUS_OPTIONS, type GroupMember, type MemberStatus } from "@/lib/types";
import { STATUS_DOT, type RankIconKey, type TierTheme } from "@/lib/struktur-theme";

export function RankIcon({ name, size = 13 }: { name: RankIconKey; size?: number }) {
  switch (name) {
    case "crown":
      return <Crown size={size} strokeWidth={2.1} />;
    case "shield":
      return <Shield size={size} strokeWidth={2.1} />;
    case "award":
      return <Award size={size} strokeWidth={2.1} />;
    case "users":
      return <Users size={size} strokeWidth={2.1} />;
    default:
      return <User size={size} strokeWidth={2.1} />;
  }
}

function statusLabelOf(status: MemberStatus): string {
  return STATUS_OPTIONS.find((o) => o.value === status)?.label ?? status;
}

export function StrukturMemberCard({
  member,
  theme,
  isSelected,
  isLeaderTier,
  isCompact,
  showHex,
  isFlashed,
  onSelect,
  onCopyHex,
}: {
  member: GroupMember;
  theme: TierTheme;
  isSelected: boolean;
  isLeaderTier: boolean;
  isCompact: boolean;
  showHex: boolean;
  isFlashed: boolean;
  onSelect: () => void;
  onCopyHex: (hex: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const isInactive = member.status === "TIDAK_AKTIF";

  function handleQuickCopy(e: React.MouseEvent) {
    e.stopPropagation();
    if (!member.hex) return;
    onCopyHex(member.hex);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      data-member-id={member.id}
      className="min-w-0"
    >
      <div
        role="button"
        tabIndex={0}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect();
          }
        }}
        aria-pressed={isSelected}
        title={`${member.name}${member.hex ? ` · ${member.hex}` : ""} · ${statusLabelOf(member.status)}`}
        className={`gsap-member group relative flex w-full cursor-pointer select-none items-center gap-2.5 rounded-field border text-left transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 ${
          isCompact ? "px-2 py-1.5" : isLeaderTier ? "px-3 py-2.5" : "px-2.5 py-2"
        } ${
          isSelected
            ? theme.cardSelected
            : `border-line bg-surface ${theme.cardHover}`
        } ${isInactive && !isSelected ? "opacity-75 hover:opacity-100" : ""} ${
          isFlashed ? "flash-ring" : ""
        }`}
      >
        <span className="min-w-0 flex-1">
          <span
            className={`block truncate font-medium leading-snug text-ink ${
              isCompact
                ? "text-[11.5px]"
                : isLeaderTier
                  ? "text-[13.5px] font-semibold"
                  : "text-[12.5px]"
            }`}
          >
            {member.name}
          </span>
          {showHex ? (
            <span className="block truncate font-mono text-[10px] leading-tight text-ink-3">
              {member.hex ?? "Belum ada hex"}
            </span>
          ) : isLeaderTier && !isCompact ? (
            <span className="block text-[10.5px] leading-tight text-ink-3">
              {statusLabelOf(member.status)}
            </span>
          ) : null}
        </span>

        {showHex && member.hex ? (
          <button
            type="button"
            onClick={handleQuickCopy}
            title="Salin Steam Hex"
            aria-label={`Salin Steam Hex ${member.name}`}
            className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] transition-colors ${
              copied
                ? "bg-emerald-100 text-emerald-700"
                : "text-ink-3 opacity-0 hover:bg-surface-2 hover:text-ink group-hover:opacity-100 focus:opacity-100"
            }`}
          >
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </button>
        ) : null}

        <span
          className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[member.status]}`}
          aria-hidden="true"
        />
      </div>
    </motion.div>
  );
}
