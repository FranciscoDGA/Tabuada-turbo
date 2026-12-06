import { CheckCircle2, Download, MoreVertical, PlusSquare, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import type { PwaStatus } from '../../pwa/pwaInfo';
import { ActionButton } from './ActionButton';

export interface InstallPwaModalProps {
  open: boolean;
  pwaStatus: PwaStatus;
  onClose: () => void;
}

export function InstallPwaModal({ open, pwaStatus, onClose }: InstallPwaModalProps) {
  const [installFeedback, setInstallFeedback] = useState<string | null>(null);

  if (!open) {
    return null;
  }

  const handleNativeInstall = async () => {
    const outcome = await pwaStatus.triggerInstall();
    if (outcome === 'accepted') {
      setInstallFeedback(
        'Solicitação confirmada! O Tabuada Turbo aparecerá na sua tela inicial em instantes.',
      );
    } else if (outcome === 'dismissed') {
      setInstallFeedback(
        'Instalação cancelada por agora. Você pode instalar a qualquer momento pelo menu do navegador.',
      );
    } else {
      setInstallFeedback(
        'O navegador não liberou a instalação automática neste momento. Siga os passos abaixo pelo menu do Chrome.',
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#2457D6]/10 text-[#2457D6]">
              <Smartphone className="h-6 w-6" />
            </div>
            <div>
              <h2 id="install-modal-title" className="font-display text-xl font-bold text-slate-900">
                Instalar no Android
              </h2>
              <p className="text-xs font-bold text-slate-500">
                Use direto pela tela inicial, inclusive offline
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar orientações de instalação"
            className="touch-target rounded-xl p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {pwaStatus.isStandalone ? (
          <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-[#20B981]/40 bg-emerald-50 p-3.5 text-sm font-bold text-emerald-900">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#20B981]" />
            <span>Você já está usando o Tabuada Turbo como aplicativo instalado!</span>
          </div>
        ) : (
          <>
            {pwaStatus.canInstall && (
              <div className="mt-4">
                <ActionButton
                  variant="primary"
                  size="lg"
                  fullWidth
                  onClick={() => void handleNativeInstall()}
                >
                  <Download className="h-5 w-5" />
                  <span>Instalar aplicativo agora</span>
                </ActionButton>
              </div>
            )}

            {installFeedback && (
              <p
                role="status"
                className="mt-3 rounded-2xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs font-bold text-blue-900"
              >
                {installFeedback}
              </p>
            )}

            <div className="mt-4 space-y-2.5 rounded-2xl border border-slate-200 bg-[#F6F8FC] p-4">
              <p className="text-xs font-extrabold uppercase tracking-wide text-[#2457D6]">
                Como instalar pelo Chrome no Android
              </p>
              <ol className="space-y-2 text-sm font-semibold text-slate-700">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2457D6] text-xs font-extrabold text-white">
                    1
                  </span>
                  <span>
                    Abra o site em conexão segura <strong>HTTPS</strong> usando o navegador{' '}
                    <strong>Google Chrome</strong> no celular.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2457D6] text-xs font-extrabold text-white">
                    2
                  </span>
                  <span className="inline-flex flex-wrap items-center gap-1">
                    Toque no menu{' '}
                    <MoreVertical className="inline h-4 w-4 text-slate-700" aria-hidden="true" />{' '}
                    no canto superior direito do navegador.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2457D6] text-xs font-extrabold text-white">
                    3
                  </span>
                  <span className="inline-flex flex-wrap items-center gap-1">
                    Selecione{' '}
                    <PlusSquare className="inline h-4 w-4 text-[#2457D6]" aria-hidden="true" />{' '}
                    <strong>Instalar aplicativo</strong> (ou{' '}
                    <strong>Adicionar à tela inicial</strong>) e confirme.
                  </span>
                </li>
              </ol>
            </div>
          </>
        )}

        <div className="mt-5">
          <ActionButton variant="secondary" size="md" fullWidth onClick={onClose}>
            Entendi
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
