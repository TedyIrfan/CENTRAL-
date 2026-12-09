import { Suspense, type ReactNode } from "react";
import { BerangkasTabs } from "@/components/berangkas-tabs";

export default function BerangkasLayout({ children }: { children: ReactNode }) {
  return (
    <div>
      <Suspense fallback={<div className="print-hide mb-4 h-[42px]" />}>
        <BerangkasTabs />
      </Suspense>
      {children}
    </div>
  );
}
