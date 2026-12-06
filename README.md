# Tabuada Turbo

Aplicativo web educacional instalável (PWA) projetado prioritariamente para smartphones Android, voltado ao treinamento rápido de multiplicação para crianças de 8 a 10 anos rumo ao **Desafio dos 7 Segundos**.

---

## 1. Apresentação do Tabuada Turbo

O **Tabuada Turbo** transforma a prática das tabuadas em sessões curtas, organizadas e progressivas de **30 perguntas**, com três modalidades independentes (**Normal**, **Médio** e **Difícil**), aprovação perfeita (**30/30 dentro do tempo**), **Treinador Matemático Inteligente** com 3 níveis de intervenção pedagógica, **Mapa de Aprendizagem** local e funcionamento offline sem anúncios, compras, cadastro ou coleta de dados pessoais.

## 2. Objetivo educacional

Preparar estudantes de **8 a 10 anos** (especialmente em preparação para olimpíadas de matemática) para desenvolver simultaneamente:

- **Precisão total** nas tabuadas do `2` ao `10` (`2×2` até `10×10`), exigindo `30/30` acertos sem erros nem timeouts para qualificação;
- **Velocidade de raciocínio** sob limites progressivos de tempo idênticos em todas as modalidades (`10s → 9s → 8s → 7s`);
- **Consistência**, exigindo `30/30` acertos dentro do prazo em **2 rodadas elegíveis consecutivas** no mesmo nível antes de avançar.

## 3. Funcionalidades

### Disponíveis atualmente
- **Landing Page (`/`) e Dashboard Matemático (`/app`):**
  - Porta de entrada atualizada com apresentação das 3 modalidades, critério perfeito `30/30`, controles de pausa/reinício/saída, indicadores discretos de concentração, demonstração visual do treino e guia de instalação no Android;
  - Quando instalado como PWA (`display: standalone`), o aplicativo abre diretamente em `/app`, mantendo controle amigável para visitar a página inicial e orientação honesta de fechamento no dispositivo (`CloseAppModal`).
- **Três Modalidades Independentes (todas liberadas desde o início):**
  - **Normal:** aprendizagem, familiarização e consolidação com distribuição equilibrada do `2` ao `10` e treinamento adaptativo moderado;
  - **Médio:** agilidade e precisão com maior variedade de combinações e frequência ampliada de operações de recuperação rápida (identificador interno `'intermediate'` preservado para compatibilidade);
  - **Difícil:** domínio e rapidez com foco maior nas multiplicações que precisam de reforço e pares mais desafiadores, sem abandonar nenhuma tabuada;
  - **Progresso totalmente separado:** cada modalidade mantém nível atual próprio, contador `0/2` próprio, histórico de rodadas, recordes, estatísticas por operação e conquistas independentes, gerados por um **único motor matemático configurável** ([src/modules/multiplication/generator.ts](src/modules/multiplication/generator.ts)).
- **Critério Oficial de Aprovação Perfeita (30/30 no prazo):**
  - Somente `30/30` acertos com todos respondidos dentro do prazo (`0` erros e `0` timeouts) qualificam a rodada;
  - Preserva a exigência de **2 rodadas elegíveis consecutivas** para promoção (Nível 1 `10s` → Nível 2 `9s` → Nível 3 `8s` → Nível 4 `7s`), sem rebaixar o aluno;
  - Tela de resultado com mensagens claras (`INCRÍVEL! VOCÊ CONSEGUIU!` ou `VOCÊ ESTÁ APRENDENDO!`) explicando exatamente o que faltou e incentivando nova tentativa sem punição.
