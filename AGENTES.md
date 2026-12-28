# Catálogo de Agentes e Skills (`AGENTES.md`)

Documentação completa da arquitetura multiagente aplicada no desenvolvimento, segurança, auditoria, design, resiliência e operação do sistema **Santuário Senhor do Bonfim · Gestão de Carnês** (*Campanha para Energia Solar e Refrigeração*).

---

## 1. Visão Geral da Orquestração Multiagente

O projeto foi construído e evoluído em ondas coordenadas de agentes especializados, com **separação estrita de responsabilidade por arquivo** (zero colisões de edição), protocolo **Plan / Execute** com validação do **Agente 01 (Supervisor)**, preservação do grafo acíclico (DAG) em `src/services/repo/` e gate de qualidade obrigatório (`typecheck`, `build`, testes automatizados e auditoria anti-slop).

```mermaid
flowchart TD
  U["Solicitação do Usuário"] --> A01["Agente 01 · Supervisor e Orquestrador"]
  A01 --> P["Onda de Pesquisa e Estratégia"]
  P --> A04["Agente 04 · Pesquisador de Tendências"]
  P --> S1["agente-pesquisador-skills"]
  P --> S2["agente-pesquisador-github"]
  P --> S3["agente-pesquisador-web-externo"]
  P --> S4["agente-arquiteto-eficiencia"]
  P --> E["Onda de Engenharia Paralela"]
  E --> A02["Agente 02 · UX/UI Designer"]
  E --> A03["Agente 03 · Frontend / Design Engineer"]
  E --> A05["Agente 05 · Backend e Integrações"]
  E --> A06["Agente 06 · DBA / PostgreSQL"]
  E --> A10["Agente 10 · Dados Financeiros e DevOps"]
  E --> Q["Onda de Auditoria, QA e Documentação"]
  Q --> A07["Agente 07 · Segurança e LGPD"]
  Q --> A08["Agente 08 · Auditor de Erros e Resiliência"]
  Q --> A09["Agente 09 · QA e Testes E2E"]
  Q --> N["Subagentes Nativos (browser, deployment-expert, code-reviewer)"]
  Q --> D["agente-cronista-agentes e agente-arquiteto-readme"]
  Q --> V["Validação Final e Deploy em Produção"]
```

---

## 2. Esquadrão Principal (Agentes 01 a 10)

### Agente 01 · Supervisor e Orquestrador Geral
- **Papel:** Coordenação de ponta a ponta, aprovação de fases, designação estratégica dos Agentes 09 e 10 e validação de cada entrega antes da liberação.
- **Responsabilidades:** Garantir alinhamento prévio com o GitHub, controlar a ativação/desativação segura do modo de manutenção, revisar entregas de todos os agentes e acionar correções imediatas diante de qualquer falha lógica, visual ou de segurança.
- **Entregas no projeto:** Orquestração completa dos módulos de transparência, excedente Pix, múltiplos WhatsApps, relatório PDF, logs imutáveis, sugestões, blindagem anti-pausa custo zero e presença online em tempo real.
- **Skills associadas:** `brainstorming`, `writing-plans`, `executing-plans`, `breakdown-plan`, `verification-before-completion`.

### Agente 02 · Designer Gráfico e UX/UI Designer
- **Papel:** Direção visual, hierarquia de informação, paleta institucional, tipografia, usabilidade e fluxos de navegação.
- **Responsabilidades:** Traduzir a identidade física do carnê e do brasão do Santuário em tokens consistentes (`#9e321c`, `#742010`, `#f2cb16`, `#d6942a`, `#faf6f0`, `#2b1410`), tipografia editorial (`Fraunces` + `IBM Plex Sans`), contraste WCAG AA e layouts responsivos para celular, tablet e desktop.
- **Entregas no projeto:** Paleta Santuário Editorial, tela de login com mosaico, modo apresentação em tela cheia da Assembleia, painel público de transparência apenas percentual e balão interativo de pessoas online.
- **Skills associadas:** `frontend-design`, `graphic-design`, `ui-design`, `ui-ux-pro-max`, `accessibility-compliance`, `taste-copywriting`, `antislop-ui`, `antislop-human`.

