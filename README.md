# Santuário Senhor do Bonfim · Gestão de Carnês

![React 19](https://img.shields.io/badge/React-19.0-9E321C?style=flat-square&logo=react&logoColor=white)
![TypeScript 5.7](https://img.shields.io/badge/TypeScript-5.7-742010?style=flat-square&logo=typescript&logoColor=white)
![Vite 6](https://img.shields.io/badge/Vite-6.2-D6942A?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-B54128?style=flat-square&logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_17-147A55?style=flat-square&logo=supabase&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-Fluid_Compute-2B1410?style=flat-square&logo=vercel&logoColor=white)

Sistema web completo de tesouraria, transparência, prestação de contas em assembleia e auditoria para a **Campanha para Energia Solar e Refrigeração** do **Santuário Senhor do Bonfim** (*Alto do Cruzeiro, Feira de Santana - BA*).

Projetado para operar em **nuvem com custo zero (R$ 0,00)** usando **Supabase (Free)**, **Vercel (Hobby)** e **GitHub Actions**, com proteção automática anti-pausa, sincronização multiusuário em tempo real e cofre de backup integral verificado por SHA-256.

- **Aplicação em produção:** https://controle-carnes-senhor-do-bonfim.vercel.app
- **Painel público de transparência:** https://controle-carnes-senhor-do-bonfim.vercel.app/?publico=1
- **Guia de banco e OAuth:** [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md)
- **Catálogo de agentes e skills:** [`AGENTES.md`](./AGENTES.md)

---

## Sumário

- [Funcionalidades do Sistema](#funcionalidades-do-sistema)
- [Presença Online em Tempo Real](#presença-online-em-tempo-real)
- [Arquitetura do Sistema](#arquitetura-do-sistema)
- [Stack Tecnológica](#stack-tecnológica)
- [Perfis de Acesso e Segurança (RBAC + RLS)](#perfis-de-acesso-e-segurança-rbac--rls)
- [Resiliência e Proteção Anti-Pausa (Custo Zero)](#resiliência-e-proteção-anti-pausa-custo-zero)
- [Estrutura do Repositório](#estrutura-do-repositório)
- [Migrações do Banco de Dados (001 a 015)](#migrações-do-banco-de-dados-001-a-015)
- [Como Executar Localmente](#como-executar-localmente)
- [Variáveis de Ambiente](#variáveis-de-ambiente)
- [Deploy na Vercel e Supabase](#deploy-na-vercel-e-supabase)

---

## Funcionalidades do Sistema

| Módulo / Aba | Acesso | O que faz |
| :--- | :--- | :--- |
| **Resumo Geral** | Todos (logados) | Termômetro da meta, totais arrecadados (Carnês, Extra-Carnê e Excedente Pix líquidos, Pix vs. Dinheiro, despesas da obra e saldo líquido), aderência às 12 parcelas, edição de meta, exportação Excel v4 (`.xlsx`) e geração de extrato em PDF. |
| **Contribuintes** | Todos (logados) | Cadastro e edição de fiéis vinculados aos carnês (`001`+), busca e filtros por situação, **múltiplos números de WhatsApp por contribuinte** (`carne_telefones`), copiar/abrir conversa com 1 clique, exclusão/liberação e atalho direto para dar baixa. |
| **Controle dos Carnês** | Todos (logados) | Dividido em 3 sub-abas: **Carnês** (grid de parcelas 01 a 12, expansão de novos carnês em lote, cobrança WhatsApp e ficha imprimível), **Lançamentos** (diário de pagamentos com bloqueio de duplicidade, conferência e comprovantes no Storage) e **Excedente** (conciliação automática via extrato PDF Pix `TheosPix`, lançamentos manuais, edição e exclusão). |
| **Extra-Carnê** | Todos (logados) | Registro, edição, conferência e estorno de doações fora dos carnês (`Caixinha da Igreja`, `Doação Direta (Padre)`, `Doação Avulsa (Tesouraria)`, `QR Code Igreja`, `Evento / Campanha`, `Outros`) e sub-aba **Despesas da Obra**. |
| **Assembleia** | Todos (logados) | Dashboards dinâmicos para apresentação em reuniões com **modo tela cheia** (recolhendo o menu lateral automaticamente), filtros por origem/parcela, gráfico rosca, distribuição por faixas, fluxo de caixa mensal, DRE por categoria e projeção de meta. |
| **Sugestões** | Todos (logados) | Canal colaborativo onde qualquer usuário ativo (incluindo `Leitor`) envia ideias de melhorias com categoria, título e descrição, acompanha status (`Pendente`, `Em análise`, `Aprovada`, `Implementada`, `Não será implementada`) e lê o parecer da administração. |
| **Administrador** | Superadmin | Gestão de contas (aprovação obrigatória de novos cadastros Google ou e-mail, criação, alteração de papéis, bloqueio, reset de senha e exclusão via Edge Function `admin-users`), configurações globais do site e **monitoramento de consumo do banco e Storage**. |
| **Logs** | Superadmin | Registro imutável de auditoria (somente leitura) com filtros por usuário, módulo, tipo de ação, período e busca, além de visualização detalhada de diff (`Anterior -> Novo`). |
| **Planilha & Supabase** | Superadmin | **Sentinela Custo Zero** (teste manual de ping e histórico de heartbeats), **Cofre de Backup Integral (`.json` com SHA-256)** para todas as 11 tabelas, importação/exportação fiel à planilha oficial v4 (`.xlsx`) e ferramentas do Modo Local. |

### Recursos Transversais

- **Painel Público de Transparência (`?publico=1`):** calcula o percentual da meta diretamente no PostgreSQL (`get_resumo_publico`) e retorna **exclusivamente dados percentuais**, sem expor valores absolutos em `R$` nem dados pessoais na rede.
- **Extrato e Relatório Financeiro em PDF (`ExtratoPdfModal.tsx`):** gera relatório completo por período personalizado (`jsPDF` + `jspdf-autotable`) com saldo inicial, entradas e saídas discriminadas (carnês, extra-carnê, excedentes e despesas), quadro resumo consolidado e registro automático em `audit_logs`.
- **Conciliação Automática de Extrato PDF Pix (`pixPdfParser.ts`):** lê a primeira e a última página do relatório `TheosPix` reconstruindo a ordem visual `(Y desc, X asc)`, valida magic bytes `%PDF-` (limite de 15 MB) e reconcilia o saldo em **centavos inteiros** para exatidão absoluta.
- **Interface Editorial e Responsiva:** identidade visual inspirada no carnê e no brasão do Santuário (`#9e321c`, `#742010`, `#f2cb16`, `#d6942a`, `#faf6f0`), tipografia `Fraunces` + `IBM Plex Sans`, navegação inferior móvel com menu **Mais**, zero pop-ups nativos (`ConfirmDialog` + toasts) e modo de manutenção integrado (`src/config/maintenance.ts`).

---

## Presença Online em Tempo Real

O sistema utiliza **Supabase Realtime (Postgres Changes + Presence)** para manter vários usuários sincronizados simultaneamente e mostrar **quem está online agora**:

- **No computador (menu lateral expandido ou recolhido):** passe o mouse sobre `"Tempo real · X online"` (ou clique / pressione `Enter`) para abrir o balão flutuante com os membros conectados.
- **No celular e tablet:** toque na pílula `"X online"` na barra superior para abrir o balão sem cortes laterais.
- **Informações exibidas:** avatar com iniciais, nome legível, selo `"Você"`, perfil (`Admin`, `Operador`, `Leitor`), horário de entrada, quantidade de abas abertas pela mesma pessoa e **qual aba ela está usando no momento**.
- **Confiabilidade:** deduplicação automática por `user_id`, cleanup seguro (`untrack()` + `removeChannel()`) e re-track com debounce (`1200ms`) para respeitar o limite oficial do Supabase Presence (`5 tracks / 30s`).

---

## Arquitetura do Sistema

```mermaid
flowchart LR
  U["Navegador (React 19 + Vite 6)"] -->|"Auth / REST / RPC / Realtime"| SB["Supabase (PostgreSQL 17 + RLS)"]
  U -->|"Upload privado (signed URL)"| ST["Supabase Storage (comprovantes)"]
  U -->|"Gestão de usuários"| EF["Edge Function (admin-users)"]
  U -->|"GET /api/health"| VH["Vercel Functions (Fluid Compute)"]
  VS["Vercel Schedules (2x/dia)"] -->|"POST privado (schedule/v1beta)"| VK["api/supabase-keepalive.mjs"]
  GA["GitHub Actions (a cada 48h)"] -->|"GET público"| VH
  VK -->|"RPC registrar_heartbeat_sistema"| SB
  VH -->|"RPC registrar_heartbeat_sistema"| SB
```

### Camada de Repositório Acíclica (`src/services/repo/`)

Para manter o código previsível e livre de dependências circulares, a camada de dados segue um grafo acíclico estrito (DAG):

1. **Nível 0 (base):** `src/types/domain.ts`, `src/services/supabaseClient.ts`, `src/services/localStore.ts`, `src/utils/*`
2. **Nível 1 (tipos e auditoria):** `src/services/repo/types.ts` (`makeUuid`, `appendAudit`, upload/URL assinada)
3. **Nível 2 (estado raiz e perfis):** `campanhaRepo.ts`, `usersRepo.ts`
4. **Nível 3 (domínios):** `carnesRepo.ts`, `extrasDespesasRepo.ts`, `sugestoesRepo.ts`, `healthRepo.ts`
5. **Nível 4 (fachada pública):** `src/services/repository.ts` (ponto único importado pelos componentes React)

---

## Stack Tecnológica

| Camada | Tecnologias e Versões (`package.json`) |
| :--- | :--- |
| **Interface** | React `^19.0.0`, React DOM `^19.0.0`, Tailwind CSS `^4.0.9`, Lucide React `^0.475.0` |
| **Linguagem & Build** | TypeScript `^5.7.3`, Vite `^6.2.0`, `@vitejs/plugin-react` `^4.3.4`, `@tailwindcss/vite` `^4.0.9` |
| **Banco, Auth & Tempo Real** | Supabase (`@supabase/supabase-js` `^2.49.1`, PostgreSQL 17, RLS, Auth Google/E-mail, Storage, Realtime, Edge Functions Deno) |
| **Hospedagem & Automação** | Vercel (Fluid Compute, Node.js `26.x`, `@vercel/schedules` `^0.1.0`) e GitHub Actions |
| **Planilhas & PDFs** | SheetJS (`xlsx` `^0.18.5`), JSZip `^3.10.2`, PDF.js (`pdfjs-dist` `^6.5.438`), jsPDF `^4.2.1`, `jspdf-autotable` `^5.0.9` |

---

## Perfis de Acesso e Segurança (RBAC + RLS)

| Perfil | Permissões |
| :--- | :--- |
| **Público (`?publico=1`)** | Visualiza exclusivamente o percentual atingido da meta via RPC segura (`get_resumo_publico`), sem valores em `R$` e sem nomes/telefones. |
| **Leitor** | Visualiza os dados internos da tesouraria e pode enviar, editar e excluir suas próprias sugestões enquanto estiverem com status `Pendente`. |
| **Operador** | Todas as permissões do Leitor + cadastro/edição de contribuintes e WhatsApps, lançamentos de carnês, extra-carnê, despesas, excedente/conciliação PDF Pix, alteração de meta e geração de relatórios. |
| **Superadministrador** | Acesso total, incluindo abas **Administrador**, **Logs** e **Planilha & Supabase**, aprovação/bloqueio/exclusão de usuários, avaliação de sugestões, restauração de backup integral e modo de manutenção. |

- Toda escrita no sistema grava automaticamente um log imutável em `public.audit_logs` (protegido por trigger contra `UPDATE` e `DELETE`).
- Novos cadastros (Google ou e-mail) entram com `ativo = false` e só acessam o sistema após autorização explícita do Superadministrador.
- A chave `SUPABASE_SERVICE_ROLE_KEY` existe **apenas** no servidor da Edge Function `admin-users`, nunca em variáveis `VITE_*`.

---

## Resiliência e Proteção Anti-Pausa (Custo Zero)

Projetos no plano **Free** do Supabase pausam após cerca de 7 dias sem consultas ao banco (mantendo 100% dos dados intactos para restauração por até 1 ano). Este repositório implementa três camadas gratuitas de proteção:

1. **Vercel Schedules (`api/supabase-keepalive.mjs`):** função privada acionada automaticamente às **09:00 e 21:00 (horário da Bahia)** via `experimentalTriggers: [{ "type": "schedule/v1beta" }]`. Continua funcionando mesmo sem novos commits no GitHub.
2. **GitHub Actions (`.github/workflows/supabase-keepalive.yml`):** redundância a cada **48 horas** (`15 12 */2 * *`) chamando `/api/health?source=github_actions` com 3 tentativas, `permissions: {}` e zero segredos no código.
3. **Cofre de Backup Integral (`.json` SHA-256) + Espelho Local:** exportação/restauração de todas as 11 tabelas preservando logs históricos e cópia emergencial salva automaticamente no navegador autenticado.

> **Boa prática:** baixe o **Backup Integral (`.json`)** mensalmente na aba **Planilha & Supabase** e guarde em um armazenamento pessoal privado (OneDrive / Google Drive). **Nunca** envie backups com dados reais para o GitHub público.

---

## Estrutura do Repositório

```text
.
├── .github/workflows/supabase-keepalive.yml   # Sentinela redundante (48h)
├── api/
│   ├── _pingSupabase.mjs                      # Helper interno (prefixo _ não vira rota)
│   ├── health.mjs                             # Endpoint público GET /api/health
│   └── supabase-keepalive.mjs                 # Função privada Vercel Schedules (2x/dia)
├── public/
│   ├── favicon.png / logo-santuario.png / mosaico-carne.png
│   └── templates/modelo_oficial_v4.xlsx
├── src/
│   ├── App.tsx                                # Shell, rotas por aba, Realtime e Presence
│   ├── index.css                              # Tokens Santuário Editorial e acessibilidade
│   ├── config/maintenance.ts                  # Chave de modo de manutenção
│   ├── types/domain.ts                        # Modelos TypeScript compartilhados
│   ├── components/                            # Views e modais (lazy-loaded por aba)
│   │   ├── OnlinePresenceWidget.tsx           # Balão de pessoas online em tempo real
│   │   ├── PainelResumo.tsx · AssembleiaView.tsx · PublicoView.tsx
│   │   ├── ContribuintesView.tsx · ControleCarnesView.tsx · LancamentosView.tsx
│   │   ├── ExcedenteView.tsx · ExtraCarneView.tsx · SugestoesView.tsx
│   │   ├── SuperadminView.tsx · LogsView.tsx · AdministracaoView.tsx
│   │   └── AuthScreen.tsx · LancamentoModal.tsx · ExtratoPdfModal.tsx · ConfirmDialog.tsx · PageHeader.tsx
│   ├── services/
│   │   ├── repository.ts                      # Fachada pública
│   │   ├── supabaseClient.ts · localStore.ts
│   │   └── repo/                              # Módulos acíclicos de dados
│   └── utils/                                 # Cálculos, Excel v4, PDF Pix, Relatório PDF, Backup SHA-256
├── supabase/
│   ├── functions/admin-users/index.ts         # Edge Function de gestão de usuários
│   └── migrations/001..015*.sql               # Migrações versionadas e idempotentes
├── AGENTES.md                                 # Catálogo completo dos agentes e skills
├── SUPABASE_SETUP.md                          # Guia passo a passo de banco e Google OAuth
├── vercel.json                                # Build Vite, schedules e rewrites SPA
└── vite.config.ts
```

---

## Migrações do Banco de Dados (001 a 015)

| Migração | Descrição |
| :--- | :--- |
| `001_initial_schema.sql` | Schema base (`campanhas`, `carnes`, `lancamentos_carnes`, `ingressos_extra`, `despesas_obra`, `audit_logs`), view `vw_controle_carnes`, bucket privado `comprovantes` e seed inicial. |
| `002_santuario_auth_superadmin.sql` | Identidade Santuário, `user_profiles`, papéis RBAC (`superadmin`, `operador`, `leitor`) e sincronização de usuários Auth. |
| `003_google_approval_workflow.sql` | Fluxo de aprovação obrigatória (`ativo = false` para novos cadastros). |
| `004_security_hardening.sql` | Reforço de RLS e proteção contra elevação de privilégio. |
| `005_operador_permissions_and_realtime.sql` | Permissões do perfil `operador` e publicação `supabase_realtime`. |
| `006_user_delete_constraints.sql` | Restrições seguras para exclusão de contas de usuário. |
| `007_database_usage_stats.sql` | RPC `get_database_usage_stats()` para telemetria de uso de banco e Storage. |
| `008_check_email_registered.sql` | RPC `is_email_registered()` para validar recuperação de senha. |
| `009_unique_parcela_lancamento.sql` | Garantia de unicidade contra lançamento duplicado da mesma parcela. |
| `010_audit_rls_and_indexes.sql` | Índices de consulta e reforço de RLS em `audit_logs`. |
| `011_modulos_transparencia_excedente_telefones_logs.sql` | RPC percentual `get_resumo_publico()`, `excedentes_pix`, `conciliacoes_pix`, `carne_telefones` e imutabilidade de `audit_logs`. |
| `012_fix_audit_trigger_search_path.sql` | Fixação segura de `search_path` no trigger de auditoria. |
| `013_excedentes_manual_crud_rls.sql` | CRUD manual de excedentes Pix com RLS e auditoria. |
| `014_sugestoes_melhorias.sql` | Tabela `sugestoes_melhorias`, RLS aberta para equipe ativa e Realtime. |
| `015_sistema_heartbeats_antipausa.sql` | Tabela `sistema_heartbeats` (retenção automática de 30 pings) e RPC `registrar_heartbeat_sistema()` com rate-limit. |

---

## Como Executar Localmente

### Pré-requisitos
- Node.js `22+` (produção roda em `26.x`)
- Projeto gratuito no Supabase (opcional; sem `.env.local` o app inicia automaticamente em **Modo Local** para testes no navegador)

### Scripts disponíveis

| Comando | Ação |
| :--- | :--- |
| `npm run dev` | Inicia o servidor local Vite com hot reload |
| `npm run typecheck` | Executa checagem estrita de tipos (`tsc --noEmit`) |
| `npm run build` | Compila TypeScript e gera bundle de produção em `dist/` |
| `npm run preview` | Serve localmente o build gerado em `dist/` |

### Passo a passo

```bash
git clone https://github.com/Leandro-Rocha81/controle-carnes-senhor-do-bonfim.git
cd controle-carnes-senhor-do-bonfim
cp .env.example .env.local
npm install
npm run dev
```

> **Windows PowerShell:** se a política de execução bloquear scripts `.ps1`, use `npm.cmd install`, `npm.cmd run dev`, `npm.cmd run typecheck` e `npm.cmd run build`.

---

## Variáveis de Ambiente

Copie `.env.example` para `.env.local` (ou configure na Vercel em **Project Settings → Environment Variables**):

| Variável | Obrigatória | Descrição |
| :--- | :---: | :--- |
| `VITE_SUPABASE_URL` | Para modo nuvem | URL pública do projeto Supabase (`https://<project-ref>.supabase.co`). |
| `VITE_SUPABASE_ANON_KEY` | Para modo nuvem | Chave pública `anon` do projeto Supabase. |
| `VITE_SUPERADMIN_EMAIL` | Recomendada | E-mail do Superadministrador principal com acesso aos painéis administrativos. |

> Nunca adicione `SUPABASE_SERVICE_ROLE_KEY` com prefixo `VITE_`. Essa chave fica somente nos secrets da Edge Function `admin-users` no Supabase.

---

## Deploy na Vercel e Supabase

1. Siga o passo a passo de [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md) para executar as migrações `001`–`015`, configurar Google OAuth e implantar `admin-users`.
2. Importe este repositório na **Vercel** (o arquivo `vercel.json` já define build Vite, reescrita SPA protegendo `/api/*` e o agendamento `supabase-keepalive`).
3. Configure `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` e `VITE_SUPERADMIN_EMAIL` nos ambientes **Production / Preview / Development**.
4. Adicione o domínio `.vercel.app` em **Supabase → Authentication → URL Configuration → Redirect URLs**.
5. Após o deploy, confirme o status em `https://<seu-dominio>.vercel.app/api/health` (esperado: `"ok": true, "database": "ACTIVE_HEALTHY"`).