- **Controles de Rodada (Pausar, Reiniciar e Sair para a Página Inicial):**
  - **Pausar:** congela imediatamente o cronômetro monotônico preservando pergunta atual e tempo restante exato, bloqueia as 4 alternativas e exibe a tela limpa de pausa com **"Continuar treinamento"** (tempo pausado nunca é contabilizado na resposta e nenhum timeout dispara enquanto pausado);
  - **Reiniciar rodada:** solicita confirmação, descarta a rodada atual e gera nova sequência de 30 perguntas no mesmo nível e modalidade preservando histórico, estatísticas e conquistas;
  - **Sair para a página inicial:** exibe confirmação explícita (`"Você deseja sair desta rodada? O progresso desta rodada será perdido."`), descarta a rodada sem alterar métricas e retorna à Landing Page (`/`).
- **Política estrita contra abandono involuntário:**
  - Fechar a aba, recarregar a página ou colocar o app em segundo plano sem usar o botão Pausar continua descartando a rodada incompleta sem gravá-la como válida.
- **Indicadores Discretos de Concentração e Sistema de Metas:**
  - Apresentação antecipada (antes da rodada), durante a rodada e ao final das metas de acertos (`30/30`), próximo nível e conquista real correspondente;
  - Mensagens motivacionais calmas durante o percurso (`"Respire, pense e responda!"`, `"Continue concentrado!"`, `"Você está evoluindo!"`, `"Mais uma etapa concluída!"`, `"Você está quase lá!"`) sem interromper perguntas nem cobrir alternativas e sem qualquer pretensão diagnóstica/científica.
- **Treinador Matemático Inteligente, Reforço em 3 Níveis e Mapa de Aprendizagem:**
  - Avalia domínio individual combinando precisão, tempo sem penalizar acertos legítimos mais lentos, múltiplos momentos e resultados de verificações pós-intervenção em `src/core/mathCoach.ts`;
  - Seleciona progressivamente **Nível 1** (Reforço direcionado com grupos visuais e prática variada), **Nível 2** (Explicação com múltiplas estratégias de raciocínio) ou **Nível 3** (Investigação e reconstrução de pré-requisitos: agrupamentos, adição e adição repetida);
  - Constrói o **Mapa de Aprendizagem** em `src/core/learningMap.ts` exclusivamente com evidências reais, identifica sinais de sobrecarga para sugerir pausas acolhedoras e gera resumo objetivo para pais ou professores quando o limite de intervenções é atingido (ver [docs/PEDAGOGICAL_ARCHITECTURE.md](docs/PEDAGOGICAL_ARCHITECTURE.md)).

### Preparação modular futura (em breve)
A arquitetura possui registro modular preparado, marcado como **Em breve** na tela de seleção (sem simulação nem implementação nesta versão), para: **Adição**, **Subtração**, **Divisão**, **Problemas Matemáticos** e **Desafios Olímpicos**.

## 4. Tecnologias utilizadas

| Camada | Tecnologias e Versões (`package.json`) |
|---|---|
| Interface | React `^19.3.1`, React DOM `^19.3.1`, Lucide React `^1.88.0` |
| Linguagem | TypeScript `^6.0.3` (`strict: true`, sem `any`) |
| Bundler & Estilos | Vite `^8.4.1`, `@vitejs/plugin-react` `^6.3.1`, Tailwind CSS `^4.3.5` (`@tailwindcss/vite`) |
| Tipografia Offline | `@fontsource/fredoka` `^5.3.0`, `@fontsource/nunito` `^5.3.0` (subconjunto `latin` local) |
| Persistência Local | IndexedDB via `idb` `^8.0.4` (`DB_VERSION = 2`) + `localStorage` |
| Qualidade & Testes | Vitest `^5.1.2`, JSDOM `^29.1.1`, `fake-indexeddb` `^6.2.9`, Testing Library, ESLint `^10.16.0` |

## 5. Arquitetura resumida

