import type {
  ModalityConfig,
  ModalityProgressData,
  TrainingModality,
  UserProfile,
} from './types';

export const TRAINING_MODALITY_IDS: readonly TrainingModality[] = [
  'normal',
  'intermediate',
  'hard',
] as const;

export const TRAINING_MODALITIES: readonly ModalityConfig[] = [
  {
    id: 'normal',
    name: 'Normal',
    shortLabel: 'Normal',
    goal: 'Aprendizagem, familiarização e consolidação das tabuadas.',
    description:
      'Distribuição equilibrada das tabuadas do 2 ao 10 com treinamento adaptativo moderado.',
    accentColor: '#2457D6',
  },
  {
    id: 'intermediate',
    name: 'Intermediário',
    shortLabel: 'Intermediário',
    goal: 'Desenvolver agilidade e precisão.',
    description:
      'Maior variedade de combinações e frequência ampliada de contas que exigem recuperação rápida.',
    accentColor: '#FF8738',
  },
  {
    id: 'hard',
    name: 'Difícil',
    shortLabel: 'Difícil',
    goal: 'Demonstrar domínio e rapidez.',
    description:
      'Maior presença das multiplicações que precisam de reforço e combinações desafiadoras, mantendo a cobertura do 2 ao 10.',
    accentColor: '#8B5CF6',
  },
] as const;

export function isValidModality(value: unknown): value is TrainingModality {
  return value === 'normal' || value === 'intermediate' || value === 'hard';
}

export function getModalityConfig(modality: TrainingModality): ModalityConfig {
  const found = TRAINING_MODALITIES.find((entry) => entry.id === modality);
  return found ?? TRAINING_MODALITIES[0];
}

/**
 * Formata rótulo da modalidade sem inventar modalidade para registros legados anteriores à v2.
 */
export function formatModalityLabel(modality: TrainingModality | null | undefined): string {
  if (!isValidModality(modality)) {
    return 'Registro anterior';
  }
  return getModalityConfig(modality).name;
}

export function getModalityProgress(
  profile: UserProfile,
  modality: TrainingModality = profile.selectedModality,
): ModalityProgressData {
  return profile.modalityProgress[modality];
}
