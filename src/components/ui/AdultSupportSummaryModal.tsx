import { BookOpen, HeartHandshake, Info, X } from 'lucide-react';
import type { AdultSupportSummary } from '../../core/mathCoach';
import { ActionButton } from './ActionButton';

export interface AdultSupportSummaryModalProps {
  open: boolean;
  summary: AdultSupportSummary | null;
  onClose: () => void;
}

export function AdultSupportSummaryModal({
  open,
  summary,
  onClose,
}: AdultSupportSummaryModalProps) {
  if (!open || !summary) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="adult-summary-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-[#8B5CF6]">
              <HeartHandshake className="h-6 w-6" />
            </div>
            <div>
              <h2
                id="adult-summary-title"
                className="font-display text-xl font-bold text-slate-900"
              >
                Resumo para responsáveis e professor
              </h2>
              <p className="text-xs font-bold text-slate-500">
                Acompanhamento pedagógico objetivo
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar resumo para adultos"
            className="touch-target rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 rounded-2xl border border-violet-200 bg-violet-50/70 px-3.5 py-2.5 text-xs font-bold leading-relaxed text-slate-700">
          {summary.guidanceText}
        </p>

        <div className="mt-4 space-y-3 text-xs">
          <div className="rounded-2xl border border-slate-200 bg-[#F6F8FC] p-3.5">
            <p className="font-extrabold uppercase tracking-wide text-[#2457D6]">
              Conteúdo trabalhado
            </p>
            <p className="mt-1 text-sm font-bold text-slate-900">
              {summary.contentWorked}
            </p>
            <p className="mt-1 font-semibold text-slate-600">{summary.resultsObtained}</p>
          </div>

          {summary.observedDifficulties.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
              <p className="font-extrabold uppercase tracking-wide text-slate-700">
                Dificuldades observadas
              </p>
              <ul className="mt-2 space-y-1.5">
                {summary.observedDifficulties.map((item) => (
                  <li
                    key={item.factKey}
                    className="rounded-xl bg-[#F6F8FC] px-3 py-2 font-semibold text-slate-700"
                  >
                    <span className="font-display text-sm font-bold text-slate-900">
                      {item.prompt}
                    </span>{' '}
                    ({item.attempts} registros
                    {item.accuracyPercent !== null ? `, ${item.accuracyPercent}% de acertos` : ''})
                    <span className="block text-[11px] text-slate-600">{item.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
            <div className="flex items-center gap-1.5 font-extrabold uppercase tracking-wide text-slate-700">
              <BookOpen className="h-3.5 w-3.5 text-[#2457D6]" />
              <span>Estratégias pedagógicas utilizadas</span>
            </div>
            <ul className="mt-1.5 space-y-1 font-semibold text-slate-700">
              {summary.strategiesUsed.map((strat) => (
                <li key={strat}>• {strat}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
            <p className="font-extrabold uppercase tracking-wide text-amber-900">
              Pontos que merecem acompanhamento
            </p>
            <ul className="mt-1.5 space-y-1 font-semibold text-amber-950">
              {summary.pointsNeedingSupport.map((point) => (
                <li key={point}>• {point}</li>
              ))}
            </ul>
          </div>

          <div className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-[11px] font-semibold leading-relaxed text-slate-600">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2457D6]" />
            <span>{summary.limitsDisclaimer}</span>
          </div>
        </div>

        <div className="mt-5">
          <ActionButton variant="primary" fullWidth onClick={onClose}>
            Entendi
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