- **Núcleo de domínio (`src/core/`):** modalidades (`modalities.ts`), regras matemáticas e progressão 30/30 (`levels.ts`), relógio monotônico e cronômetro pausável (`clock.ts`, `timerEngine.ts`), indicadores de concentração (`concentration.ts`), máquina de sessão (`roundSession.ts`), pontuação (`scoring.ts`), conquistas (`achievements.ts`), motor adaptativo (`adaptiveIntelligence.ts`), grafo curricular (`curriculumGraph.ts`), treinador inteligente (`mathCoach.ts`), mapa de aprendizagem (`learningMap.ts`) e reforço em 3 níveis (`reinforcement.ts`).
- **Camada de persistência (`src/core/storage/`):** banco IndexedDB `tabuada_turbo_db` (`DB_VERSION = 4`) com migração não destrutiva adicionando índice `by_modality`, `reinforcementSessions` e `coachMemory`, preservação íntegra de dados legados sem inventar origem, transações `readwrite` atômicas, idempotência por ID e sincronização no `localStorage`.
- **Módulos matemáticos (`src/modules/`):** contrato único `MathModuleDefinition` em `registry.ts`, com motor único configurável por modalidade em `src/modules/multiplication/generator.ts`.
- **Interface mobile-first (`src/features/` & `src/components/ui/`):** telas otimizadas para telas compactas (`360×640+`) sem rolagem horizontal, incluindo `ReinforcementScreen`.
- **PWA (`public/` + `scripts/swPlugin.mjs` + `src/pwa/`):** manifesto, ícones PNG/SVG e geração automática de `dist/sw.js` no build de produção.

## 6. Estrutura de diretórios

```text
TabuadaTurbo/
├── index.html
├── package.json
├── vercel.json
├── vite.config.ts
├── vitest.config.ts
├── eslint.config.js
├── public/
│   ├── manifest.webmanifest
│   └── icons/                     # SVG, PNG 192, 512 e maskable-512
├── scripts/
│   ├── swPlugin.mjs               # Plugin Vite gerador do Service Worker (dist/sw.js)
│   └── swPlugin.d.mts
├── src/
│   ├── App.tsx
│   ├── main.tsx
│   ├── styles/index.css
│   ├── pwa/                       # Registro do SW, install prompt e status online/offline
│   ├── components/ui/             # Marca, botões, cards, modais (CloseApp/Install/Confirm), seletor de modalidade
│   ├── core/                      # Motor de domínio, timer pausável, concentração, modalidades, inteligência e storage
│   ├── modules/                   # Registro modular e gerador configurável de multiplicação
│   └── features/                  # Telas: landing, home, selection, play, result, reinforcement, performance, achievements
└── tests/
    ├── setup.ts
    ├── unit/                      # Testes do gerador por modalidade, timer+pausa, níveis 30/30 e inteligência
    └── integration/               # Testes de IndexedDB v2, modalidades, pausa/reinício/saída, legado, StrictMode e telas
```

## 7. Requisitos para desenvolvimento

- **Node.js** 20+ (desenvolvido e validado com `v24.14.1`)
- **npm** 10+ (validado com `11.11.0`)
- **Git**

## 8. Instalação local

```bash
git clone https://github.com/FranciscoDGA/Tabuada-turbo.git
cd Tabuada-turbo
npm install
```

## 9. Comandos de execução

- **Servidor de desenvolvimento:**
  ```bash
  npm run dev
  ```
- **Pré-visualização do build de produção (inclui Service Worker ativo):**
  ```bash
  npm run build
  npm run preview
  ```

## 10. Comandos de testes

- **Suíte completa de testes unitários e de integração (Vitest):**
  ```bash
  npm test
  ```
- **Modo observação (watch):**
  ```bash
  npm run test:watch
  ```
- **Verificação estrita de tipos (TypeScript):**
  ```bash
  npx tsc --noEmit
  npm run typecheck
  ```
- **Análise estática (ESLint):**
  ```bash
  npm run lint
  ```

## 11. Processo de build

```bash
npm run build
```

