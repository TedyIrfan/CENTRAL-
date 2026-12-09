"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import {
  type GroupMember,
  type PositionGroup,
} from "@/lib/types";
import { IconButton, Panel, StatusBadge } from "@/components/ui";
import { RankIcon } from "@/components/struktur-member-card";
import { tierTheme } from "@/lib/struktur-theme";

type SelectedInfo = {
  member: GroupMember;
  position: PositionGroup;
  tierIndex: number;
};

export function StrukturInspector({
  selected,
  busy,
  firstPositionId,
  lastPositionId,
  onClearSelection,
  onCopy,
  onMove,
  onEdit,
  onDelete,
}: {
  selected: SelectedInfo | null;
  busy: boolean;
  firstPositionId?: number;
  lastPositionId?: number;
  onClearSelection: () => void;
  onCopy: (text: string, label: string) => void;
  onMove: (member: GroupMember, dir: "promote" | "demote") => void;
  onEdit: (member: GroupMember, positionId: number) => void;
  onDelete: (member: GroupMember) => void;
}) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!selected) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [selected]);

  function triggerCopy(key: string, text: string, label: string) {
    onCopy(text, label);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1200);
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      {selected ? (
        <motion.div
          key={`member-${selected.member.id}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClearSelection();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink/35 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Detail ${selected.member.name}`}
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-sm"
          >
            {(() => {
              const theme = tierTheme(selected.tierIndex);
              return (
                <Panel className="shadow-[0_24px_56px_-12px_rgba(20,19,15,0.32),0_8px_20px_-6px_rgba(20,19,15,0.16)] ring-1 ring-ink/10">
                <div className="relative border-b border-line bg-surface p-4">
                  <div className="min-w-0 pr-6">
                    <div className="break-words text-[15px] font-semibold leading-snug text-ink">
                      {selected.member.name}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] ${theme.badgeBg} ${theme.badgeText} ${theme.badgeBorder}`}
                      >
                        <RankIcon name={theme.icon} size={11} />
                        {selected.position.name}
                      </span>
                      <StatusBadge status={selected.member.status} />
                    </div>
                  </div>
                  <IconButton
                    label="Tutup detail"
                    onClick={onClearSelection}
                    className="absolute right-2 top-2 h-7 w-7"
                  >
                    <X size={14} />
                  </IconButton>
                </div>

                <dl className="divide-y divide-line/80 text-[12.5px]">
                  <div className="px-4 py-2.5">
                    <dt className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-ink-3">
                      Steam Hex
                    </dt>
                    <dd className="flex items-center gap-1.5">
                      {selected.member.hex ? (
                        <>
                          <code className="min-w-0 flex-1 truncate rounded bg-surface-2 px-2 py-1 font-mono text-[11.5px] text-ink">
                            {selected.member.hex}
                          </code>
                          <IconButton
                            label="Salin Steam Hex"
                            onClick={() =>
                              triggerCopy("hex", selected.member.hex!, "Steam Hex")
                            }
                          >
                            {copiedKey === "hex" ? (
                              <Check size={13} className="text-emerald-600" />
                            ) : (
                              <Copy size={13} />
                            )}
                          </IconButton>
                        </>
                      ) : (
                        <span className="text-ink-3">Belum diisi</span>
                      )}
                    </dd>
                  </div>

                  <div className="px-4 py-2.5">
                    <dt className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-ink-3">
                      ID Discord
                    </dt>
                    <dd className="flex items-center gap-1.5">
                      {selected.member.discordId ? (
                        <>
                          <code className="min-w-0 flex-1 truncate rounded bg-surface-2 px-2 py-1 font-mono text-[11.5px] text-ink">
                            {selected.member.discordId}
                          </code>
                          <IconButton
                            label="Salin ID Discord"
                            onClick={() =>
                              triggerCopy("discord", selected.member.discordId!, "ID Discord")
                            }
                          >
                            {copiedKey === "discord" ? (
                              <Check size={13} className="text-emerald-600" />
                            ) : (
                              <Copy size={13} />
                            )}
                          </IconButton>
                        </>
                      ) : (
                        <span className="text-ink-3">—</span>
                      )}
                    </dd>
                  </div>
                </dl>

                <div className="flex items-center justify-around border-t border-line bg-surface-2/40 px-3 py-2">
                  <IconButton
                    label="Naik jabatan"
                    disabled={busy || selected.position.id === firstPositionId}
                    onClick={() => onMove(selected.member, "promote")}
                  >
                    <ArrowUp size={15} />
                  </IconButton>
                  <IconButton
                    label="Turun jabatan"
                    disabled={busy || selected.position.id === lastPositionId}
                    onClick={() => onMove(selected.member, "demote")}
                  >
                    <ArrowDown size={15} />
                  </IconButton>
                  <IconButton
                    label="Edit anggota"
                    onClick={() => onEdit(selected.member, selected.position.id)}
                  >
                    <Pencil size={15} />
                  </IconButton>
                  <IconButton
                    label="Hapus anggota"
                    tone="danger"
                    onClick={() => onDelete(selected.member)}
                  >
                    <Trash2 size={15} />
                  </IconButton>
                </div>
                </Panel>
              );
            })()}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
