import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import type { ToastMessage } from '../types/gestao';

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

const TOAST_DURATION_MS = 4500;

interface ToastItemProps {
  toast: ToastMessage;
  paused: boolean;
  onDismiss: (id: string) => void;
}

const ToastItem: React.FC<ToastItemProps> = ({ toast, paused, onDismiss }) => {
  const remainingRef = useRef(TOAST_DURATION_MS);
  const startedAtRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const clearTimer = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const startTimer = () => {
      if (paused || document.hidden) return;
      clearTimer();
      startedAtRef.current = Date.now();
      timerRef.current = window.setTimeout(() => {
        onDismiss(toast.id);
      }, Math.max(250, remainingRef.current));
    };

    const pauseTimer = () => {
      if (startedAtRef.current !== null) {
        remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current));
        startedAtRef.current = null;
      }
      clearTimer();
    };

    if (paused) {
      pauseTimer();
    } else {
      startTimer();
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        pauseTimer();
      } else if (!paused) {
        startTimer();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearTimer();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [paused, toast.id, onDismiss]);

  const tone =
    toast.tipo === 'error'
      ? { border: 'var(--danger)', bg: 'var(--danger-bg)', icon: AlertCircle, color: 'var(--danger)' }
      : toast.tipo === 'warn'
        ? { border: 'var(--gold)', bg: 'var(--warn-bg)', icon: AlertCircle, color: 'var(--warn)' }
        : toast.tipo === 'info'
          ? { border: 'var(--info)', bg: 'var(--info-bg)', icon: Info, color: 'var(--info)' }
          : { border: 'var(--brand)', bg: 'var(--ok-bg)', icon: CheckCircle2, color: 'var(--ok)' };
  const Icon = tone.icon;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 14, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 12, scale: 0.97, transition: { duration: 0.18, ease: [0.23, 1, 0.32, 1] } }}
      transition={{ duration: 0.34, ease: [0.25, 0.46, 0.45, 0.94] }}
      className="flex items-start gap-2.5 rounded-xl border bg-[var(--paper-1)] px-3.5 py-2.5"
      style={{ borderColor: tone.border, boxShadow: 'var(--shadow-elevated)' }}
    >
      <span
        className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
        style={{ background: tone.bg, color: tone.color }}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-[var(--ink-0)]">{toast.titulo}</p>
        {toast.msg && <p className="mt-0.5 text-xs text-[var(--ink-2)]">{toast.msg}</p>}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dispensar notificação"
        className="rounded p-0.5 text-[var(--ink-3)] hover:bg-[var(--paper-2)] hover:text-[var(--ink-0)]"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </motion.div>
  );
};

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, onDismiss }) => {
  const [paused, setPaused] = useState(false);

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="no-print fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2 pointer-events-none"
        aria-live="polite"
      >
        <div
          className="flex flex-col gap-2 pointer-events-auto"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={() => setPaused(false)}
        >
          <AnimatePresence initial={false} mode="popLayout">
            {toasts.map((t) => (
              <ToastItem key={t.id} toast={t} paused={paused} onDismiss={onDismiss} />
            ))}
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  );
};