O comando executa `tsc -b && vite build`. Ao final do bundle, o plugin local [scripts/swPlugin.mjs](scripts/swPlugin.mjs) calcula um hash SHA-256 dos artefatos em `dist/` e gera `dist/sw.js` com a lista completa de precache (`index.html`, `manifest.webmanifest`, JS, CSS, fontes `.woff2` e ícones).

## 12. Funcionamento offline

- **Precache na instalação:** todos os arquivos essenciais (`HTML`, `JS`, `CSS`, fontes `.woff2`, manifesto e ícones) são cacheados em `tabuada-turbo-v-<hash>` pelo Service Worker `/sw.js`.
- **Navegação sem internet:** requisições de página tentam a rede e fazem fallback automático para `/index.html` no cache; assets estáticos usam cache-first.
- **Atualização segura:** na primeira instalação, o Service Worker assume imediatamente (`skipWaiting` + `clients.claim`) para uso offline rápido. Quando há atualização de versão com o app aberto, o banner **"Atualizar"** aparece apenas fora da tela de jogo, nunca interrompendo uma rodada em curso.
- **Dados locais:** resultados, progresso por modalidade e estatísticas continuam sendo gravados localmente no IndexedDB e `localStorage` mesmo em modo offline.

## 13. Instalação e uso no Android

1. Acesse a URL publicada em **HTTPS** pelo navegador **Google Chrome** (ou Samsung Internet) no Android.
2. Toque no botão **"Instalar Tabuada Turbo no celular"** (quando exibido pelo navegador) ou abra o menu do navegador (`⋮`) e escolha **"Instalar aplicativo"** / **"Adicionar à tela inicial"**.
3. O aplicativo será instalado com ícone próprio (`192×192`, `512×512` e `maskable`), abrindo em janela dedicada (`display: standalone`) em orientação retrato.
4. Para fechar o aplicativo quando terminar de estudar, utilize os controles do próprio Android (deslizar da borda inferior / seletor de aplicativos recentes), conforme explicado no botão **"Como fechar o app"**.

## 14. Armazenamento e privacidade

- **100% local-first:** todo o histórico de rodadas, progresso separado por modalidade, respostas individuais, estatísticas adaptativas e conquistas fica apenas no dispositivo do usuário (IndexedDB `tabuada_turbo_db` v2 + `localStorage`).
- **Zero coleta de dados pessoais:** não há login, cadastro, formulário de dados infantis, localização, publicidade, analytics ou envio de informações para servidores externos.
- O aplicativo solicita armazenamento persistente (`navigator.storage.persist()`) ao navegador quando suportado para reduzir risco de remoção automática do histórico.

## 15. Preparação para publicação na Vercel

O repositório está pronto para importação direta no painel da **Vercel**:

1. Acesse [vercel.com/new](https://vercel.com/new) e importe o repositório `FranciscoDGA/Tabuada-turbo` do GitHub.
2. Configurações recomendadas (já definidas em [vercel.json](vercel.json)):
   - **Framework Preset:** `Vite`
   - **Root Directory:** `./` (raiz do repositório)
   - **Install Command:** `npm install`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Variáveis de ambiente:** nenhuma necessária (aplicação 100% client-side / local-first).
3. Após a publicação, a Vercel fornece automaticamente uma URL **HTTPS**, habilitando o registro do Service Worker e a instalação no Android.

## 16. Limitações conhecidas e funcionalidades futuras

- **Módulos futuros ainda não implementados:** apenas o módulo de **Multiplicação** (`2` ao `10`) está ativo nas 3 modalidades. Os módulos **Adição**, **Subtração**, **Divisão**, **Problemas Matemáticos** e **Desafios Olímpicos** permanecem marcados como *Em breve*.
- **Fechamento programático em PWA/Web:** navegadores modernos e o Android não permitem que páginas ou PWAs encerrem a janela/processo via código; por isso o app orienta de forma transparente como fechar pelo sistema.
- **Armazenamento exclusivo no aparelho:** como não há backend nem login, limpar os dados do navegador/site apaga o histórico salvo localmente.
