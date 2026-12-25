import { CheckCircle2, Info } from 'lucide-react';

interface ToastProps {
  message: string | null;
  kind?: 'success' | 'info';
}

export function Toast({ message, kind = 'success' }: ToastProps) {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-4 bottom-4 z-50 flex max-w-sm items-center gap-2.5 rounded-lg border px-4 py-2.5 text-sm font-medium shadow-2xl"
      style={{
        backgroundColor: 'var(--bg-elevated)',
        borderColor: kind === 'success' ? 'rgba(52, 211, 153, 0.45)' : 'var(--border-strong)',
        color: 'var(--text-primary)',
      }}
    >
      {kind === 'success' ? (
        <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-emerald)' }} />
      ) : (
        <Info className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
      )}
      <span>{message}</span>
    </div>
  );
}
