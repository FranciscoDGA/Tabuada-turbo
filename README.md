# Tabuada Turbo

Aplicativo web educacional instalável (PWA) projetado prioritariamente para smartphones Android, voltado ao treinamento rápido de multiplicação para crianças de 8 a 10 anos rumo ao **Desafio dos 7 Segundos**.

---

## 1. Apresentação do Tabuada Turbo

O **Tabuada Turbo** transforma a prática das tabuadas em sessões curtas, organizadas e progressivas de **30 perguntas**, com interface colorida, botões grandes fáceis de tocar, feedback imediato e funcionamento local-first sem anúncios, compras, cadastro ou coleta de dados pessoais.

## 2. Objetivo educacional

Preparar estudantes de **8 a 10 anos** (especialmente em preparação para olimpíadas de matemática) para desenvolver simultaneamente:

- **Precisão matemática** nas tabuadas do `2` ao `10` (`2×2` até `10×10`);
- **Velocidade de raciocínio** sob limites progressivos de tempo (`10s → 9s → 8s → 7s`);
- **Consistência**, exigindo desempenho elevado em rodadas consecutivas antes de avançar de nível.

## 3. Funcionalidades

### Disponíveis atualmente
- **Landing Page (`/`) e Dashboard Matemático (`/app`):**
  - Porta de entrada com apresentação visual para crianças e responsáveis, demonstração do exercício, guia passo a passo de instalação no Android e entrada direta no painel de estudo (`/app`);
  - Quando instalado como PWA (`display: standalone`), o aplicativo abre diretamente em `/app`.
- **Módulo de Multiplicação (`2` ao `10`):**
  - Rodadas de exatamente **30 perguntas** aleatórias com distribuição equilibrada (3 a 5 questões por tabuada), espaçamento entre fatos iguais e zero repetições consecutivas da mesma tabuada;
  - Quatro alternativas positivas e distintas por pergunta (apenas 1 correta), com distratores plausíveis e embaralhamento por Fisher-Yates;
  - Avanço automático após feedback visual imediato (e sonoro opcional).
- **Cronômetro progressivo em 4 níveis:**
  - Nível 1 (`10s`), Nível 2 (`9s`), Nível 3 (`8s`) e Nível 4 (`7s — Desafio dos 7 Segundos`);
  - Medição real baseada em relógio monotônico (`performance.now()`), bloqueio síncrono de respostas duplicadas e bloqueio após o vencimento do prazo.
- **Progressão automática:**
  - Promoção exige `>= 27` acertos e `>= 24` respostas corretas no prazo por **2 rodadas consecutivas** no mesmo nível;
  - Rodadas não elegíveis reiniciam a sequência sem rebaixamento de nível; o Nível 4 é o nível máximo (maestria olímpica).
- **Política estrita de interrupções:**
  - Sair da rodada, recarregar/fechar a página ou colocar o app em segundo plano e retornar descarta a rodada em andamento, preservando intactos o histórico concluído e a sequência anterior.
- **Treinamento inteligente:**
  - Classifica cada multiplicação em **Dominada**, **Em desenvolvimento** ou **Precisa de reforço** combinando precisão e tempo de resposta (acertos lentos não são considerados dominados; erros isolados após bom histórico não sofrem penalização excessiva) e ajusta moderadamente a frequência de treino mantendo o equilíbrio entre as tabuadas.
- **Painel de Desempenho e Missão da Bicicleta:**
  - Recordes pessoais, evolução por nível, mapa por tabuada (`2` ao `10`), multiplicações para reforçar, gráfico de evolução do tempo médio, histórico de rodadas, preferências (som e modo sem contagem) e quadro de 11 conquistas com a **Missão da Bicicleta** (meta pessoal motivacional na olimpíada).

### Preparação modular futura (em breve)
A arquitetura possui registro modular preparado, marcado como **Em breve** na tela de seleção (sem simulação nem implementação nesta versão), para: **Adição**, **Subtração**, **Divisão**, **Problemas Matemáticos** e **Desafios Olímpicos**.

## 4. Tecnologias utilizadas

| Camada | Tecnologias e Versões (`package.json`) |
|---|---|
| Interface | React `^19.3.1`, React DOM `^19.3.1`, Lucide React `^1.88.0` |
| Linguagem | TypeScript `^6.0.3` (`strict: true`, sem `any`) |
| Bundler & Estilos | Vite `^8.4.1`, `@vitejs/plugin-react` `^6.3.1`, Tailwind CSS `^4.3.5` (`@tailwindcss/vite`) |
| Tipografia Offline | `@fontsource/fredoka` `^5.3.0`, `@fontsource/nunito` `^5.3.0` (subconjunto `latin` local) |
| Persistência Local | IndexedDB via `idb` `^8.0.4` + `localStorage` |
| Qualidade & Testes | Vitest `^5.1.2`, JSDOM `^29.1.1`, `fake-indexeddb` `^6.2.9`, Testing Library, ESLint `^10.16.0` |