### Agente 03 · Engenheiro de Design e Desenvolvedor Frontend
- **Papel:** Implementação de componentes React 19 + TypeScript + Tailwind CSS v4, acessibilidade por teclado, microinterações e performance.
- **Responsabilidades:** Transformar especificações visuais em código limpo com lazy loading por aba, bottom-sheets no mobile, alvos de toque mínimos (`>= 44px`), zero classes `slate-*` / `text-[10px]` / `transition-all` e zero pop-ups nativos do navegador.
- **Entregas no projeto:** `PageHeader.tsx`, `ConfirmDialog.tsx`, `OnlinePresenceWidget.tsx`, `PainelResumo.tsx`, `ContribuintesView.tsx`, `ControleCarnesView.tsx`, `ExcedenteView.tsx`, `ExtraCarneView.tsx`, `AssembleiaView.tsx`, `SugestoesView.tsx`, `LogsView.tsx`, `SuperadminView.tsx`, `AdministracaoView.tsx`, `PublicoView.tsx` e `AuthScreen.tsx`.
- **Skills associadas:** `frontend-ui-engineering`, `react-best-practices`, `vercel-react-best-practices`, `tailwind-design-system`, `responsive-design`, `emil-design-eng`, `antislop-layoutmobile`.

### Agente 04 · Pesquisador de Tendências e Boas Práticas
- **Papel:** Levantamento técnico, estudos de caso e diretrizes de UX/arquitetura antes das implementações.
- **Responsabilidades:** Consolidar pesquisas sobre páginas de manutenção seguras, clareza de painéis de transparência comunitária, ergonomia de formulários financeiros e padrões de leitura de extratos bancários.
- **Entregas no projeto:** Guia técnico para os Módulos 1 a 6 e diretrizes de experiência para telas administrativas e públicas.
- **Skills associadas:** `design-taste-frontend`, `web-design-engineer`, `kpi-dashboard-design`, `data-storytelling`, `find-skills`.

### Agente 05 · Engenheiro de Backend
- **Papel:** Lógica de servidor, camada de repositório, funções serverless, Edge Functions, parsing de PDF e gravação automática de logs de auditoria.
- **Responsabilidades:** Manter a fachada `src/services/repository.ts` sobre os módulos acíclicos em `src/services/repo/`, integrar Supabase com fallback local (`localStore.ts`), orquestrar a Edge Function `admin-users` e disponibilizar rotas serverless leves em `api/`.
- **Entregas no projeto:** `campanhaRepo.ts`, `carnesRepo.ts`, `extrasDespesasRepo.ts`, `usersRepo.ts`, `sugestoesRepo.ts`, `healthRepo.ts`, `api/_pingSupabase.mjs`, `api/health.mjs`, `api/supabase-keepalive.mjs`, `pixPdfParser.ts` e `financialReportPdf.ts`.
- **Skills associadas:** `backend-patterns`, `nodejs-backend-patterns`, `api-design-principles`, `vercel-functions`, `vercel-schedules`, `env-vars`.

### Agente 06 · DBA e Engenheiro de Dados
- **Papel:** Modelagem relacional PostgreSQL 17, migrações idempotentes `001` a `015`, índices, constraints, views, triggers e integridade referencial.
- **Responsabilidades:** Garantir evolução estrutural sem perda de dados em produção, proteção contra duplicidade de parcela, normalização de múltiplos telefones/WhatsApps, estatísticas de uso do banco/Storage e retenção enxuta de heartbeats.
- **Entregas no projeto:** Migrações `001_initial_schema.sql` até `015_sistema_heartbeats_antipausa.sql`, incluindo `carne_telefones`, `excedentes_pix`, `conciliacoes_pix`, `sugestoes_melhorias`, `sistema_heartbeats` e RPCs `get_resumo_publico`, `get_database_usage_stats`, `is_email_registered` e `registrar_heartbeat_sistema`.
- **Skills associadas:** `supabase`, `supabase-postgres-best-practices`, `architecture-patterns`, `architecture-decision-records`.

### Agente 07 · Especialista em Segurança de Aplicação
- **Papel:** Autenticação, autorização (RBAC), políticas RLS, LGPD, proteção de uploads e isolamento do painel público.
- **Responsabilidades:** Assegurar que o painel público (`?publico=1`) nunca trafegue valores monetários em `R$` nem dados pessoais na rede, manter `audit_logs` somente leitura e imutável, validar magic bytes `%PDF-` e tamanho máximo em uploads e impedir vazamento de segredos em repositório público.
- **Entregas no projeto:** Endurecimento RLS nas migrações `004`, `010`, `011`, `012` e `014`, fixação de `search_path` em `prevent_audit_log_mutation()`, sanitização de `localPassword` em backups JSON e higienização de `SUPABASE_SETUP.md`.
- **Skills associadas:** `auth`, `client-side-security`, `vercel-firewall`, `coderabbit-secure`.

