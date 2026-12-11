import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CopyActionButtonProps {
  text: string;
  label: string;
  copiedLabel?: string;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost';
  className?: string;
  onCopied?: () => void;
}

export const CopyActionButton: React.FC<CopyActionButtonProps> = ({
  text,
  label,
  copiedLabel = 'Copiado',
  disabled = false,
  variant = 'secondary',
  className = '',
  onCopied,
}) => {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  function handleCopy() {
    if (disabled || !text) return;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    onCopied?.();
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 1800);
  }

  const baseVariant =
    variant === 'primary'
      ? 'bg-[var(--brand)] text-white hover:opacity-92'
      : variant === 'ghost'
        ? 'border border-[var(--line-1)] bg-[var(--paper-0)] text-[var(--ink-1)] hover:bg-[var(--paper-2)]'
        : 'border border-[var(--line-1)] bg-[var(--paper-0)] text-[var(--ink-1)] hover:bg-[var(--paper-2)]';

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={handleCopy}
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-45 ${baseVariant} ${className}`}
    >
      <span className="relative inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center">
        <Copy
          className={`gd-copy-swap absolute inset-0 h-3.5 w-3.5 ${
            variant === 'primary' ? 'text-white' : 'text-[var(--brand)]'
          } ${copied ? 'scale-75 opacity-0 blur-[1.5px]' : 'scale-100 opacity-100 blur-0'}`}
          aria-hidden="true"
        />
        <Check
          className={`gd-copy-swap absolute inset-0 h-3.5 w-3.5 ${
            variant === 'primary' ? 'text-white' : 'text-[var(--ok)]'
          } ${copied ? 'scale-100 opacity-100 blur-0' : 'scale-75 opacity-0 blur-[1.5px]'}`}
          aria-hidden="true"
        />
      </span>
      <span>{copied ? copiedLabel : label}</span>
    </button>
  );
};
