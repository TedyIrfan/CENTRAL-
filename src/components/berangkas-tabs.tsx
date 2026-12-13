"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui";
import { IconPlus } from "@/components/icons";
import { ItemFormModal } from "@/components/item-form";
import { CategoryManagerModal } from "@/components/category-manager-modal";

const tabs = [
  { href: "/berangkas", label: "Stok" },
  { href: "/berangkas/riwayat", label: "Riwayat" },
  { href: "/berangkas/laporan", label: "Laporan" },
];

export function BerangkasTabs() {
  const pathname = usePathname();
  const isStokPage = pathname === "/berangkas";
  const isDetailPage =
    pathname.startsWith("/berangkas/item") || pathname.startsWith("/berangkas/senjata");
  const [addingItem, setAddingItem] = useState(false);
  const [managingCategories, setManagingCategories] = useState(false);

  if (isDetailPage) return null;

  function notifyChanged() {
    window.dispatchEvent(new Event("berangkas:changed"));
  }

  return (
    <>
      <div className="print-hide mb-4 flex flex-wrap items-center justify-between gap-2">
        <nav
          aria-label="Menu Berangkas"
          className="flex gap-0.5 overflow-x-auto rounded-card border border-line bg-surface p-1"
        >
          {tabs.map((tab) => {
            const active =
              tab.href === "/berangkas"
                ? pathname === tab.href ||
                  pathname.startsWith("/berangkas/senjata") ||
                  pathname.startsWith("/berangkas/item")
                : pathname.startsWith(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`whitespace-nowrap rounded-[7px] px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                  active ? "bg-ink text-white" : "text-ink-2 hover:bg-surface-2 hover:text-ink"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>

        {isStokPage && (
          <div className="flex items-center gap-2">
            <Button onClick={() => window.dispatchEvent(new Event("berangkas:print-pdf"))}>
              Cetak / PDF
            </Button>
            <Button onClick={() => setManagingCategories(true)}>Kategori</Button>
            <Button variant="primary" onClick={() => setAddingItem(true)}>
              <IconPlus size={14} /> Barang
            </Button>
          </div>
        )}
      </div>

      {addingItem && (
        <ItemFormModal
          onClose={() => setAddingItem(false)}
          onSaved={() => {
            setAddingItem(false);
            notifyChanged();
          }}
        />
      )}

      {managingCategories && (
        <CategoryManagerModal
          onClose={() => setManagingCategories(false)}
          onChanged={notifyChanged}
        />
      )}
    </>
  );
}