### Agente 08 · Especialista em Auditoria de Erros e Brechas
- **Papel:** Revisão de bugs, condições de corrida, precisão decimal, validação de formulários e resiliência contra indisponibilidade.
- **Responsabilidades:** Prevenir duplo pagamento de parcela, corrigir ordem visual direita-para-esquerda na extração de PDF `TheosPix`, detectar banco pausado/inacessível (`isSupabasePausedOrUnreachableError`), proteger `audit_logs` contra sobrescrita em restaurações e aplicar throttle em Supabase Realtime Presence (`5 tracks / 30s`).
- **Entregas no projeto:** Correção `reconstructVisualPageText` em `pixPdfParser.ts`, espelho local de emergência e cofre SHA-256 em `fullBackupIO.ts` e debouncing de presença em `src/App.tsx`.
- **Skills associadas:** `verification`, `code-review`, `antislop-code`, `refactoring-ui`.

### Agente 09 · Engenheiro de Qualidade (QA) e Testes Automatizados E2E *(designação estratégica do Agente 01)*
- **Papel:** Validação matemática, testes de regressão automatizados e conferência ponta a ponta de usabilidade e responsividade.
- **Responsabilidades:** Garantir exatidão em centavos nos cálculos de conciliação Pix e relatórios PDF, rejeição de arquivos inválidos/falsos, ausência de erros de console e conformidade visual entre breakpoints.
- **Entregas no projeto:** Suítes de verificação automatizada (`verify_modules_1_to_6.mjs` e `verify_backup_and_keepalive.mjs`), validação de PDF real binário `TheosPix` e verificação de `typecheck` / `build`.
- **Skills associadas:** `webapp-testing`, `responsiveness-check`, `mobile-responsiveness`, `web-design-guidelines`, `verification-before-completion`.

### Agente 10 · Engenheiro de Dados Financeiros e DevOps *(designação estratégica do Agente 01)*
- **Papel:** Precisão financeira (Excel v4, conciliação Pix, DRE e fluxo de caixa), controle do modo de manutenção e operação custo zero na Vercel + GitHub Actions.
- **Responsabilidades:** Garantir fidelidade OOXML da planilha modelo v4, aritmética inteira em centavos, deploys em produção na Vercel, configuração da sentinela dupla anti-pausa (`Vercel Schedules` + `GitHub Actions`) e telemetria real de `/api/health`.
- **Entregas no projeto:** `excelIO.ts`, `calculations.ts`, `vercel.json`, `.github/workflows/supabase-keepalive.yml`, operação de manutenção controlada (`src/config/maintenance.ts`) e auditoria de deployments `READY`.
- **Skills associadas:** `pdf`, `pdf-extraction`, `xlsx`, `cash-flow-forecast`, `profit-loss`, `deployments-cicd`, `vercel-schedules`.

---

## 3. Subagentes Customizados Criados no Projeto (`define_subagent`)

### 1. `agente-pesquisador-skills`
- **Especialidade:** Descoberta, auditoria e curadoria de skills confiáveis no ecossistema `skills.sh` e no ambiente local.
- **Atuação:** Audita skills oficiais já instaladas (`supabase`, `vercel-plugin`, `antislop*`, `emil-design-eng`, `doc-coauthoring`), recusa pacotes comunitários sem reputação verificada e recomenda o conjunto ideal para cada etapa.
- **Escopo:** Somente descoberta e recomendação; não altera código de produção.

### 2. `agente-pesquisador-github`
- **Especialidade:** Pesquisa interna no repositório e em referências públicas do GitHub (workflows, Actions, templates React + Vite + Supabase e sintaxe Mermaid).
- **Atuação:** Verificou o histórico de commits e ausência prévia de `.github/workflows`, consolidou padrões seguros de `supabase-keepalive.yml` (sem segredos, com `concurrency`, `permissions: {}` e retries) e validou regras de renderização Mermaid no GitHub.
- **Escopo:** Somente leitura via MCP GitHub.

### 3. `agente-pesquisador-web-externo`
- **Especialidade:** Pesquisa em documentações oficiais externas (Supabase, Vercel, GitHub Docs, React/Vite/Tailwind).
- **Atuação:** Confirmou as regras do Supabase Free (pausa em 7 dias / restauração gratuita por 1 ano), limites do Vercel Hobby (`schedules` com jitter fixo de 15 min, funções privadas `schedule/v1beta`, Fluid Compute), regra de 60 dias do GitHub Actions e o limite de rate-limit do **Supabase Realtime Presence** (`5 tracks / 30s` e deduplicação por `presence.key`).
- **Escopo:** Somente leitura / pesquisa externa.

### 4. `agente-arquiteto-eficiencia`
- **Especialidade:** Arquitetura paralela sem conflitos, preservação de DAG, performance e conformidade anti-slop.
- **Atuação:** Definiu a matriz exclusiva de propriedade de arquivos entre frentes paralelas, validou o grafo acíclico em `src/services/repo/`, alertou para a imutabilidade de `audit_logs` no restore de backup e auditou acessibilidade e ergonomia mobile do componente `OnlinePresenceWidget.tsx`.
- **Escopo:** Análise arquitetural e coordenação.

