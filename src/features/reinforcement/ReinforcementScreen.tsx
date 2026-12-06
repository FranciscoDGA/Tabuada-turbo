import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  HeartHandshake,
  Lightbulb,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Target,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { ActionButton } from '../../components/ui/ActionButton';
import { Card } from '../../components/ui/Card';
import { soundEngine } from '../../core/audio/soundEngine';
import type { AdultSupportSummary } from '../../core/mathCoach';
import { getModalityConfig } from '../../core/modalities';
import {
  createRetryReinforcementPlan,
  type ReinforcementPlan,
  type ReinforcementQuestion,
} from '../../core/reinforcement';
import type {
  InterventionLevel,
  PrerequisiteCheckSummary,
  ReinforcementSessionRecord,
} from '../../core/types';

export interface ReinforcementScreenProps {
  plan: ReinforcementPlan;
  soundEnabled: boolean;
  adultSupportNotice?: AdultSupportSummary | null;
  onOpenAdultSummary?: () => void;
  onCompleteSession: (record: ReinforcementSessionRecord) => void;
  onStartNewRound: () => void;
  onExit: () => void;
}

type ReinforcementStage =
  | 'prerequisites'
  | 'examples'
  | 'practice'
  | 'verification'
  | 'summary';

function getFormatBadgeLabel(question: ReinforcementQuestion): string {
  switch (question.format) {
    case 'decomposition':
      return 'Estratégia em partes';
    case 'commutative':
      return 'Ordem invertida';
    case 'missing_factor':
      return 'Número que falta';
    case 'direct':
      return question.stage === 'verification'
        ? 'Verificação de compreensão'
        : 'Conta relacionada';
  }
}

