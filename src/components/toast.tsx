"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { IconAlert, IconCheck } from "@/components/icons";

type Toast = { id: number; message: string; kind: "success" | "error" };
type ToastFn = (message: string, kind?: Toast["kind"]) => void;

const ToastContext = createContext<ToastFn>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const push = useCallback<ToastFn>((message, kind = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, message, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(92vw,340px)] flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.kind === "error" ? "alert" : "status"}
            className={`fade-in pointer-events-auto flex items-start gap-2 rounded-field border bg-surface px-3 py-2 text-[12.5px] shadow-[0_12px_32px_-16px_rgb(20_19_15_/0.4)] ${
              t.kind === "success"
                ? "border-line border-l-2 border-l-ok text-ink"
                : "border-line border-l-2 border-l-bad text-ink"
            }`}
          >
            <span
              className={`mt-[1px] shrink-0 ${t.kind === "success" ? "text-ok" : "text-bad"}`}
              aria-hidden="true"
            >
              {t.kind === "success" ? <IconCheck size={14} /> : <IconAlert size={14} />}
            </span>
            <span className="min-w-0 leading-snug">{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
