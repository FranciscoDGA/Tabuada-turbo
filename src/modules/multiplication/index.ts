import type { MathModuleDefinition } from '../../core/types';
import {
  MULTIPLICATION_QUESTIONS_PER_ROUND,
  MULTIPLICATION_TABLES,
  formatMultiplicationCategoryLabel,
  generateMultiplicationQuestions,
  validateMultiplicationAnswer,
} from './generator';

export const multiplicationModule: MathModuleDefinition = {
  id: 'multiplication',
  name: 'Multiplicação',
  subtitle: 'Tabuadas do 2 ao 10',
  description:
    'Treine reflexo rápido nas tabuadas do 2 ao 10 com distribuição equilibrada e foco nas contas que precisam de reforço.',
  status: 'available',
  questionsPerRound: MULTIPLICATION_QUESTIONS_PER_ROUND,
  categories: MULTIPLICATION_TABLES.map((n) => `table_${n}`),
  formatCategoryLabel: formatMultiplicationCategoryLabel,
  generateQuestions: generateMultiplicationQuestions,
  validateAnswer: validateMultiplicationAnswer,
};
