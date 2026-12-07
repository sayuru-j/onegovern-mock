import { useEffect, useRef, useState } from "react";
import { CheckCircleIcon, ExclamationTriangleIcon, InformationCircleIcon, XCircleIcon, XMarkIcon } from "@heroicons/react/24/outline";
import type { ToastRecord } from "@/context/AppContext";

const ICON = {
  success: CheckCircleIcon,
  info: InformationCircleIcon,
  warning: ExclamationTriangleIcon,
  danger: XCircleIcon,
};

export function Toaster({ toasts, onDismiss }: { toasts: ToastRecord[]; onDismiss: (id: string) => void }) {
  if (toasts.length === 0) return null;
  return (
    <div className="og-toast-stack" aria-live="polite">
      {toasts.map((toast) => <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} />)}
    </div>
  );
}

function ToastCard({ toast, onDismiss }: { toast: ToastRecord; onDismiss: (id: string) => void }) {
  const [paused, setPaused] = useState(false);
  const [cycle, setCycle] = useState(0);
  const remaining = useRef(toast.duration);
  const started = useRef(Date.now());
  useEffect(() => {
    if (paused) {
      remaining.current = Math.max(0, remaining.current - (Date.now() - started.current));
      return;
    }
    started.current = Date.now();
    const timer = window.setTimeout(() => onDismiss(toast.id), remaining.current);
    return () => window.clearTimeout(timer);
  }, [paused, cycle, onDismiss, toast.id]);
  const Icon = ICON[toast.variant];
  return (
    <div className={`og-toast og-toast-${toast.variant}`} role="status" onMouseEnter={() => setPaused(true)} onMouseLeave={() => { setPaused(false); setCycle((value) => value + 1); }}>
      <Icon width={18} height={18} aria-hidden />
      <div className="min-w-0 flex-1">
        <p>{toast.message}</p>
        {toast.actionLabel && toast.onAction && (
          <button type="button" className="og-toast-action" onClick={() => { toast.onAction?.(); onDismiss(toast.id); }}>{toast.actionLabel}</button>
        )}
      </div>
      <button type="button" className="og-toast-close" aria-label="Dismiss notification" onClick={() => onDismiss(toast.id)}><XMarkIcon width={14} height={14} /></button>
      <span key={cycle} className="og-toast-bar" style={{ animationDuration: `${remaining.current}ms`, animationPlayState: paused ? "paused" : "running" }} />
    </div>
  );
}
