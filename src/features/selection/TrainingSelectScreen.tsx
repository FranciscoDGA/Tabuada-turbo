import {
  ArrowLeft,
  Award,
  Calculator,
  CheckCircle2,
  Clock,
  Divide,
  HelpCircle,
  Lock,
  Minus,
  Play,
  Plus,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { ActionButton } from '../../components/ui/ActionButton';
import { Card } from '../../components/ui/Card';
import { LevelBadge } from '../../components/ui/LevelBadge';
import { ModalitySelector } from '../../components/ui/ModalitySelector';
import { getUpcomingAchievementForLevel } from '../../core/achievements';
import { getLevelConfig, getNextLevelTargetLabel } from '../../core/levels';
import { getModalityConfig, getModalityProgress } from '../../core/modalities';
import type {
  MathModuleDefinition,
  MathModuleId,
  TrainingModality,
  UserProfile,
} from '../../core/types';
import { getAllMathModules } from '../../modules/registry';

export interface TrainingSelectScreenProps {
  profile: UserProfile;
  selectedModality: TrainingModality;
  onSelectModality: (modality: TrainingModality) => void;
  onStartModule: (moduleId: MathModuleId, modality: TrainingModality) => void;
  onBackHome: () => void;
}

function getModuleIcon(id: MathModuleId) {
  switch (id) {
    case 'multiplication':
      return <X className="h-7 w-7" strokeWidth={2.8} />;
    case 'addition':
      return <Plus className="h-6 w-6" strokeWidth={2.6} />;
    case 'subtraction':
      return <Minus className="h-6 w-6" strokeWidth={2.6} />;
    case 'division':
      return <Divide className="h-6 w-6" strokeWidth={2.6} />;
    case 'word_problems':
      return <HelpCircle className="h-6 w-6" strokeWidth={2.4} />;
    case 'olympiad_challenges':
      return <Sparkles className="h-6 w-6" strokeWidth={2.4} />;
  }
}

export function TrainingSelectScreen({
  profile,
  selectedModality,
  onSelectModality,
  onStartModule,
  onBackHome,
}: TrainingSelectScreenProps) {
  const modules = getAllMathModules();
  const availableModules = modules.filter((m) => m.status === 'available');
  const upcomingModules = modules.filter((m) => m.status === 'coming_soon');

  const modalityConfig = getModalityConfig(selectedModality);
  const modalityData = getModalityProgress(profile, selectedModality);
  const { levelProgress, unlockedAchievementIds } = modalityData;
  const levelConfig = getLevelConfig(levelProgress.currentLevel);
  const nextLevelLabel = getNextLevelTargetLabel(levelProgress);
  const upcomingAchievement = getUpcomingAchievementForLevel(
    levelProgress,
    unlockedAchievementIds,
  );

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 pb-24 pt-4 safe-pt">
      <header className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBackHome}
          aria-label="Voltar para o início"
          className="touch-target flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Escolha seu Treino
          </h1>
          <p className="text-sm font-bold text-slate-500">
            Escolha a modalidade e veja sua meta antes de começar
          </p>
        </div>
      </header>

      {/* Seleção das 3 modalidades independentes */}
      <Card>
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-900">
            Modalidade de Multiplicação
          </h2>
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-emerald-800">
            Todas liberadas
          </span>
        </div>

        <ModalitySelector
          profile={profile}
          selectedModality={selectedModality}
          onSelectModality={onSelectModality}
          variant="cards"
        />

        <p className="mt-3 rounded-2xl border border-slate-200 bg-[#F6F8FC] px-3.5 py-2.5 text-xs font-bold leading-relaxed text-slate-700">
          <span className="font-extrabold text-slate-900">{modalityConfig.name}:</span>{' '}
          {modalityConfig.description}
        </p>
      </Card>

      {/* Módulos disponíveis */}
      {availableModules.map((mod: MathModuleDefinition) => (
        <Card
          key={mod.id}
          className="border-blue-300 bg-gradient-to-b from-white to-blue-50/70 shadow-md"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-600/25">
                {getModuleIcon(mod.id)}
              </div>
              <div>
                <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-emerald-800">
                  Disponível agora
                </span>
                <h2 className="mt-0.5 font-display text-2xl font-bold text-slate-900">
                  {mod.name}
                </h2>
                <p className="text-sm font-extrabold text-blue-700">
                  {mod.subtitle} • Modo {modalityConfig.name}
                </p>
              </div>
            </div>
          </div>

          {/* Apresentação antecipada do desafio, critério e conquistas */}
          <div className="mt-4 rounded-2xl border-2 border-[#2457D6]/20 bg-white p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <LevelBadge level={levelProgress.currentLevel} />
              <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-slate-200 bg-[#F6F8FC] px-3 py-1 text-xs font-extrabold text-slate-700">
                <Calculator className="h-3.5 w-3.5 text-blue-600" />
                {mod.questionsPerRound} perguntas
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-slate-200 bg-[#F6F8FC] px-3 py-1 text-xs font-extrabold text-slate-700">
                <Clock className="h-3.5 w-3.5 text-amber-600" />
                {levelConfig.timeLimitSeconds}s por pergunta
              </span>
            </div>

            <div className="mt-3 flex items-start gap-2 rounded-xl bg-blue-50 px-3 py-2.5 text-xs font-extrabold text-[#1B42A8]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#20B981]" />
              <span>
                Seu desafio: 30 perguntas, 30 acertos e todas dentro do tempo. Conquiste o próximo
                nível!
              </span>
            </div>

            <div className="mt-2.5 grid gap-2 text-xs sm:grid-cols-2">
              <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-[#F6F8FC] px-3 py-2">
                <Target className="mt-0.5 h-4 w-4 shrink-0 text-[#2457D6]" />
                <div>
                  <p className="font-extrabold text-slate-700">Próximo nível</p>
                  <p className="font-bold text-slate-600">{nextLevelLabel}</p>
                  <p className="text-[11px] font-bold text-slate-500">
                    Consistência atual: {levelProgress.consecutiveQualifyingRounds}/2 seguidas
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2">
                <Award className="mt-0.5 h-4 w-4 shrink-0 text-[#FF8738]" />
                <div>
                  <p className="font-extrabold text-amber-900">Conquista em foco</p>
                  <p className="font-bold text-slate-800">
                    {upcomingAchievement
                      ? upcomingAchievement.title
                      : 'Todas as medalhas conquistadas!'}
                  </p>
                  {upcomingAchievement && (
                    <p className="text-[11px] font-semibold text-amber-900/80">
                      {upcomingAchievement.description}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4">
            <ActionButton
              variant="success"
              size="xl"
              fullWidth
              onClick={() => onStartModule(mod.id, selectedModality)}
            >
              <Play className="h-6 w-6" fill="currentColor" />
              <span>Iniciar Treinamento ({modalityConfig.name})</span>
            </ActionButton>
          </div>
        </Card>
      ))}

      {/* Próximos módulos preparados na arquitetura */}
      <section aria-labelledby="upcoming-modules-title" className="mt-1">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 id="upcoming-modules-title" className="font-display text-lg font-bold text-slate-800">
            Próximos Módulos
          </h2>
          <span className="text-xs font-extrabold uppercase tracking-wide text-slate-400">
            Em preparação
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {upcomingModules.map((mod) => (
            <div
              key={mod.id}
              aria-disabled="true"
              className="flex items-start gap-3 rounded-2xl border-2 border-dashed border-slate-200 bg-white/75 p-3.5 opacity-80"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                {getModuleIcon(mod.id)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="truncate font-display text-base font-bold text-slate-800">
                    {mod.name}
                  </h3>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-extrabold uppercase text-slate-600">
                    <Lock className="h-3 w-3" />
                    Em breve
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-bold text-slate-500">{mod.subtitle}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
