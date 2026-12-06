import {
  ArrowRight,
  Award,
  BarChart3,
  Brain,
  CheckCircle2,
  Clock,
  Flame,
  Gauge,
  Grid2x2,
  HeartHandshake,
  Lock,
  Pause,
  Play,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { ActionButton } from '../../components/ui/ActionButton';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { InstallPwaModal } from '../../components/ui/InstallPwaModal';
import type { PwaStatus } from '../../pwa/pwaInfo';

export interface LandingPageProps {
  pwaStatus: PwaStatus;
  onEnterApp: () => void;
}

const MODALITY_HIGHLIGHTS = [
  {
    id: 'normal',
    name: 'Normal',
    badge: 'Aprendizagem e base',
    description:
      'Ideal para consolidar as tabuadas do 2 ao 10 com distribuição equilibrada, variedade e treino adaptativo moderado.',
    borderClass: 'border-[#2457D6]/30 bg-blue-50/60',
    badgeClass: 'bg-[#2457D6] text-white',
    icon: Gauge,
  },
  {
    id: 'intermediate',
    name: 'Médio',
    badge: 'Agilidade e precisão',
    description:
      'Traz combinações variadas e maior frequência de multiplicações que exigem recuperação rápida sem alterar o cronômetro.',
    borderClass: 'border-[#FF8738]/35 bg-orange-50/70',
    badgeClass: 'bg-[#FF8738] text-white',
    icon: Flame,
  },
  {
    id: 'hard',
    name: 'Difícil',
    badge: 'Domínio e reforço',
    description:
      'Dá maior atenção às multiplicações em que a criança precisa de reforço, mantendo todas as tabuadas do 2 ao 10 presentes.',
    borderClass: 'border-[#8B5CF6]/35 bg-violet-50/70',
    badgeClass: 'bg-[#8B5CF6] text-white',
    icon: Sparkles,
  },
] as const;

const HOW_IT_WORKS_STEPS = [
  {
    step: '1',
    title: 'Escolha a modalidade',
    description:
      'Normal, Médio e Difícil já ficam liberados desde o início, com níveis, histórico e conquistas separados.',
    color: 'bg-[#2457D6] text-white',
  },
  {
    step: '2',
    title: 'Responda com foco e controle',
    description:
      'São 30 perguntas com 4 alternativas grandes. Você pode pausar sem perder a questão atual, reiniciar ou voltar ao início.',
    color: 'bg-[#FFC928] text-slate-950',
  },
  {
    step: '3',
    title: 'Meta 30/30 no prazo',
    description:
      'Para avançar de 10s até o Desafio dos 7s, conquiste 30 acertos no prazo (0 erros) em duas rodadas seguidas.',
    color: 'bg-[#FF8738] text-white',
  },
  {
    step: '4',
    title: 'Reforço direcionado e evolução',
    description:
      'Se não fechar 30/30, o Treinador Matemático escolhe entre 3 níveis de apoio — exemplos visuais, novas estratégias ou checagem da base — sem cronômetro.',
    color: 'bg-[#20B981] text-white',
  },
] as const;

const REAL_FEATURES = [
  {
    icon: Grid2x2,
    title: 'Multiplicação do 2 ao 10 equilibrada',
    description:
      'Rodadas de 30 questões aleatórias adaptadas à modalidade escolhida, evitando repetições seguidas da mesma tabuada.',
    tone: 'bg-blue-50 text-[#2457D6]',
  },
  {
    icon: Clock,
    title: 'Cronômetro monotônico (10s a 7s)',
    description:
      'Níveis de 10s, 9s, 8s e 7s iguais em todas as modalidades, com medição real por pergunta e trava contra toque duplo.',
    tone: 'bg-amber-50 text-amber-700',
  },
  {
    icon: Pause,
    title: 'Pausa, reinício e volta ao início',
    description:
      'Pause para preservar a pergunta e o tempo restante, reinicie mantendo o histórico ou retorne à página inicial. Rodadas abandonadas sem pausa não são recuperadas.',
    tone: 'bg-sky-50 text-[#2457D6]',
  },
  {
    icon: Brain,
    title: 'Reforço direcionado e adaptativo',
    description:
      'O Treinador Matemático acompanha evidências reais em 3 níveis progressivos, troca de estratégia quando necessário e verifica a compreensão antes de avançar.',
    tone: 'bg-violet-50 text-[#8B5CF6]',
  },
  {
    icon: Sparkles,
    title: 'Indicadores discretos de concentração',
    description:
      'Mensagens motivacionais calmas durante o percurso, sem distrair ou cobrir botões. Recurso de incentivo, não diagnóstico científico.',
    tone: 'bg-orange-50 text-[#FF8738]',
  },
  {
    icon: BarChart3,
    title: 'Mapa de Aprendizagem e PWA offline',
    description:
      'Mapa por tabuada baseado em evidências reais, resumo objetivo para responsáveis quando necessário e funcionamento offline no Android sem anúncios.',
    tone: 'bg-emerald-50 text-[#20B981]',
  },
] as const;

export function LandingPage({ pwaStatus, onEnterApp }: LandingPageProps) {
  const [installModalOpen, setInstallModalOpen] = useState(false);

  const handleInstallClick = () => {
    setInstallModalOpen(true);
  };

  return (
    <div className="min-h-[100dvh] overflow-x-hidden bg-[#F6F8FC] text-slate-900">
      {/* Navegação superior limpa */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <BrandLogo size="sm" />

          <nav aria-label="Seções da página" className="hidden items-center gap-5 md:flex">
            <a
              href="#modalidades"
              className="text-sm font-extrabold text-slate-600 transition-colors hover:text-[#2457D6]"
            >
              Modalidades
            </a>
            <a
              href="#como-funciona"
              className="text-sm font-extrabold text-slate-600 transition-colors hover:text-[#2457D6]"
            >
              Como funciona
            </a>
            <a
              href="#recursos"
              className="text-sm font-extrabold text-slate-600 transition-colors hover:text-[#2457D6]"
            >
              Recursos
            </a>
            <a
              href="#para-pais"
              className="text-sm font-extrabold text-slate-600 transition-colors hover:text-[#2457D6]"
            >
              Para pais
            </a>
          </nav>

          <ActionButton variant="warning" size="md" onClick={onEnterApp} className="shrink-0">
            <Play className="h-4 w-4" fill="currentColor" />
            <span>Começar a aprender</span>
          </ActionButton>
        </div>
      </header>

      <main>
        {/* Seção 1 — Hero */}
        <section className="relative overflow-hidden bg-gradient-to-b from-white via-[#F6F8FC] to-[#EEF3FF] py-10 sm:py-14 lg:py-16">
          <div className="mx-auto grid max-w-5xl items-center gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#2457D6]/20 bg-[#2457D6]/10 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wide text-[#2457D6]">
                <Zap className="h-3.5 w-3.5 text-[#FF8738]" fill="currentColor" />
                <span>Multiplicação do 2 ao 10 • 3 Modalidades • 30/30 no prazo</span>
              </div>

              <h1 className="mt-4 font-display text-3xl font-bold leading-tight text-slate-900 sm:text-5xl">
                Aprender tabuada pode ser{' '}
                <span className="text-[#2457D6]">rápido</span>,{' '}
                <span className="text-[#FF8738]">divertido</span> e cheio de conquistas.
              </h1>

              <p className="mt-4 max-w-xl text-base font-semibold leading-relaxed text-slate-600 sm:text-lg">
                Ferramenta de treinamento matemático para crianças de 8 a 10 anos desenvolverem
                agilidade e precisão na multiplicação, escolhendo entre os modos Normal,
                Médio e Difícil rumo ao Desafio dos 7 Segundos.
              </p>

              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
                <ActionButton
                  variant="warning"
                  size="xl"
                  onClick={onEnterApp}
                  className="sm:px-7"
                >
                  <Play className="h-5 w-5" fill="currentColor" />
                  <span>Começar a aprender</span>
                </ActionButton>

                <ActionButton variant="secondary" size="lg" onClick={handleInstallClick}>
                  <Smartphone className="h-5 w-5 text-[#2457D6]" />
                  <span>Instalar no Android</span>
                </ActionButton>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-extrabold text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#20B981]" />
                  100% gratuito e sem anúncios
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[#2457D6]" />
                  Sem cadastro ou coleta de dados
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <WifiOff className="h-4 w-4 text-[#8B5CF6]" />
                  Funciona offline após instalar
                </span>
              </div>
            </div>

            {/* Demonstração visual do aplicativo */}
            <div className="lg:col-span-5">
              <div
                aria-label="Demonstração visual da tela de treinamento"
                className="mx-auto max-w-sm rounded-[2rem] border-4 border-[#2457D6]/15 bg-white p-4 shadow-xl shadow-[#2457D6]/10 sm:p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-xl bg-[#2457D6]/10 px-3 py-1 font-display text-sm font-bold text-[#2457D6]">
                    12 / 30
                  </span>
                  <span className="rounded-full bg-[#FFC928]/25 px-2.5 py-1 text-[11px] font-extrabold text-amber-950">
                    Normal • N2 • 9s
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-xl border border-[#2457D6]/20 bg-blue-50 px-2.5 py-1 text-[11px] font-extrabold text-[#1B42A8]">
                    <Pause className="h-3 w-3" />
                    Pausar
                  </span>
                </div>

                {/* Indicador discreto de foco e acertos */}
                <div className="mt-2.5 flex items-center justify-between rounded-xl border border-slate-200 bg-[#F6F8FC] px-3 py-1.5 text-[11px] font-bold text-slate-700">
                  <span className="inline-flex items-center gap-1 text-[#1B42A8]">
                    <Sparkles className="h-3.5 w-3.5 text-[#FF8738]" />
                    Continue concentrado!
                  </span>
                  <span className="font-extrabold text-[#20B981]">Acertos: 11/30</span>
                </div>

                {/* Barra de tempo ilustrativa */}
                <div className="mt-2.5 flex items-center gap-2 rounded-2xl border border-slate-200 bg-[#F6F8FC] px-3 py-2">
                  <Clock className="h-4 w-4 text-[#20B981]" />
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full w-3/4 rounded-full bg-[#20B981]" />
                  </div>
                  <span className="font-display text-sm font-bold text-[#20B981]">6,8s</span>
                </div>

                {/* Pergunta exemplo */}
                <div className="mt-3.5 rounded-3xl border-2 border-[#2457D6]/15 bg-[#F6F8FC] py-5 text-center">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#2457D6]">
                    Meta: 30/30 no prazo
                  </p>
                  <p className="mt-1 font-display text-5xl font-bold text-slate-900">7 × 8 = ?</p>
                </div>

                {/* Alternativas exemplo */}
                <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                  <div className="flex h-13 items-center justify-center rounded-2xl border-2 border-slate-200 bg-white font-display text-2xl font-bold text-slate-800">
                    54
                  </div>
                  <div className="flex h-13 items-center justify-center rounded-2xl border-2 border-[#20B981] bg-[#20B981] font-display text-2xl font-bold text-white shadow-md shadow-[#20B981]/25">
                    56
                  </div>
                  <div className="flex h-13 items-center justify-center rounded-2xl border-2 border-slate-200 bg-white font-display text-2xl font-bold text-slate-800">
                    48
                  </div>
                  <div className="flex h-13 items-center justify-center rounded-2xl border-2 border-slate-200 bg-white font-display text-2xl font-bold text-slate-800">
                    63
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Seção 2 — Três Modalidades Independentes + Critério 30/30 */}
        <section id="modalidades" className="border-y border-slate-200/80 bg-white py-12 sm:py-16">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="text-center">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#FF8738]">
                Todas liberadas desde o início
              </span>
              <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 sm:text-4xl">
                Três modalidades com evolução independente
              </h2>
              <p className="mx-auto mt-2 max-w-2xl text-sm font-semibold text-slate-600 sm:text-base">
                A criança escolhe livremente a modalidade antes da rodada e evolui com nível,
                histórico, estatísticas e conquistas separados em cada uma, mantendo os tempos de
                10s, 9s, 8s e 7s.
              </p>
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {MODALITY_HIGHLIGHTS.map((mod) => {
                const Icon = mod.icon;
                return (
                  <div
                    key={mod.id}
                    className={`rounded-3xl border-2 p-5 shadow-xs ${mod.borderClass}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${mod.badgeClass}`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{mod.name}</span>
                      </span>
                      <span className="text-[11px] font-extrabold text-slate-600">
                        Níveis 1 a 4
                      </span>
                    </div>
                    <h3 className="mt-3 font-display text-xl font-bold text-slate-900">
                      {mod.badge}
                    </h3>
                    <p className="mt-1.5 text-sm font-semibold leading-relaxed text-slate-600">
                      {mod.description}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Destaque de aprovação perfeita 30/30 */}
            <div className="mt-8 flex flex-col items-center justify-between gap-4 rounded-3xl border-2 border-[#20B981]/30 bg-emerald-50/80 p-6 text-center sm:flex-row sm:text-left">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#20B981] text-white shadow-sm">
                  <Target className="h-6 w-6" />
                </div>
                <div>
                  <p className="font-display text-xl font-bold text-slate-900 sm:text-2xl">
                    30 perguntas. 30 acertos. Todas dentro do tempo.
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-700">
                    Critério oficial de aprovação perfeita: sem erros e sem timeouts em 2 rodadas
                    consecutivas para conquistar o próximo nível, sem punir novas tentativas.
                  </p>
                </div>
              </div>
              <ActionButton variant="success" size="lg" onClick={onEnterApp} className="shrink-0">
                <span>Aceitar o desafio</span>
                <ArrowRight className="h-4 w-4" />
              </ActionButton>
            </div>
          </div>
        </section>

        {/* Seção 3 — Como funciona */}
        <section id="como-funciona" className="py-12 sm:py-16">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="text-center">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#2457D6]">
                Passo a passo simples
              </span>
              <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 sm:text-4xl">
                Como funciona o treinamento
              </h2>
              <p className="mx-auto mt-2 max-w-2xl text-sm font-semibold text-slate-600 sm:text-base">
                Com metas claras antes, durante e depois da rodada, a criança treina matemática com
                autonomia e sabe exatamente o que precisa para conquistar a próxima etapa.
              </p>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {HOW_IT_WORKS_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-3xl border-2 border-slate-200/90 bg-white p-5 shadow-xs"
                >
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-2xl font-display text-xl font-bold ${item.color}`}
                  >
                    {item.step}
                  </div>
                  <h3 className="mt-4 font-display text-xl font-bold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-sm font-semibold leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Seção 4 — Recursos reais */}
        <section id="recursos" className="border-y border-slate-200/80 bg-white py-12 sm:py-16">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="text-center">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#8B5CF6]">
                O que o app oferece hoje
              </span>
              <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 sm:text-4xl">
                Recursos focados em resultado real
              </h2>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {REAL_FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-3xl border-2 border-slate-200/80 bg-[#F6F8FC] p-5"
                  >
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-2xl ${feat.tone}`}
                    >
                      <Icon className="h-6 w-6" />
                    </div>
                    <h3 className="mt-4 font-display text-xl font-bold text-slate-900">
                      {feat.title}
                    </h3>
                    <p className="mt-1.5 text-sm font-semibold leading-relaxed text-slate-600">
                      {feat.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Seção 5 — Evolução, metas e aprendizagem */}
        <section className="py-12 sm:py-16">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="grid items-center gap-6 rounded-[2rem] border-2 border-[#2457D6]/15 bg-gradient-to-br from-[#2457D6] to-[#1B42A8] p-6 text-white shadow-xl sm:p-10 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[#FFC928]">
                  <Award className="h-3.5 w-3.5" />
                  Metas claras e incentivo positivo
                </span>
                <h2 className="mt-3 font-display text-2xl font-bold sm:text-4xl">
                  Identifica dificuldades e incentiva sem frustrar
                </h2>
                <p className="mt-3 text-sm font-semibold leading-relaxed text-blue-100 sm:text-base">
                  Antes da rodada, a criança já vê a conquista e o próximo nível que poderá
                  desbloquear. Ao final, se atingir 30/30 no prazo, celebra o avanço; se errar ou
                  faltar tempo, descobre exatamente o que faltou e recebe um reforço direcionado.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
                <div className="rounded-2xl bg-white/15 p-4">
                  <p className="font-display text-lg font-bold text-[#FFC928]">
                    Reforço direcionado com exemplos
                  </p>
                  <p className="mt-1 text-xs font-semibold leading-relaxed text-blue-50">
                    Com 3 níveis de intervenção sem cronômetro, a criança explora grupos visuais,
                    novas estratégias de raciocínio e reconstrução da base, com pausa acolhedora
                    sempre que precisar.
                  </p>
                </div>
                <div className="rounded-2xl bg-white/15 p-4">
                  <p className="font-display text-lg font-bold text-[#FFC928]">
                    Missão da Bicicleta
                  </p>
                  <p className="mt-1 text-xs font-semibold leading-relaxed text-blue-50">
                    Trilha simbólica independente por modalidade que celebra dedicação com medalhas
                    educacionais reais — sem moedas virtuais ou compras.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Seção 6 — Área para pais */}
        <section id="para-pais" className="border-t border-slate-200/80 bg-white py-12 sm:py-16">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#20B981]">
                  Tranquilidade para a família
                </span>
                <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 sm:text-4xl">
                  Pensado para pais e responsáveis
                </h2>
              </div>
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-3">
              <div className="rounded-3xl border-2 border-slate-200/90 bg-[#F6F8FC] p-5">
                <Lock className="h-7 w-7 text-[#2457D6]" />
                <h3 className="mt-3 font-display text-xl font-bold text-slate-900">
                  Privacidade total
                </h3>
                <p className="mt-1.5 text-sm font-semibold leading-relaxed text-slate-600">
                  Nenhum dado pessoal é pedido ou enviado para fora do celular. Histórico e
                  estatísticas ficam salvos apenas localmente no navegador.
                </p>
              </div>

              <div className="rounded-3xl border-2 border-slate-200/90 bg-[#F6F8FC] p-5">
                <HeartHandshake className="h-7 w-7 text-[#20B981]" />
                <h3 className="mt-3 font-display text-xl font-bold text-slate-900">
                  Autonomia infantil
                </h3>
                <p className="mt-1.5 text-sm font-semibold leading-relaxed text-slate-600">
                  Interface limpa com botões grandes, pausa explícita, resumo objetivo para
                  orientar pais ou professor quando necessário e zero diagnóstico clínico.
                </p>
              </div>

              <div className="rounded-3xl border-2 border-slate-200/90 bg-[#F6F8FC] p-5">
                <Smartphone className="h-7 w-7 text-[#FF8738]" />
                <h3 className="mt-3 font-display text-xl font-bold text-slate-900">
                  Pronto para Android
                </h3>
                <p className="mt-1.5 text-sm font-semibold leading-relaxed text-slate-600">
                  Pode ser instalado na tela inicial pelo Chrome no Android e utilizado mesmo sem
                  conexão após o primeiro carregamento.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Seção 7 — Chamada final */}
        <section className="py-12 sm:py-16">
          <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
            <h2 className="font-display text-3xl font-bold text-slate-900 sm:text-4xl">
              Pronto para começar sua próxima rodada de 30 perguntas?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-base font-semibold text-slate-600">
              Escolha entre Normal, Médio ou Difícil no painel do Tabuada Turbo e evolua do
              Nível 1 (10s) até o Desafio dos 7 Segundos.
            </p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <ActionButton variant="warning" size="xl" onClick={onEnterApp} className="sm:px-8">
                <span>Começar a aprender</span>
                <ArrowRight className="h-5 w-5" />
              </ActionButton>
              <ActionButton variant="secondary" size="xl" onClick={handleInstallClick}>
                <Smartphone className="h-5 w-5 text-[#2457D6]" />
                <span>Como instalar no Android</span>
              </ActionButton>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-3 px-4 text-center text-xs font-bold text-slate-500 sm:flex-row sm:px-6 sm:text-left">
          <BrandLogo size="sm" />
          <p>
            Tabuada Turbo — Treinamento educacional de multiplicação offline-first, sem anúncios e
            sem coleta de dados.
          </p>
        </div>
      </footer>

      <InstallPwaModal
        open={installModalOpen}
        pwaStatus={pwaStatus}
        onClose={() => setInstallModalOpen(false)}
      />
    </div>
  );
}
