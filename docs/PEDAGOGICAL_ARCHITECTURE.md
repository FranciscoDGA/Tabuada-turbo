# Arquitetura Pedagógica e Evolução Futura — Tabuada Turbo

Este documento registra os critérios pedagógicos do **Treinador Matemático Inteligente**, as integrações curriculares para novos módulos e as diretrizes arquiteturais para a futura implantação dos ambientes **Familiar** e **Escolar**, comercialização responsável e proteção infantil.

---

## 1. Critérios Objetivos de Classificação e Domínio (`src/core/mathCoach.ts`)

O treinador avalia cada fato matemático individualmente considerando evidências acumuladas em rodadas oficiais e intervenções pedagógicas:

1. **Nunca comprova domínio com 1 único acerto:** fatos com menos de `3` evidências totais permanecem em **Em desenvolvimento** (`partial_understanding`) ou **Precisa de reforço** caso haja erro.
2. **Velocidade não substitui compreensão:** acertos lentos e consistentes sem erros nem timeouts são tratados como conhecimento legítimo (nunca como incapacidade ou necessidade punitiva de reforço).
3. **Domínio consistente (`mastered` / `consolidated`):** exige ao menos `3` evidências, precisão combinada `>= 85%`, zero erros ou timeouts nos últimos `2` registros, aprovação na última verificação pós-intervenção (quando houve intervenção) e evidência em múltiplos momentos ou formatos variados.
4. **Dificuldades diferenciadas por padrão:**
   - `punctual_slip`: deslize isolado sem reincidência.
   - `recurring_difficulty`: erros/timeouts recorrentes ou falha após intervenção inicial.
   - `possible_prerequisite_gap`: falha persistente após Nível 2 ou lacuna detectada na verificação de pré-requisitos.

---

## 2. Intervenção Pedagógica Progressiva em 3 Níveis (`src/core/reinforcement.ts`)

- **Nível 1 — Reforço direcionado:** grupos visuais, adição repetida, propriedade comutativa, prática em formatos variados (`decomposition`, `commutative`, `missing_factor`, `direct`) sem repetição mecânica consecutiva e verificação com enunciado inédito sem dica antecipada.
- **Nível 2 — Nova estratégia de raciocínio:** quando o Nível 1 não consolidou ou há reincidência, apresenta caminhos matemáticos alternativos (ex.: `7 × 8` por `5 × 8 + 2 × 8` ou por `7 × 4 = 28` dobrando para `56`), permitindo alternar explicações durante o estudo.
- **Nível 3 — Reconstrução de pré-requisitos:** antes de assumir lacuna em adição básica, aplica verificação rápida em `grouping` (agrupamentos), `addition` e `repeated_addition`, exibindo reconstrução guiada apenas para os pré-requisitos com dificuldade.
- **Regra de progressão oficial preservada:** nenhuma intervenção ou reforço altera resultados de rodadas oficiais nem promove o aluno; o avanço continua exigindo `30/30` dentro do prazo em `2` rodadas consecutivas.

---

## 3. Integração de Módulos Futuros ao Grafo Curricular (`src/core/curriculumGraph.ts`)

Atualmente somente **Multiplicação (`2` ao `10`)** está ativa (`status: 'available'`). Os módulos **Adição**, **Subtração**, **Divisão**, **Problemas Matemáticos** e **Desafios Olímpicos** permanecem planejados (`status: 'planned'`), mapeados por dependências conceituais:

- Novos módulos devem implementar a interface `MathModuleDefinition` em `src/modules/registry.ts` e registrar seus nós e pré-requisitos em `CURRICULUM_GRAPH`.
- O percurso do aluno é individualizado pela demonstração real de domínio (`evaluateNodeReadiness`), sem travas rígidas por idade ou série.
- Exemplo: **Divisão** dependerá de `prereq_quantity_grouping` e `mul_foundations`, permitindo utilizar os mesmos avaliadores de `mathCoach.ts` e `learningMap.ts` parametrizados por `moduleId`.

---

## 4. Preparação para Ambientes Familiar e Escolar (Escopo Futuro)

Para suportar futuramente os ambientes **Aluno**, **Família** e **Escola** sem reconstruir o motor pedagógico:

1. **Perfil único da criança:** um único `learnerId` centraliza o histórico matemático e o `FactCoachMemoryRecord`, evitando contas duplicadas quando vinculada simultaneamente a uma família e a uma ou mais escolas.
2. **Origem das atividades (`ActivityOrigin`):** os tipos `RoundSummary` e `ReinforcementSessionRecord` já contemplam o campo opcional `activityOrigin` (`'free_training' | 'family' | 'school'`).
3. **Atividades recomendadas com mediação adulta:** o treinador identifica dificuldades (`AdultSupportSummary`), sugere atividades e permite que responsáveis ou professores decidam quando aplicá-las.
4. **Visão coletiva escolar futura:** no backend futuro, agregações por turma cruzarão `FactCoachMemoryRecord` anônimos por habilidade para recomendar intervenções coletivas sem perder recomendações individuais.

---

## 5. Preparação Comercial e Degustação Gratuita (Escopo Futuro)

- **Não implementado nesta etapa:** não existem contas, autenticação, planos pagos, gateways ou cobrança recorrente no código atual.
- **Diretriz para implantação futura:**
  - Separação clara entre **Licença Escolar** (gerida pela escola) e **Assinatura Familiar** (contratada por responsáveis).
  - Suporte a **degustação gratuita do ambiente familiar** vinculada por convite escolar, mantendo o mesmo `learnerId` da criança sem duplicação de conta nem perda do histórico prévio quando a família optar ou não pela assinatura própria.

---

## 6. Privacidade, Proteção Infantil e LGPD

- **Estado atual (100% local-first):** zero coleta de dados pessoais, zero envio a servidores externos, zero analytics, zero publicidade.
- **Requisitos obrigatórios para fases futuras online:**
  - Consentimento verificável dos pais ou responsáveis legais conforme o **Art. 14 da LGPD** (Lei nº 13.709/2018) e o Estatuto da Criança e do Adolescente.
  - Minimização estrita de dados (armazenar apenas desempenho matemático, sem dados clínicos ou perfis comportamentais sensíveis).
  - Isolamento de acesso por vínculo autorizado (`family` / `school` RBAC) e proibição absoluta de publicidade comportamental ou venda de dados infantis.
  - Manutenção explícita dos limites da ferramenta: apoio pedagógico digital, nunca substituto de professores, responsáveis ou avaliações especializadas.
