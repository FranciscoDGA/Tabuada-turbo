import { Monitor, Smartphone, X } from 'lucide-react';
import { ActionButton } from './ActionButton';

export interface CloseAppModalProps {
  open: boolean;
  onClose: () => void;
}

export function CloseAppModal({ open, onClose }: CloseAppModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="close-app-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-[#2457D6]">
              <Smartphone className="h-6 w-6" />
            </div>
            <div>
              <h2
                id="close-app-modal-title"
                className="font-display text-xl font-bold text-slate-900"
              >
                Como fechar o aplicativo
              </h2>
              <p className="text-xs font-bold text-slate-500">
                Orientação para Android e computador
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar orientação"
            className="touch-target rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 text-sm font-semibold leading-relaxed text-slate-600">
          Por segurança dos navegadores e sistemas modernos, um aplicativo web/PWA não consegue
          encerrar a janela do aparelho sozinho. Você pode fechá-lo com segurança usando os controles
          do seu dispositivo:
        </p>

        <div className="mt-4 flex flex-col gap-3">
          <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-[#F6F8FC] p-3.5">
            <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-[#2457D6]" />
            <div>
              <p className="text-sm font-extrabold text-slate-900">No celular Android</p>
              <p className="mt-0.5 text-xs font-semibold leading-relaxed text-slate-600">
                Deslize a partir da parte inferior da tela (ou toque no botão de aplicativos
                recentes) e arraste a janela do Tabuada Turbo para cima.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-[#F6F8FC] p-3.5">
            <Monitor className="mt-0.5 h-5 w-5 shrink-0 text-[#20B981]" />
            <div>
              <p className="text-sm font-extrabold text-slate-900">No computador</p>
              <p className="mt-0.5 text-xs font-semibold leading-relaxed text-slate-600">
                Feche a aba ou a janela do aplicativo pelo botão fechar do navegador ou sistema.
              </p>
            </div>
          </div>
        </div>

        <p className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-900">
          Todas as rodadas já concluídas permanecem salvas neste aparelho. Se houver uma rodada em
          andamento sem conclusão, ela é descartada com segurança ao fechar.
        </p>

        <div className="mt-5">
          <ActionButton variant="primary" fullWidth onClick={onClose}>
            Entendi
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
