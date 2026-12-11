import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const HOLD_DURATION_MS = 900;

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  danger = true,
  onConfirm,
  onCancel,
}) => {
  const [holding, setHolding] = useState(false);
  const holdTimerRef = useRef<number | null>(null);

  const stopHold = () => {
    setHolding(false);
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const startHold = () => {
    if (!danger) {
      onConfirm();
      return;
    }
    if (holdTimerRef.current !== null) return;
    setHolding(true);
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      setHolding(false);
      onConfirm();
    }, HOLD_DURATION_MS);
  };

  useEffect(() => {
    if (!open) {
      stopHold();
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      stopHold();
    };
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="gd-modal-backdrop no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="gd-modal-panel w-full max-w-md rounded-xl border border-[var(--line-1)] bg-[var(--paper-1)]">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line-1)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
              style={{
                background: danger ? 'var(--danger-bg)' : 'var(--gold-soft)',
                color: danger ? 'var(--danger)' : 'var(--warn)',
              }}
            >
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </div>
            <h3 id="confirm-modal-title" className="text-base font-semibold text-[var(--ink-0)]">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fechar caixa de confirmação"
            className="rounded-md p-1 text-[var(--ink-3)] hover:bg-[var(--paper-2)] hover:text-[var(--ink-0)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 py-4 text-sm leading-relaxed text-[var(--ink-2)]">
          <p>{description}</p>
          {danger && (
            <p className="mt-2 text-xs text-[var(--ink-3)]">
              Mantenha o botão pressionado por 1 segundo para concluir a ação destrutiva.
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 rounded-b-xl border-t border-[var(--line-1)] bg-[var(--paper-2)]/60 px-5 py-3">
          <button
            type="button"
            onClick={onCancel}
            className="whitespace-nowrap shrink-0 rounded-lg border border-[var(--line-2)] bg-[var(--paper-1)] px-3.5 py-2 text-xs font-medium text-[var(--ink-1)] hover:bg-[var(--paper-2)]"
          >
            {cancelLabel}
          </button>

          {danger ? (
            <button
              type="button"
              onPointerDown={startHold}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
              onKeyDown={(e) => {
                if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                  e.preventDefault();
                  startHold();
                }
              }}
              onKeyUp={(e) => {
                if (e.key === ' ' || e.key === 'Enter') stopHold();
              }}
              onBlur={stopHold}
              className="gd-no-press relative overflow-hidden whitespace-nowrap shrink-0 select-none rounded-lg px-4 py-2 text-xs font-semibold text-white"
              style={{ background: 'color-mix(in srgb, var(--danger) 78%, black)' }}
              aria-label={`${confirmLabel} (mantenha pressionado para confirmar)`}
            >
              <span
                aria-hidden="true"
                className={`gd-hold-fill pointer-events-none absolute inset-0 bg-[var(--danger)] ${
                  holding ? 'is-holding' : ''
                }`}
              />
              <span className="relative z-10">
                {holding ? 'Confirmando...' : `Segure · ${confirmLabel}`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onConfirm}
              className="whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
              style={{ background: 'var(--brand)' }}
            >
              {confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
