import type { MathModuleDefinition, MathModuleId } from '../core/types';
import { multiplicationModule } from './multiplication';

function createPlaceholderModule(params: {
  id: MathModuleId;
  name: string;
  subtitle: string;
  description: string;
}): MathModuleDefinition {
  return {
    id: params.id,
    name: params.name,
    subtitle: params.subtitle,
    description: params.description,
    status: 'coming_soon',
    questionsPerRound: 30,
    categories: [],
    formatCategoryLabel: (key) => key,
    generateQuestions: () => [],
    validateAnswer: () => false,
  };
}

const MATH_MODULES: readonly MathModuleDefinition[] = [
  multiplicationModule,
  createPlaceholderModule({
    id: 'addition',
    name: 'Adição',
    subtitle: 'Somas rápidas',
    description: 'Cálculo mental veloz com somas em etapas futuras do aplicativo.',
  }),
  createPlaceholderModule({
    id: 'subtraction',
    name: 'Subtração',
    subtitle: 'Diferenças ágeis',
    description: 'Treinamento de subtrações com controle de tempo em próxima etapa.',
  }),
  createPlaceholderModule({
    id: 'division',
    name: 'Divisão',
    subtitle: 'Divisões exatas',
    description: 'Conexão direta com as tabuadas para respostas rápidas de divisão.',
  }),
  createPlaceholderModule({
    id: 'word_problems',
    name: 'Problemas Matemáticos',
    subtitle: 'Interpretação e lógica',
    description: 'Desafios curtos de raciocínio aplicados ao dia a dia.',
  }),
  createPlaceholderModule({
    id: 'olympiad_challenges',
    name: 'Desafios Olímpicos',
    subtitle: 'Preparação avançada',
    description: 'Questões mistas em estilo de olimpíada de matemática.',
  }),
];

export function getAllMathModules(): readonly MathModuleDefinition[] {
  return MATH_MODULES;
}

export function getMathModule(id: MathModuleId): MathModuleDefinition {
  const found = MATH_MODULES.find((mod) => mod.id === id);
  return found ?? multiplicationModule;
}