export function ReinforcementScreen({
  plan,
  soundEnabled,
  adultSupportNotice = null,
  onOpenAdultSummary,
  onCompleteSession,
  onStartNewRound,
  onExit,
}: ReinforcementScreenProps) {
  const initialStage: ReinforcementStage =
    plan.interventionLevel === 3 && plan.prerequisiteQuestions.length > 0
      ? 'prerequisites'
      : 'examples';

  const [activePlan, setActivePlan] = useState<ReinforcementPlan>(plan);
  const [stage, setStage] = useState<ReinforcementStage>(initialStage);
  const [prereqIndex, setPrereqIndex] = useState(0);
  const [prereqResults, setPrereqResults] = useState<Record<string, boolean>>({});
  const [prereqSummaryOpen, setPrereqSummaryOpen] = useState(false);
  const [prereqPassedBanner, setPrereqPassedBanner] = useState(false);

  const [exampleIndex, setExampleIndex] = useState(0);
  const [showAlternativeStrategy, setShowAlternativeStrategy] = useState(
    plan.interventionLevel >= 2,
  );
  const [practiceIndex, setPracticeIndex] = useState(0);
  const [verificationIndex, setVerificationIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [practiceCorrectCount, setPracticeCorrectCount] = useState(0);
  const [verificationResults, setVerificationResults] = useState<Record<string, boolean>>({});
  const savedPlanIdRef = useRef<string | null>(null);

  const modalityConfig = getModalityConfig(activePlan.modality);
  const hasPrerequisitesStage =
    activePlan.interventionLevel === 3 && activePlan.prerequisiteQuestions.length > 0;

  const currentPrereq = activePlan.prerequisiteQuestions[prereqIndex];
  const currentExample = activePlan.examples[exampleIndex];
  const currentTarget = activePlan.targets[exampleIndex];
  const currentPracticeQuestion = activePlan.practiceQuestions[practiceIndex];
  const currentVerificationQuestion = activePlan.verificationQuestions[verificationIndex];

  const activeQuestion =
    stage === 'practice'
      ? currentPracticeQuestion
      : stage === 'verification'
        ? currentVerificationQuestion
        : undefined;

  const matchingExample = activeQuestion
    ? activePlan.examples.find((ex) => ex.factKey === activeQuestion.factKey)
    : undefined;

  const stageSteps: ReadonlyArray<{ id: ReinforcementStage; label: string; step: number }> =
    hasPrerequisitesStage
      ? [
          { id: 'prerequisites', label: 'Base', step: 1 },
          { id: 'examples', label: 'Exemplos', step: 2 },
          { id: 'practice', label: 'Prática', step: 3 },
          { id: 'verification', label: 'Verificação', step: 4 },
        ]
      : [
          { id: 'examples', label: 'Exemplos', step: 1 },
          { id: 'practice', label: 'Prática', step: 2 },
          { id: 'verification', label: 'Verificação', step: 3 },
        ];

  const handleSelectPrerequisiteOption = (optionValue: number) => {
    if (!currentPrereq || selectedOption !== null) {
      return;
    }
    const isCorrect = optionValue === currentPrereq.correctAnswer;
    setSelectedOption(optionValue);
    if (isCorrect) {
      soundEngine.playCorrect(soundEnabled);
    }
    setPrereqResults((prev) => ({
      ...prev,
      [currentPrereq.kind]: isCorrect,
    }));
  };

  const handleAdvancePrerequisite = () => {
    if (prereqIndex + 1 < activePlan.prerequisiteQuestions.length) {
      setSelectedOption(null);
      setPrereqIndex((prev) => prev + 1);
      return;
    }

    const missed = activePlan.prerequisiteQuestions.filter(
      (q) => !prereqResults[q.kind],
    );
    setSelectedOption(null);
    if (missed.length > 0) {
      setPrereqSummaryOpen(true);
    } else {
      setPrereqPassedBanner(true);
      setStage('examples');
    }
  };

  const handleSelectOption = (optionValue: number) => {
    if (!activeQuestion || selectedOption !== null) {
      return;
    }
    const isCorrect = optionValue === activeQuestion.correctAnswer;
    setSelectedOption(optionValue);

    if (isCorrect) {
      soundEngine.playCorrect(soundEnabled);
    }

    if (stage === 'practice' && isCorrect) {
      setPracticeCorrectCount((prev) => prev + 1);
    }
    if (stage === 'verification') {
      setVerificationResults((prev) => ({
        ...prev,
        [activeQuestion.factKey]: isCorrect,
      }));
    }
  };

  const finalizeToSummary = (resultsMap: Record<string, boolean>) => {
    const verifiedFactKeys: string[] = [];
    const stillNeedsAttentionFactKeys: string[] = [];

    for (const target of activePlan.targets) {
      if (resultsMap[target.factKey]) {
        verifiedFactKeys.push(target.factKey);
      } else {
        stillNeedsAttentionFactKeys.push(target.factKey);
      }
    }

    if (savedPlanIdRef.current !== activePlan.id) {
      savedPlanIdRef.current = activePlan.id;
      const verificationTotal = activePlan.verificationQuestions.length;
      const verificationCorrect = Object.values(resultsMap).filter(Boolean).length;
      const prerequisiteCheck: PrerequisiteCheckSummary | null = hasPrerequisitesStage
        ? {
            checked: true,
            groupingPassed: Boolean(prereqResults.grouping),
            additionPassed: Boolean(prereqResults.addition),
            repeatedAdditionPassed: Boolean(prereqResults.repeated_addition),
            gapDetected:
              !prereqResults.grouping ||
              !prereqResults.addition ||
              !prereqResults.repeated_addition,
          }
        : null;

      onCompleteSession({
        id: activePlan.id,
        moduleId: activePlan.moduleId,
        modality: activePlan.modality,
        sourceRoundId: activePlan.sourceRoundId,
        interventionLevel: activePlan.interventionLevel,
        strategiesUsed: activePlan.strategiesUsed,
        prerequisiteCheck,
        activityOrigin: 'free_training',
        targetFactKeys: activePlan.targets.map((t) => t.factKey),
        practiceTotal: activePlan.practiceQuestions.length,
        practiceCorrect: practiceCorrectCount,
        verificationTotal,
        verificationCorrect,
        verifiedFactKeys,
        stillNeedsAttentionFactKeys,
        completedAt: Date.now(),
      });
    }

    setSelectedOption(null);
    setStage('summary');
  };

  const handleAdvanceExample = () => {
    if (exampleIndex + 1 < activePlan.examples.length) {
      setExampleIndex((prev) => prev + 1);
      setShowAlternativeStrategy(activePlan.interventionLevel >= 2);
      return;
    }
    setSelectedOption(null);
    if (activePlan.practiceQuestions.length > 0) {
      setStage('practice');
    } else if (activePlan.verificationQuestions.length > 0) {
      setStage('verification');
    } else {
      finalizeToSummary(verificationResults);
    }
  };

  const handleAdvanceQuestion = () => {
    if (stage === 'practice') {
      if (practiceIndex + 1 < activePlan.practiceQuestions.length) {
        setSelectedOption(null);
        setPracticeIndex((prev) => prev + 1);
      } else {
        setSelectedOption(null);
        if (activePlan.verificationQuestions.length > 0) {
          setStage('verification');
        } else {
          finalizeToSummary(verificationResults);
        }
      }
      return;
    }

    if (stage === 'verification') {
      if (verificationIndex + 1 < activePlan.verificationQuestions.length) {
        setSelectedOption(null);
        setVerificationIndex((prev) => prev + 1);
      } else {
        finalizeToSummary(verificationResults);
      }
    }
  };

  const handleRetryRemaining = () => {
    const remainingKeys = activePlan.targets
      .filter((t) => !verificationResults[t.factKey])
      .map((t) => t.factKey);
    const nextPlan = createRetryReinforcementPlan(activePlan, remainingKeys);
    savedPlanIdRef.current = null;
    setActivePlan(nextPlan);
    setPrereqIndex(0);
    setPrereqResults({});
    setPrereqSummaryOpen(false);
    setPrereqPassedBanner(false);
    setExampleIndex(0);
    setShowAlternativeStrategy(nextPlan.interventionLevel >= 2);
    setPracticeIndex(0);
    setVerificationIndex(0);
    setSelectedOption(null);
    setPracticeCorrectCount(0);
    setVerificationResults({});
    setStage(
      nextPlan.interventionLevel === 3 && nextPlan.prerequisiteQuestions.length > 0
        ? 'prerequisites'
        : 'examples',
    );
  };

  const verifiedList = activePlan.targets.filter((t) => verificationResults[t.factKey]);
  const pendingList = activePlan.targets.filter((t) => !verificationResults[t.factKey]);
  const nextRetryLevel: InterventionLevel =
    activePlan.interventionLevel === 1 ? 2 : 3;
  const missedPrerequisites = activePlan.prerequisiteQuestions.filter(
    (q) => !prereqResults[q.kind],
  );

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col gap-4 overflow-x-hidden px-4 pb-8 pt-4 safe-pt safe-pb">
      {/* Cabeçalho */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onExit}
            aria-label="Voltar"
            className="touch-target flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 sm:text-2xl">
              Reforço Direcionado
            </h1>
            <p className="text-xs font-bold text-slate-500">
              Modo {modalityConfig.name} • {activePlan.levelTitle}
            </p>
          </div>
        </div>
        <span className="rounded-full bg-[#8B5CF6]/15 px-3 py-1 text-xs font-extrabold text-[#6D28D9]">
          {activePlan.targets.length}{' '}
          {activePlan.targets.length === 1 ? 'conta' : 'contas'}
        </span>
      </header>

      {/* Indicador visual das etapas */}
      {stage !== 'summary' && (
        <div
          aria-label="Etapas do reforço"
          className={[
            'grid gap-1.5 rounded-2xl border-2 border-slate-200 bg-white p-1.5',
            stageSteps.length === 4 ? 'grid-cols-4' : 'grid-cols-3',
          ].join(' ')}
        >
          {stageSteps.map((item) => {
            const currentStepObj = stageSteps.find((s) => s.id === stage);
            const currentStepNum = currentStepObj?.step ?? 1;
            const isActive = item.id === stage;
            const isDone = item.step < currentStepNum;

            return (
              <div
                key={item.id}
                className={[
                  'flex items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-[11px] font-extrabold sm:text-xs',
                  isActive
                    ? 'bg-[#2457D6] text-white'
                    : isDone
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'text-slate-400',
                ].join(' ')}
              >
                <span>{item.step}.</span>
                <span>{item.label}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Etapa Nível 3: Investigação e reconstrução de pré-requisitos */}
      {stage === 'prerequisites' && !prereqSummaryOpen && currentPrereq && (
        <div className="flex flex-col gap-3">
          <Card tone="amber">
            <p className="text-xs font-extrabold uppercase tracking-wide text-amber-900">
              Passo {prereqIndex + 1} de {activePlan.prerequisiteQuestions.length} • Verificando a base
            </p>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-900">
              Sem pressa — vamos checar os blocos que ajudam nesta conta
            </h2>
          </Card>

          <Card className="border-blue-200 py-5 text-center shadow-md">
            <p className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
              {currentPrereq.prompt}
            </p>

            {currentPrereq.visualGroups && (
              <div
                aria-hidden="true"
                className="mx-auto mt-3 flex max-w-xs flex-col gap-1.5 rounded-xl bg-[#F6F8FC] p-3"
              >
                {Array.from(
                  { length: currentPrereq.visualGroups.groupCount },
                  (_, rIdx) => (
                    <div key={rIdx} className="flex flex-wrap justify-center gap-1.5">
                      {Array.from(
                        { length: currentPrereq.visualGroups!.itemsPerGroup },
                        (__, cIdx) => (
                          <span
                            key={cIdx}
                            className="h-3 w-3 rounded-full bg-[#2457D6]"
                          />
                        ),
                      )}
                    </div>
                  ),
                )}
              </div>
            )}

            {selectedOption !== null && (
              <div
                role="status"
                className={[
                  'mt-4 rounded-2xl border px-3.5 py-2.5 text-sm font-bold',
                  selectedOption === currentPrereq.correctAnswer
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-amber-300 bg-amber-50 text-amber-950',
                ].join(' ')}
              >
                {selectedOption === currentPrereq.correctAnswer ? (
                  <p className="flex items-center justify-center gap-1.5 font-extrabold">
                    <CheckCircle2 className="h-4 w-4 text-[#20B981]" />
                    <span>Muito bem! Resposta certa: {currentPrereq.correctAnswer}.</span>
                  </p>
                ) : (
                  <div className="space-y-1 text-left">
                    <p className="font-extrabold text-[#FF8738]">
                      Vamos reconstruir juntos: {currentPrereq.reconstructionTitle}
                    </p>
                    {currentPrereq.reconstructionSteps.map((step) => (
                      <p key={step} className="text-xs font-bold text-slate-700">
                        • {step}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Card>

          <div
            aria-label="Alternativas de pré-requisito"
            className="grid grid-cols-2 gap-2.5"
          >
            {currentPrereq.options.map((opt) => {
              const hasAnswered = selectedOption !== null;
              const isRight = opt === currentPrereq.correctAnswer;
              const isPicked = opt === selectedOption;

              let style =
                'bg-white hover:bg-blue-50 text-slate-900 border-2 border-blue-200 border-b-[5px] border-b-blue-300';
              if (hasAnswered) {
                if (isRight) {
                  style =
                    'bg-[#20B981] text-white border-2 border-emerald-600 border-b-[5px] border-b-emerald-700';
                } else if (isPicked) {
                  style =
                    'bg-[#FF8738] text-white border-2 border-orange-600 border-b-[5px] border-b-orange-700';
                } else {
                  style = 'bg-slate-100 text-slate-400 border-2 border-slate-200 opacity-75';
                }
              }

              return (
                <button
                  key={opt}
                  type="button"
                  disabled={hasAnswered}
                  onClick={() => handleSelectPrerequisiteOption(opt)}
                  className={[
                    'touch-target flex min-h-[72px] items-center justify-center rounded-3xl font-display text-3xl font-bold tabular-nums-strict transition-all',
                    'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-400',
                    style,
                  ].join(' ')}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {selectedOption !== null && (
            <ActionButton
              variant="primary"
              size="xl"
              fullWidth
              onClick={handleAdvancePrerequisite}
            >
              <span>
                {prereqIndex + 1 < activePlan.prerequisiteQuestions.length
                  ? 'Próximo passo'
                  : 'Concluir checagem'}
              </span>
              <ArrowRight className="h-5 w-5" />
            </ActionButton>
          )}
        </div>
      )}

      {/* Resumo de reconstrução quando detectada lacuna nos pré-requisitos */}
      {stage === 'prerequisites' && prereqSummaryOpen && (
        <div className="flex flex-col gap-3">
          <Card tone="amber">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Reconstruindo a base com calma
            </h2>
            <p className="mt-1 text-xs font-bold text-amber-950">
              Encontramos pontos importantes para fortalecer antes da multiplicação:
            </p>
            <div className="mt-3 flex flex-col gap-2.5">
              {missedPrerequisites.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-amber-200 bg-white p-3.5"
                >
                  <p className="font-display text-base font-bold text-[#2457D6]">
                    {item.reconstructionTitle}
                  </p>
                  <ul className="mt-1.5 space-y-1 text-xs font-bold text-slate-700">
                    {item.reconstructionSteps.map((step) => (
                      <li key={step}>• {step}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Card>

          <ActionButton
            variant="primary"
            size="xl"
            fullWidth
            onClick={() => {
              setPrereqSummaryOpen(false);
              setStage('examples');
            }}
          >
            <span>Seguir para as multiplicações</span>
            <ArrowRight className="h-5 w-5" />
          </ActionButton>
        </div>
      )}

      {/* Etapa de Exemplos e Estratégias */}
      {stage === 'examples' && currentExample && (
        <div className="flex flex-col gap-3">
          {prereqPassedBanner && (
            <div
              role="status"
              className="rounded-2xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-extrabold text-emerald-900"
            >
              Ótimo! Você já domina agrupamentos e somas. Vamos usar isso direto na multiplicação!
            </div>
          )}

          <Card tone="purple">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-extrabold text-[#6D28D9]">
                <BookOpen className="h-3.5 w-3.5" />
                Exemplo {exampleIndex + 1} de {activePlan.examples.length}
              </span>
              {currentTarget && (
                <span className="rounded-full bg-[#FFC928]/40 px-3 py-1 text-xs font-extrabold text-amber-950">
                  {currentTarget.reasonLabel}
                </span>
              )}
            </div>

            <div className="mt-4 rounded-2xl border-2 border-violet-200 bg-white py-4 text-center">
              <p className="font-display text-4xl font-bold text-slate-900 sm:text-5xl">
                {currentExample.title}
              </p>
            </div>

            {/* Estratégia explicada passo a passo (com alternância de estratégia) */}
            {(() => {
              const displayedTitle = showAlternativeStrategy
                ? currentExample.alternativeStrategy.strategyTitle
                : currentExample.strategyTitle;
              const displayedSteps = showAlternativeStrategy
                ? currentExample.alternativeStrategy.strategySteps
                : currentExample.strategySteps;

              return (
                <div className="mt-3 rounded-2xl border border-violet-200 bg-white p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[#2457D6]">
                      <Lightbulb className="h-4 w-4 shrink-0 text-[#FF8738]" />
                      <h2 className="font-display text-base font-bold text-slate-900">
                        {displayedTitle}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAlternativeStrategy((prev) => !prev)}
                      className="touch-target inline-flex items-center gap-1 rounded-xl border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-extrabold text-[#6D28D9] hover:bg-violet-100"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Ver outra maneira de pensar</span>
                    </button>
                  </div>
                  <ul className="mt-2 space-y-1.5 text-sm font-bold text-slate-700">
                    {displayedSteps.map((step) => (
                      <li key={step} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2457D6]" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })()}

            {/* Grupos visuais e adição repetida */}
            <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3.5">
              <p className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                Visualizando em grupos iguais
              </p>
              <p className="mt-1 text-sm font-extrabold text-slate-800">
                {currentExample.repeatedAdditionText}
              </p>

              <div
                aria-hidden="true"
                className="mt-2.5 flex flex-col gap-1.5 rounded-xl bg-[#F6F8FC] p-2.5"
              >
                {Array.from(
                  { length: currentExample.visualGroups.groupCount },
                  (_, rowIdx) => (
                    <div key={rowIdx} className="flex flex-wrap items-center gap-1">
                      {Array.from(
                        { length: currentExample.visualGroups.itemsPerGroup },
                        (__, colIdx) => (
                          <span
                            key={colIdx}
                            className="h-2.5 w-2.5 rounded-full bg-[#2457D6]"
                          />
                        ),
                      )}
                    </div>
                  ),
                )}
              </div>

              <p className="mt-2.5 text-xs font-bold text-slate-600">
                {currentExample.commutativeHint}
              </p>
            </div>
          </Card>

          <ActionButton variant="primary" size="xl" fullWidth onClick={handleAdvanceExample}>
            <span>
              {exampleIndex + 1 < activePlan.examples.length
                ? 'Próximo exemplo'
                : 'Começar prática variada'}
            </span>
            <ArrowRight className="h-5 w-5" />
          </ActionButton>
        </div>
      )}

      {/* Etapas Prática variada e Verificação de compreensão */}
      {(stage === 'practice' || stage === 'verification') && activeQuestion && (
        <div className="flex flex-col gap-3">
          {(() => {
            const currentIdx = stage === 'practice' ? practiceIndex : verificationIndex;
            const totalInStage =
              stage === 'practice'
                ? activePlan.practiceQuestions.length
                : activePlan.verificationQuestions.length;
            const isCorrectChoice =
              selectedOption !== null && selectedOption === activeQuestion.correctAnswer;
            const isLastInStage = currentIdx + 1 >= totalInStage;

            return (
              <>
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs font-extrabold text-slate-600">
                    <span>
                      {stage === 'practice'
                        ? `Prática ${currentIdx + 1} de ${totalInStage}`
                        : `Verificação ${currentIdx + 1} de ${totalInStage}`}
                    </span>
                    <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] text-[#1B42A8]">
                      {getFormatBadgeLabel(activeQuestion)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-[#20B981] transition-all duration-200"
                      style={{
                        width: `${((currentIdx + 1) / Math.max(1, totalInStage)) * 100}%`,
                      }}
                    />
                  </div>
                </div>

                <Card className="border-blue-200 py-5 text-center shadow-md">
                  {activeQuestion.helperText && (
                    <div className="mb-3 inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-950">
                      <Lightbulb className="h-3.5 w-3.5 shrink-0 text-[#FF8738]" />
                      <span>{activeQuestion.helperText}</span>
                    </div>
                  )}

                  <p className="font-display text-4xl font-bold text-slate-900 sm:text-5xl">
                    {activeQuestion.prompt}
                  </p>

                  {selectedOption !== null && (
                    <div
                      role="status"
                      className={[
                        'mt-4 rounded-2xl border px-3.5 py-2.5 text-sm font-bold',
                        isCorrectChoice
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                          : 'border-amber-300 bg-amber-50 text-amber-950',
                      ].join(' ')}
                    >
                      {isCorrectChoice ? (
                        <p className="flex items-center justify-center gap-1.5 font-extrabold">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#20B981]" />
                          <span>
                            Você está evoluindo! Resposta certa: {activeQuestion.correctAnswer}.
                          </span>
                        </p>
                      ) : (
                        <div className="space-y-1">
                          <p className="font-extrabold text-[#FF8738]">
                            Vamos tentar de outra maneira?
                          </p>
                          <p className="text-xs font-bold text-slate-700">
                            {activeQuestion.hintText}
                          </p>
                          {matchingExample &&
                            matchingExample.alternativeStrategy.hintText !==
                              activeQuestion.hintText && (
                              <p className="text-xs font-bold text-[#2457D6]">
                                {matchingExample.alternativeStrategy.hintText}
                              </p>
                            )}
                        </div>
                      )}
                    </div>
                  )}
                </Card>

                <div
                  aria-label="Alternativas do reforço"
                  className="grid grid-cols-2 gap-2.5"
                >
                  {activeQuestion.options.map((opt) => {
                    const hasAnswered = selectedOption !== null;
                    const isRight = opt === activeQuestion.correctAnswer;
                    const isPicked = opt === selectedOption;

                    let style =
                      'bg-white hover:bg-blue-50 text-slate-900 border-2 border-blue-200 border-b-[5px] border-b-blue-300';
                    if (hasAnswered) {
                      if (isRight) {
                        style =
                          'bg-[#20B981] text-white border-2 border-emerald-600 border-b-[5px] border-b-emerald-700';
                      } else if (isPicked) {
                        style =
                          'bg-[#FF8738] text-white border-2 border-orange-600 border-b-[5px] border-b-orange-700';
                      } else {
                        style =
                          'bg-slate-100 text-slate-400 border-2 border-slate-200 opacity-75';
                      }
                    }

                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={hasAnswered}
                        onClick={() => handleSelectOption(opt)}
                        className={[
                          'touch-target flex min-h-[72px] items-center justify-center rounded-3xl font-display text-3xl font-bold tabular-nums-strict transition-all',
                          'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-400',
                          style,
                        ].join(' ')}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>

                {selectedOption !== null && (
                  <ActionButton
                    variant={isCorrectChoice ? 'success' : 'primary'}
                    size="xl"
                    fullWidth
                    onClick={handleAdvanceQuestion}
                  >
                    <span>
                      {stage === 'practice'
                        ? isLastInStage
                          ? 'Ir para verificação'
                          : 'Próxima questão'
                        : isLastInStage
                          ? 'Ver resumo do reforço'
                          : 'Próxima verificação'}
                    </span>
                    <ArrowRight className="h-5 w-5" />
                  </ActionButton>
                )}
              </>
            );
          })()}
        </div>
      )}

      {/* Resumo final */}
      {stage === 'summary' && (
        <div className="flex flex-col gap-4">
          <Card
            tone={pendingList.length === 0 ? 'emerald' : 'blue'}
            className="text-center"
          >
            <div
              className={[
                'mx-auto flex h-14 w-14 items-center justify-center rounded-2xl',
                pendingList.length === 0
                  ? 'bg-white text-[#20B981]'
                  : 'bg-white/20 text-[#FFC928]',
              ].join(' ')}
            >
              {pendingList.length === 0 ? (
                <Sparkles className="h-7 w-7" />
              ) : (
                <Compass className="h-7 w-7" />
              )}
            </div>
            <h2
              className={[
                'mt-3 font-display text-2xl font-bold',
                pendingList.length === 0 ? 'text-emerald-950' : 'text-white',
              ].join(' ')}
            >
              {pendingList.length === 0
                ? 'Excelente! Você fortaleceu todas as multiplicações!'
                : 'Bom trabalho! Você está evoluindo!'}
            </h2>
            <p
              className={[
                'mt-1.5 text-sm font-bold',
                pendingList.length === 0 ? 'text-emerald-900' : 'text-blue-100',
              ].join(' ')}
            >
              {pendingList.length === 0
                ? 'Você está construindo um conhecimento importante. Quando quiser, confirme na próxima rodada oficial!'
                : `${verifiedList.length} de ${activePlan.targets.length} contas confirmadas na verificação. Você pode tentar uma nova estratégia com calma.`}
            </p>
          </Card>

          <Card>
            <div className="flex items-center gap-2">
              <Target className="h-5 w-5 text-[#2457D6]" />
              <h3 className="font-display text-lg font-bold text-slate-900">
                Resultado da verificação
              </h3>
            </div>
            <div className="mt-3 flex flex-col gap-2">
              {activePlan.targets.map((target) => {
                const ok = Boolean(verificationResults[target.factKey]);
                return (
                  <div
                    key={target.factKey}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-[#F6F8FC] px-3.5 py-2.5"
                  >
                    <span className="font-display text-lg font-bold text-slate-900">
                      {target.prompt} = {target.product}
                    </span>
                    <span
                      className={[
                        'rounded-full px-3 py-1 text-xs font-extrabold',
                        ok
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-900',
                      ].join(' ')}
                    >
                      {ok ? 'Compreendida!' : 'Merece mais atenção'}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>

          <div className="flex flex-col gap-2.5">
            {pendingList.length > 0 && (
              <ActionButton
                variant="warning"
                size="xl"
                fullWidth
                onClick={handleRetryRemaining}
              >
                <RotateCcw className="h-5 w-5" />
                <span>Reforçar com nova estratégia (Nível {nextRetryLevel})</span>
              </ActionButton>
            )}
            {(adultSupportNotice ||
              (activePlan.interventionLevel === 3 && pendingList.length > 0)) &&
              onOpenAdultSummary && (
                <ActionButton
                  variant="secondary"
                  size="lg"
                  fullWidth
                  onClick={onOpenAdultSummary}
                >
                  <HeartHandshake className="h-5 w-5 text-[#8B5CF6]" />
                  <span>Ver resumo para responsáveis / professor</span>
                </ActionButton>
              )}
            <ActionButton
              variant="success"
              size="xl"
              fullWidth
              onClick={onStartNewRound}
            >
              <span>Fazer nova rodada (30 perguntas)</span>
            </ActionButton>
            <ActionButton variant="secondary" size="lg" fullWidth onClick={onExit}>
              <span>Voltar</span>
            </ActionButton>
          </div>
        </div>
      )}
    </div>
  );
}
