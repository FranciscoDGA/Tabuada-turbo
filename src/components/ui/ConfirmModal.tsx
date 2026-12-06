import { ActionButton } from './ActionButton';

export interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  confirmVariant?: 'danger' | 'primary' | 'warning';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Voltar',
  confirmVariant = 'danger',
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-sm rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-2xl">
        <h2 id="confirm-modal-title" className="font-display text-2xl font-bold text-slate-900">
          {title}
        </h2>
        <p className="mt-2 text-base font-semibold leading-relaxed text-slate-600">
          {description}
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <ActionButton variant="secondary" fullWidth onClick={onCancel}>
            {cancelLabel}
          </ActionButton>
          <ActionButton variant={confirmVariant} fullWidth onClick={onConfirm}>
            {confirmLabel}
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