## 5. Arquitetura resumida

- **Núcleo de domínio (`src/core/`):** regras matemáticas, relógio monotônico, máquina de sessão, níveis, pontuação, conquistas e motor adaptativo em TypeScript puro (independentes de React e DOM).
- **Camada de persistência (`src/core/storage/`):** banco IndexedDB `tabuada_turbo_db` (`v1`) com transações `readwrite` atômicas, idempotência por `roundId`, normalização compatível com registros antigos e sincronização de preferências/nível no `localStorage`.
- **Módulos matemáticos (`src/modules/`):** contrato único `MathModuleDefinition` em `registry.ts`, com o módulo de multiplicação implementado em `src/modules/multiplication/`.
- **Interface mobile-first (`src/features/` & `src/components/ui/`):** 6 telas principais otimizadas para telas compactas (`360×640+`) sem rolagem horizontal.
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
│   ├── components/ui/             # Marca, botões, cards, modais, badge, navegação e ilustração
│   ├── core/                      # Motor de domínio, timer, interrupção, inteligência e storage
│   ├── modules/                   # Registro modular e módulo de multiplicação
│   └── features/                  # Telas: landing, home, selection, play, result, performance, achievements
└── tests/
    ├── setup.ts
    ├── unit/                      # Testes do gerador, timer, níveis, pontuação e inteligência
    └── integration/               # Testes de IndexedDB, interrupções, StrictMode, legado e telas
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
- **Dados locais:** resultados e estatísticas continuam sendo gravados localmente no IndexedDB e `localStorage` mesmo em modo offline.

## 13. Instalação no Android

1. Acesse a URL publicada em **HTTPS** pelo navegador **Google Chrome** (ou Samsung Internet) no Android.
2. Toque no botão **"Instalar Tabuada Turbo no celular"** (quando exibido pelo navegador) ou abra o menu do navegador (`⋮`) e escolha **"Instalar aplicativo"** / **"Adicionar à tela inicial"**.
3. O aplicativo será instalado com ícone próprio (`192×192`, `512×512` e `maskable`), abrindo em janela dedicada (`display: standalone`) em orientação retrato.

## 14. Armazenamento e privacidade

- **100% local-first:** todo o histórico de rodadas, respostas individuais, estatísticas adaptativas e conquistas fica apenas no dispositivo do usuário (IndexedDB `tabuada_turbo_db` + chaves de preferências/nível no `localStorage`).
- **Zero coleta de dados pessoais:** não há login, cadastro, formulário de dados infantis, localização, publicidade, analytics ou envio de informações para servidores externos.
- O aplicativo também solicita armazenamento persistente (`navigator.storage.persist()`) ao navegador quando suportado para reduzir risco de remoção automática do histórico.

## 15. Preparação para publicação na Vercel

O repositório está pronto para importação direta no painel da **Vercel**:

1. Acesse [vercel.com/new](https://vercel.com/new) e importe o repositório `FranciscoDGA/Tabuada-turbo` do GitHub.
2. Configurações detectadas / recomendadas (já definidas em [vercel.json](vercel.json)):
   - **Framework Preset:** `Vite`
   - **Root Directory:** `./` (raiz do repositório)
   - **Install Command:** `npm install`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Variáveis de ambiente:** nenhuma necessária (aplicação 100% client-side / local-first).
3. Após a publicação, a Vercel fornece automaticamente uma URL **HTTPS**, habilitando o registro do Service Worker e a instalação no Android.
4. O arquivo [vercel.json](vercel.json) já aplica rewrites SPA para `/app`, headers de segurança HTTP (`Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) e regras de cache corretas para `/sw.js`, `/manifest.webmanifest` e `/assets/*`.

## 16. Limitações conhecidas e funcionalidades futuras

- **Módulos futuros ainda não implementados:** apenas o módulo de **Multiplicação** (`2` ao `10`) está ativo. Os módulos **Adição**, **Subtração**, **Divisão**, **Problemas Matemáticos** e **Desafios Olímpicos** aparecem estruturalmente marcados como *Em breve* e não estão habilitados nesta versão.
- **Recursos planejados fora desta versão:** mecânicas de longo prazo (mapas de aventura, personagens colecionáveis, duelos online, rankings públicos, turmas escolares, chat e sincronização em nuvem) não fazem parte desta entrega inicial.
- **Armazenamento exclusivo no aparelho:** como não há backend nem login, limpar os dados do navegador/site apaga o histórico salvo localmente.
- **Validação em hardware Android físico:** o funcionamento offline com Service Worker, persistência local e responsividade em telas pequenas (`360×640`), tablet (`768×1024`) e desktop (`1280×800`) foram validados em Google Chrome headless; a instalação pelo ícone nativo em aparelho Android físico deve ser confirmada na URL HTTPS publicada após o deploy.
