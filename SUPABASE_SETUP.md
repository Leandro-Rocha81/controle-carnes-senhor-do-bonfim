# Configuração do Banco de Dados Supabase — Santuário Senhor do Bonfim

Guia completo para provisionar, migrar e proteger o banco de dados PostgreSQL no **Supabase** (plano gratuito `FREE`, com proteção anti-pausa custo zero).

> **Segurança:** nunca publique chaves `service_role`, arquivos `.env.local` ou backups `.json`/`.xlsx` com dados reais de contribuintes em repositórios públicos.

---

## 1. Pré-requisitos

1. Crie uma conta gratuita no [Supabase](https://supabase.com/dashboard) e crie um novo projeto (região recomendada: `sa-east-1` — São Paulo).
2. Copie em **Project Settings → API**:
   - **Project URL:** `https://<SEU_PROJECT_REF>.supabase.co`
   - **Anon / Publishable Key:** `<SUA_CHAVE_ANON_PUBLICA>`
3. Copie `.env.example` para `.env.local` e preencha:

```env
VITE_SUPABASE_URL=https://<SEU_PROJECT_REF>.supabase.co
VITE_SUPABASE_ANON_KEY=<SUA_CHAVE_ANON_PUBLICA>
VITE_SUPERADMIN_EMAIL=superadmin@seudominio.org
```

---

## 2. Executar as Migrações SQL (em ordem)

No painel do Supabase, acesse **SQL Editor** e execute os arquivos da pasta `supabase/migrations/` na ordem numérica:

1. `001_initial_schema.sql` — Schema base (`campanhas`, `carnes`, `lancamentos_carnes`, `ingressos_extra`, `despesas_obra`, `audit_logs`), RLS inicial e bucket privado `comprovantes`.
2. `002_santuario_auth_superadmin.sql` — Identidade Santuário, tabela `user_profiles`, papéis (`superadmin`, `operador`, `leitor`) e helpers RBAC.
3. `003_google_approval_workflow.sql` — Fluxo de aprovação obrigatória (`ativo = false` para novos cadastros até liberação pelo Superadministrador).
4. `004_security_hardening.sql` — Endurecimento de políticas RLS e proteção contra elevação de privilégio.
5. `005_operador_permissions_and_realtime.sql` — Permissões operacionais e publicação `supabase_realtime`.
6. `006_user_delete_constraints.sql` — Restrições seguras para exclusão de usuários.
7. `007_database_usage_stats.sql` — RPC `get_database_usage_stats()` para telemetria de uso do banco e Storage.
8. `008_check_email_registered.sql` — RPC `is_email_registered()` para validar recuperação de senha.
9. `009_unique_parcela_lancamento.sql` — Constraint impedindo pagamento duplicado para a mesma parcela.
10. `010_audit_rls_and_indexes.sql` — Índices de performance e reforço de RLS em `audit_logs`.
11. `011_modulos_transparencia_excedente_telefones_logs.sql` — RPC percentual `get_resumo_publico()`, `excedentes_pix`, `conciliacoes_pix`, `carne_telefones` e trigger de imutabilidade em `audit_logs`.
12. `012_fix_audit_trigger_search_path.sql` — Fixação segura de `search_path` no trigger de auditoria.
13. `013_excedentes_manual_crud_rls.sql` — Lançamento manual, edição e exclusão de excedentes Pix com RLS.
14. `014_sugestoes_melhorias.sql` — Tabela `sugestoes_melhorias`, RLS aberta para envio por equipe ativa e Realtime.
15. `015_sistema_heartbeats_antipausa.sql` — Tabela `sistema_heartbeats` (retenção automática dos últimos 30 pings) e RPC `registrar_heartbeat_sistema()` com rate-limit.

---

## 3. Ativar Login com Google (OAuth)

1. Acesse o [Google Cloud Console → Credenciais](https://console.cloud.google.com/apis/credentials).
2. Crie um **ID do cliente OAuth** (*Aplicativo da Web*).
3. Em **Origens JavaScript autorizadas**, informe:
   - `https://<SEU_DOMINIO>.vercel.app`
   - `http://localhost:5173` (desenvolvimento local)
4. Em **URIs de redirecionamento autorizados**, informe:
   - `https://<SEU_PROJECT_REF>.supabase.co/auth/v1/callback`
5. No painel do Supabase, abra **Authentication → Sign In / Providers → Google**, ative o provedor e cole o **Client ID** e o **Client Secret**.
6. Em **Authentication → URL Configuration**, configure:
   - **Site URL:** `https://<SEU_DOMINIO>.vercel.app`
   - **Redirect URLs:** `https://<SEU_DOMINIO>.vercel.app/**` e `http://localhost:5173/**`

> Ao entrar com uma conta Google diferente do `VITE_SUPERADMIN_EMAIL`, o perfil nasce com `ativo = false` e aguarda autorização manual na aba **Administrador**.

---

## 4. Edge Function `admin-users`

Para criação/redefinição/exclusão administrativa de contas pelo painel **Administrador**, implante a função `supabase/functions/admin-users/index.ts` usando a CLI do Supabase e configure o secret `SUPABASE_SERVICE_ROLE_KEY` exclusivamente no servidor (jamais em variáveis `VITE_*`):

```powershell
supabase functions deploy admin-users
```

---

## 5. Templates de E-mail e Segurança Adicional

- Em **Authentication → Email Templates**, traduza os templates **Confirm signup** e **Reset password** para português brasileiro. Caso utilize código numérico de 6 dígitos em SMTP próprio, inclua `{{ .Token }}` no corpo da mensagem.
- Em **Authentication → Providers / Password Security**, recomenda-se ativar **Leaked Password Protection** (disponível conforme o plano do Supabase).

---

## 6. Proteção Anti-Pausa Custo Zero (Plano `FREE`)

O plano gratuito pausa projetos após ~7 dias sem atividade no banco (preservando 100% dos dados para restauração por até 1 ano). Este repositório já inclui duas camadas gratuitas:

1. **Vercel Schedules (`api/supabase-keepalive.mjs` + `vercel.json`):** executa 2× ao dia (`09:00` e `21:00`, fuso `America/Bahia`), mesmo sem novos commits no GitHub.
2. **GitHub Actions (`.github/workflows/supabase-keepalive.yml`):** redundância a cada 48 horas chamando `/api/health?source=github_actions` sem segredos no código.

---

## 7. Desenvolvimento Local

```powershell
npm.cmd install
npm.cmd run dev
```

*(Em Linux/macOS, utilize `npm install` e `npm run dev`.)*
