import { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

/** Modal de confirmação in-app que substitui caixas nativas (window.confirm). */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  tone = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  const isDanger = tone === 'danger';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={() => {
        if (!loading) onCancel();
      }}
    >
      <div
        className="anim-sheet-up sm:anim-modal-in w-full max-w-md overflow-hidden rounded-t-2xl sm:rounded-2xl border border-[#eadfd3] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1.5 w-full bg-[#f2cb16]" />

        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  isDanger
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-[#fdf6dc] text-[#b45309]'
                }`}
              >
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3
                  id="confirm-dialog-title"
                  className="text-base font-bold text-[#742010]"
                >
                  {title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#6b4c43]">
                  {description}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              aria-label="Fechar"
              className="rounded-lg p-1 text-[#6b4c43] hover:bg-[#fdf6dc] hover:text-[#742010] disabled:opacity-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="min-h-[44px] sm:min-h-[38px] w-full rounded-lg border border-[#d6c5b3] bg-white px-4 py-2 text-xs font-semibold text-[#742010] hover:bg-[#fdf6dc] disabled:opacity-50 sm:w-auto"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={() => void onConfirm()}
              disabled={loading}
              className={`min-h-[44px] sm:min-h-[38px] w-full rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 sm:w-auto ${
                isDanger
                  ? 'bg-rose-700 hover:bg-rose-800'
                  : 'bg-[#9e321c] hover:bg-[#742010]'
              }`}
            >
              {loading ? 'Processando…' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

