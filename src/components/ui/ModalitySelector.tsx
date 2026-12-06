import { Flame, Gauge, Sparkles } from 'lucide-react';
import { getLevelConfig } from '../../core/levels';
import { TRAINING_MODALITIES } from '../../core/modalities';
import type { TrainingModality, UserProfile } from '../../core/types';

export interface ModalitySelectorProps {
  profile: UserProfile;
  selectedModality: TrainingModality;
  onSelectModality: (modality: TrainingModality) => void;
  variant?: 'cards' | 'tabs';
}

function getModalityIcon(id: TrainingModality, className: string) {
  switch (id) {
    case 'normal':
      return <Gauge className={className} />;
    case 'intermediate':
      return <Flame className={className} />;
    case 'hard':
      return <Sparkles className={className} />;
  }
}

const CARD_ACTIVE_CLASSES: Record<TrainingModality, string> = {
  normal: 'border-[#2457D6] bg-blue-50/90 shadow-sm',
  intermediate: 'border-[#FF8738] bg-orange-50/90 shadow-sm',
  hard: 'border-[#8B5CF6] bg-violet-50/90 shadow-sm',
};

const TAB_ACTIVE_CLASSES: Record<TrainingModality, string> = {
  normal: 'border-[#2457D6] bg-[#2457D6] text-white shadow-xs',
  intermediate: 'border-[#FF8738] bg-[#FF8738] text-white shadow-xs',
  hard: 'border-[#8B5CF6] bg-[#8B5CF6] text-white shadow-xs',
};

const BADGE_CLASSES: Record<TrainingModality, string> = {
  normal: 'bg-[#2457D6]/10 text-[#1B42A8]',
  intermediate: 'bg-[#FF8738]/15 text-orange-900',
  hard: 'bg-[#8B5CF6]/15 text-violet-900',
};

export function ModalitySelector({
  profile,
  selectedModality,
  onSelectModality,
  variant = 'cards',
}: ModalitySelectorProps) {
  if (variant === 'tabs') {
    return (
      <div
        role="group"
        aria-label="Selecionar modalidade"
        className="grid grid-cols-3 gap-2 rounded-2xl border-2 border-slate-200 bg-white p-1.5 shadow-xs"
      >
        {TRAINING_MODALITIES.map((mod) => {
          const isSelected = mod.id === selectedModality;
          const modProgress = profile.modalityProgress[mod.id];
          return (
            <button
              key={mod.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectModality(mod.id)}
              className={[
                'touch-target flex flex-col items-center justify-center rounded-xl border-2 px-2 py-2 text-center transition-colors',
                isSelected
                  ? TAB_ACTIVE_CLASSES[mod.id]
                  : 'border-transparent bg-transparent text-slate-600 hover:bg-slate-50',
              ].join(' ')}
            >
              <span className="font-display text-sm font-bold leading-tight">{mod.name}</span>
              <span
                className={[
                  'mt-0.5 text-[10px] font-extrabold',
                  isSelected ? 'text-white/90' : 'text-slate-400',
                ].join(' ')}
              >
                N{modProgress.levelProgress.currentLevel} • {modProgress.totals.completedRounds}{' '}
                {modProgress.totals.completedRounds === 1 ? 'rodada' : 'rodadas'}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div role="group" aria-label="Escolha a modalidade de treino" className="grid grid-cols-3 gap-2">
      {TRAINING_MODALITIES.map((mod) => {
        const isSelected = mod.id === selectedModality;
        const modProgress = profile.modalityProgress[mod.id];
        const lvlConfig = getLevelConfig(modProgress.levelProgress.currentLevel);

        return (
          <button
            key={mod.id}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelectModality(mod.id)}
            className={[
              'touch-target flex flex-col items-start justify-between rounded-2xl border-2 p-3 text-left transition-all',
              isSelected
                ? CARD_ACTIVE_CLASSES[mod.id]
                : 'border-slate-200 bg-white hover:border-slate-300',
            ].join(' ')}
          >
            <div className="flex w-full items-center justify-between gap-1">
              <span
                className={`inline-flex h-7 w-7 items-center justify-center rounded-xl ${BADGE_CLASSES[mod.id]}`}
              >
                {getModalityIcon(mod.id, 'h-4 w-4')}
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-extrabold text-slate-700 border border-slate-200">
                N{lvlConfig.level} • {lvlConfig.timeLimitSeconds}s
              </span>
            </div>

            <div className="mt-2 w-full">
              <p className="font-display text-base font-bold text-slate-900">{mod.name}</p>
              <p className="mt-0.5 text-[11px] font-bold text-slate-600 tabular-nums-strict">
                {modProgress.levelProgress.consecutiveQualifyingRounds}/2 seguidas
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
