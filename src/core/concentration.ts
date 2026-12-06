export interface ConcentrationIndicator {
  message: string;
  stageLabel: string;
}

/**
 * Indicadores motivacionais discretos de concentração ao longo das 30 perguntas.
 * Recurso exclusivamente de incentivo visual: não interrompe o treino e não realiza
 * qualquer medição diagnóstica ou científica.
 */
export function getConcentrationIndicator(params: {
  answeredCount: number;
  totalQuestions: number;
  currentStreak: number;
}): ConcentrationIndicator {
  const { answeredCount } = params;

  if (answeredCount < 5) {
    return {
      message: 'Respire, pense e responda!',
      stageLabel: 'Início focado',
    };
  }
  if (answeredCount < 10) {
    return {
      message: 'Continue concentrado!',
      stageLabel: 'Ritmo constante',
    };
  }
  if (answeredCount < 15) {
    return {
      message: 'Você está evoluindo!',
      stageLabel: 'Caminho firme',
    };
  }
  if (answeredCount < 20) {
    return {
      message: 'Mais uma etapa concluída!',
      stageLabel: 'Metade superada',
    };
  }
  if (answeredCount < 25) {
    return {
      message: 'Respire, pense e responda!',
      stageLabel: 'Reta final',
    };
  }
  return {
    message: 'Você está quase lá!',
    stageLabel: 'Últimas questões',
  };
}