### 5. `agente-cronista-agentes`
- **Especialidade:** Inventário histórico e documentação padronizada do ecossistema multiagente.
- **Atuação:** Consolidou as fichas técnicas individuais de todos os agentes, subagentes customizados, instâncias nativas e matriz de skills para publicação em `AGENTES.md`, garantindo sanitização contra dados sensíveis.
- **Escopo:** Somente leitura / documentação de governança.

### 6. `agente-arquiteto-readme`
- **Especialidade:** Documentação técnica orientada a repositório GitHub público.
- **Atuação:** Auditou `package.json`, `vercel.json`, `src/`, `api/`, `supabase/migrations/001..015`, `.github/workflows/` e `.env.example` para garantir que `README.md` reflita fielmente cada módulo, versão e comando do projeto.
- **Escopo:** Somente leitura / documentação técnica.

---

## 4. Subagentes Nativos Especializados Invocados (`invoke_subagent`)

| # | Papel / Instância | Tipo Nativo | Missão Executada |
| :---: | :--- | :--- | :--- |
| 1 | **Web App Verifier** | `browser` | Verificação inicial ponta a ponta da aplicação web, carga de exemplo, baixa de parcelas, extra-carnê, visão pública e console limpo. |
| 2 | **Santuario UI Verifier** | `browser` | Validação visual da paleta institucional do Santuário, tela de login, barra lateral e painel Superadmin. |
| 3 | **App & Excel Verification Agent** | `browser` | Validação integrada entre a interface web e o fluxo de importação/exportação `.xlsx` fiel ao modelo oficial v4. |
| 4 | **Responsive & Functional QA Verifier** | `browser` | Varredura responsiva em celular, tablet e desktop e verificação de formulários, bloqueio de parcela duplicada e modais. |
| 5 | **Responsive UI & Dashboard QA** | `browser` | Auditoria visual e funcional dos dashboards da Assembleia, modo apresentação e comportamento responsivo. |
| 6 | **Validador de Deploy Vercel** | `deployment-expert` | Auditoria de `vercel.json`, `api/_pingSupabase.mjs`, `api/supabase-keepalive.mjs`, `api/health.mjs` e `.github/workflows/supabase-keepalive.yml` no plano Hobby com smoke test ESM local. |
| 7 | **Auditor de Código e Qualidade** | `code-reviewer` | Revisão técnica de qualidade, segurança, tipagem TypeScript e boas práticas antes do envio em produção. |

---

## 5. Matriz de Skills por Domínio

| Domínio | Skills Utilizadas | Agentes Principais |
| :--- | :--- | :--- |
| **Design, Identidade e Anti-Slop** | `frontend-design`, `graphic-design`, `ui-design`, `ui-ux-pro-max`, `design-taste-frontend`, `web-design-engineer`, `antislop`, `antislop-ui`, `antislop-human`, `antislop-layoutmobile`, `antislop-copywriting` | Agentes 02, 03, 04 |
| **Frontend, Movimento e Acessibilidade** | `frontend-ui-engineering`, `react-best-practices`, `vercel-react-best-practices`, `tailwind-design-system`, `responsive-design`, `mobile-responsiveness`, `emil-design-eng`, `accessibility-compliance` | Agentes 02, 03, 09 |
| **Dashboards e Análise Financeira** | `kpi-dashboard-design`, `data-storytelling`, `data-analysis`, `cash-flow-forecast`, `profit-loss` | Agentes 04, 10 |
| **Backend, Banco e Segurança** | `backend-patterns`, `nodejs-backend-patterns`, `api-design-principles`, `architecture-patterns`, `supabase`, `supabase-postgres-best-practices`, `auth`, `vercel-firewall` | Agentes 05, 06, 07 |
| **PDF e Planilhas Oficiais** | `pdf`, `pdf-extraction`, `xlsx` | Agentes 05, 09, 10 |
| **DevOps, Cloud e Anti-Pausa** | `deployments-cicd`, `vercel-functions`, `vercel-schedules`, `env-vars`, `domains` | Agente 10, `deployment-expert` |
| **Qualidade, Descoberta e Docs** | `verification-before-completion`, `verification`, `code-review`, `antislop-code`, `webapp-testing`, `responsiveness-check`, `find-skills`, `doc-coauthoring` | Agentes 01, 08, 09, `agente-pesquisador-skills`, `agente-cronista-agentes`, `agente-arquiteto-readme` |
