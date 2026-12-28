import React, { useCallback, useRef, useState } from "react";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";

export interface ToastItem {
  id: number;
  kind: "success" | "error" | "info";
  message: string;
}

export function useToasts() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismissToast = useCallback((id: number) => {
    setToasts((items) => items.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (kind: ToastItem["kind"], message: string, durationMs = 7000) => {
      const id = nextId.current;
      nextId.current += 1;
      setToasts((items) => [...items.slice(-2), { id, kind, message }]);
      window.setTimeout(() => dismissToast(id), durationMs);
    },
    [dismissToast],
  );

  return { toasts, showToast, dismissToast };
}

export const ToastStack: React.FC<{
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}> = ({ toasts, onDismiss }) => (
  <div className="pointer-events-none fixed bottom-24 left-1/2 z-[60] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 flex-col gap-2 sm:bottom-8">
    {toasts.map((toast) => (
      <div
        key={toast.id}
        role={toast.kind === "error" ? "alert" : "status"}
        aria-live={toast.kind === "error" ? "assertive" : "polite"}
        className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-sm backdrop-blur-md ${
          toast.kind === "success"
            ? "border-emerald-500/30 bg-surface text-zinc-100"
            : toast.kind === "error"
              ? "border-amber-400/50 bg-amber-950/90 text-amber-100"
              : "border-zinc-700 bg-surface-raised/95 text-zinc-200"
        }`}
      >
        {toast.kind === "success" ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
        ) : toast.kind === "error" ? (
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        ) : (
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
        )}
        <span className="flex-1 leading-relaxed">{toast.message}</span>
        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          aria-label="Dismiss notification"
          className="shrink-0 rounded-md p-0.5 opacity-70 transition-opacity hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    ))}
  </div>
);
