import type { MathModuleId } from './types';

export type CurriculumNodeId =
  | 'prereq_quantity_grouping'
  | 'prereq_basic_addition'
  | 'prereq_repeated_addition'
  | 'mul_foundations'
  | 'mul_building'
  | 'mul_synthesis'
  | 'mod_addition'
  | 'mod_subtraction'
  | 'mod_division'
  | 'mod_word_problems'
  | 'mod_olympiad_challenges';

export type CurriculumNodeStatus = 'active' | 'planned';

export interface CurriculumNode {
  id: CurriculumNodeId;
  title: string;
  description: string;
  moduleId: MathModuleId | 'foundations';
  status: CurriculumNodeStatus;
  prerequisites: readonly CurriculumNodeId[];
  tables?: readonly number[];
}

export interface NodeReadinessEvaluation {
  nodeId: CurriculumNodeId;
  status: CurriculumNodeStatus;
  ready: boolean;
  missingPrerequisites: CurriculumNode[];
}

/**
 * Mapa de dependências entre conhecimentos matemáticos.
 * Permite progressão individualizada baseada em domínio demonstrado
 * (sem sequência rígida por idade/série) e prepara módulos futuros
 * sem implementá-los antes da etapa correspondente.
 */
export const CURRICULUM_GRAPH: readonly CurriculumNode[] = [
  {
    id: 'prereq_quantity_grouping',
    title: 'Agrupamentos em quantidades iguais',
    description: 'Reconhecer grupos com a mesma quantidade de elementos.',
    moduleId: 'foundations',
    status: 'active',
    prerequisites: [],
  },
  {
    id: 'prereq_basic_addition',
    title: 'Adição simples',
    description: 'Somar quantidades pequenas e médias com precisão.',
    moduleId: 'foundations',
    status: 'active',
    prerequisites: [],
  },
  {
    id: 'prereq_repeated_addition',
    title: 'Adição repetida e relação com multiplicação',
    description: 'Compreender que grupos iguais somados formam uma multiplicação.',
    moduleId: 'foundations',
    status: 'active',
    prerequisites: ['prereq_quantity_grouping', 'prereq_basic_addition'],
  },
  {
    id: 'mul_foundations',
    title: 'Tabuadas de base (2, 5 e 10)',
    description: 'Dobro, metade de dez e dezenas inteiras como âncoras de cálculo.',
    moduleId: 'multiplication',
    status: 'active',
    prerequisites: ['prereq_repeated_addition'],
    tables: [2, 5, 10],
  },
  {
    id: 'mul_building',
    title: 'Tabuadas de construção (3, 4 e 6)',
    description: 'Uso do dobro, dobro do dobro e decomposição a partir do 5.',
    moduleId: 'multiplication',
    status: 'active',
    prerequisites: ['mul_foundations'],
    tables: [3, 4, 6],
  },
  {
    id: 'mul_synthesis',
    title: 'Tabuadas de síntese (7, 8 e 9)',
    description: 'Decomposição flexível, vizinho do 10 e comutatividade.',
    moduleId: 'multiplication',
    status: 'active',
    prerequisites: ['mul_foundations', 'mul_building'],
    tables: [7, 8, 9],
  },
  {
    id: 'mod_addition',
    title: 'Adição (módulo futuro)',
    description: 'Operações e estratégias de cálculo mental em adição.',
    moduleId: 'addition',
    status: 'planned',
    prerequisites: ['prereq_basic_addition'],
  },
  {
    id: 'mod_subtraction',
    title: 'Subtração (módulo futuro)',
    description: 'Diferenças mentais e relação inversa com adição.',
    moduleId: 'subtraction',
    status: 'planned',
    prerequisites: ['mod_addition'],
  },
  {
    id: 'mod_division',
    title: 'Divisão (módulo futuro)',
    description: 'Repartição em partes iguais e relação inversa com multiplicação.',
    moduleId: 'division',
    status: 'planned',
    prerequisites: ['prereq_quantity_grouping', 'mul_foundations'],
  },
  {
    id: 'mod_word_problems',
    title: 'Problemas Matemáticos (módulo futuro)',
    description: 'Interpretação de situações do cotidiano com operações conhecidas.',
    moduleId: 'word_problems',
    status: 'planned',
    prerequisites: ['mul_building', 'mod_addition', 'mod_subtraction'],
  },
  {
    id: 'mod_olympiad_challenges',
    title: 'Desafios Olímpicos (módulo futuro)',
    description: 'Raciocínio combinatório e desafios olímpicos multi-etapas.',
    moduleId: 'olympiad_challenges',
    status: 'planned',
    prerequisites: ['mul_synthesis', 'mod_division', 'mod_word_problems'],
  },
] as const;

export function getCurriculumNodes(): readonly CurriculumNode[] {
  return CURRICULUM_GRAPH;
}

export function getActiveMultiplicationGroups(): CurriculumNode[] {
  return CURRICULUM_GRAPH.filter(
    (node) => node.status === 'active' && node.moduleId === 'multiplication',
  );
}

export function getPlannedCurriculumModules(): CurriculumNode[] {
  return CURRICULUM_GRAPH.filter((node) => node.status === 'planned');
}

export function getNodePrerequisites(nodeId: CurriculumNodeId): CurriculumNode[] {
  const target = CURRICULUM_GRAPH.find((node) => node.id === nodeId);
  if (!target) {
    return [];
  }
  const byId = new Map<CurriculumNodeId, CurriculumNode>(
    CURRICULUM_GRAPH.map((node) => [node.id, node]),
  );
  return target.prerequisites
    .map((id) => byId.get(id))
    .filter((node): node is CurriculumNode => node !== undefined);
}

export function evaluateNodeReadiness(
  nodeId: CurriculumNodeId,
  masteredNodeIds: ReadonlySet<CurriculumNodeId>,
): NodeReadinessEvaluation {
  const node = CURRICULUM_GRAPH.find((entry) => entry.id === nodeId);
  const prereqs = getNodePrerequisites(nodeId);
  const missingPrerequisites = prereqs.filter((pre) => !masteredNodeIds.has(pre.id));
  const status = node?.status ?? 'planned';

  return {
    nodeId,
    status,
    ready: status === 'active' && missingPrerequisites.length === 0,
    missingPrerequisites,
  };
}
