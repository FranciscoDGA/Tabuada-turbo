import { evaluateAnswerTiming } from './clock';
import type {
  AnswerRecord,
  LevelNumber,
  MathModuleDefinition,
  QuestionOutcome,
  TrainingModality,
  TrainingQuestion,
} from './types';

export interface ActiveRoundSession {
  roundId: string;
  module: MathModuleDefinition;
  modality?: TrainingModality;
  level: LevelNumber;
  timeLimitMs: number;
  questions: TrainingQuestion[];
  currentIndex: number;
  answers: AnswerRecord[];
  startedAt: number;
}

export interface QuestionSubmissionResult {
  accepted: boolean;
  answerRecord: AnswerRecord | null;
  nextSession: ActiveRoundSession;
  isRoundFinished: boolean;
}

export function createQuestionToken(roundId: string, questionIndex: number): string {
  return `${roundId}:${questionIndex}`;
}

export function createRoundSession(params: {
  roundId: string;
  module: MathModuleDefinition;
  modality?: TrainingModality;
  level: LevelNumber;
  timeLimitMs: number;
  questions: TrainingQuestion[];
  startedAt: number;
}): ActiveRoundSession {
  return {
    roundId: params.roundId,
    module: params.module,
    modality: params.modality,
    level: params.level,
    timeLimitMs: params.timeLimitMs,
    questions: params.questions,
    currentIndex: 0,
    answers: [],
    startedAt: params.startedAt,
  };
}

export function submitRoundAnswer(params: {
  session: ActiveRoundSession;
  questionToken: string;
  selectedAnswer: number;
  questionStartedAtMs: number;
  answeredAtMs: number;
  wallTimestamp?: number;
}): QuestionSubmissionResult {
  const { session, questionToken, selectedAnswer, questionStartedAtMs, answeredAtMs } = params;
  const expectedToken = createQuestionToken(session.roundId, session.currentIndex);

  const alreadyAnswered = session.answers.some(
    (entry) => entry.questionIndex === session.currentIndex,
  );
  if (
    alreadyAnswered ||
    questionToken !== expectedToken ||
    session.currentIndex >= session.questions.length
  ) {
    return {
      accepted: false,
      answerRecord: null,
      nextSession: session,
      isRoundFinished: session.currentIndex >= session.questions.length,
    };
  }

  const question = session.questions[session.currentIndex];
  const timing = evaluateAnswerTiming(questionStartedAtMs, answeredAtMs, session.timeLimitMs);

  // Regra aprovada: bloqueio rígido no vencimento do tempo.
  // Se passar do limite, a resposta é recusada e tratada como timeout.
  const outcome: QuestionOutcome = !timing.withinTimeLimit
    ? 'timeout'
    : session.module.validateAnswer(question, selectedAnswer)
      ? 'correct'
      : 'wrong';

  const record: AnswerRecord = {
    id: `${session.roundId}:a:${session.currentIndex}`,
    roundId: session.roundId,
    moduleId: session.module.id,
    modality: session.modality,
    level: session.level,
    questionIndex: session.currentIndex,
    questionId: question.id,
    prompt: question.prompt,
    factKey: question.factKey,
    categoryKey: question.categoryKey,
    options: question.options,
    correctAnswer: question.correctAnswer,
    selectedAnswer: outcome === 'timeout' ? null : selectedAnswer,
    outcome,
    withinTimeLimit: timing.withinTimeLimit,
    responseTimeMs: outcome === 'timeout' ? session.timeLimitMs : timing.responseTimeMs,
    timeLimitMs: session.timeLimitMs,
    answeredAt: params.wallTimestamp ?? Date.now(),
  };

  const nextIndex = session.currentIndex + 1;
  const nextSession: ActiveRoundSession = {
    ...session,
    currentIndex: nextIndex,
    answers: [...session.answers, record],
  };

  return {
    accepted: outcome !== 'timeout',
    answerRecord: record,
    nextSession,
    isRoundFinished: nextIndex >= session.questions.length,
  };
}

export function registerRoundTimeout(params: {
  session: ActiveRoundSession;
  questionToken: string;
  wallTimestamp?: number;
}): QuestionSubmissionResult {
  const { session, questionToken } = params;
  const expectedToken = createQuestionToken(session.roundId, session.currentIndex);

  const alreadyAnswered = session.answers.some(
    (entry) => entry.questionIndex === session.currentIndex,
  );
  if (
    alreadyAnswered ||
    questionToken !== expectedToken ||
    session.currentIndex >= session.questions.length
  ) {
    return {
      accepted: false,
      answerRecord: null,
      nextSession: session,
      isRoundFinished: session.currentIndex >= session.questions.length,
    };
  }

  const question = session.questions[session.currentIndex];
  const record: AnswerRecord = {
    id: `${session.roundId}:a:${session.currentIndex}`,
    roundId: session.roundId,
    moduleId: session.module.id,
    modality: session.modality,
    level: session.level,
    questionIndex: session.currentIndex,
    questionId: question.id,
    prompt: question.prompt,
    factKey: question.factKey,
    categoryKey: question.categoryKey,
    options: question.options,
    correctAnswer: question.correctAnswer,
    selectedAnswer: null,
    outcome: 'timeout',
    withinTimeLimit: false,
    responseTimeMs: session.timeLimitMs,
    timeLimitMs: session.timeLimitMs,
    answeredAt: params.wallTimestamp ?? Date.now(),
  };

  const nextIndex = session.currentIndex + 1;
  const nextSession: ActiveRoundSession = {
    ...session,
    currentIndex: nextIndex,
    answers: [...session.answers, record],
  };

  return {
    accepted: true,
    answerRecord: record,
    nextSession,
    isRoundFinished: nextIndex >= session.questions.length,
  };
}
