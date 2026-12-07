# Configuração do Banco de Dados Supabase — Santuário Senhor do Bonfim

Este sistema foi estruturado para funcionar **100% integrado ao Supabase** (PostgreSQL + Auth Google/E-mail + RLS + Edge Functions + Storage) e também possui **Modo Local (navegador)** automático enquanto você ainda não preenche as chaves no `.env.local`.

## Passo a passo para conectar seu Supabase

1. **Crie o projeto no Supabase**
   - Acesse [supabase.com](https://supabase.com) e crie um novo projeto (sugestão de região: **South America (São Paulo)**).

2. **Execute as migrações SQL (001 e 002)**
   - No painel do Supabase, vá em **SQL Editor → New query**.
   - Cole todo o conteúdo de [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql) e clique em **Run**.
   - Em seguida, abra uma nova query, cole todo o conteúdo de [`supabase/migrations/002_santuario_auth_superadmin.sql`](supabase/migrations/002_santuario_auth_superadmin.sql) e clique em **Run**.
   - Ainda no SQL Editor, defina o seu e-mail como Superadministrador oficial da campanha:
     ```sql
     update public.campanhas
     set superadmin_email = 'seu-email@gmail.com'
     where slug = 'energia-solar-ar';
     ```

3. **Ative o Login com Conta Google (OAuth)**
   - No Google Cloud Console, crie credenciais OAuth 2.0 (*Web application*).
   - Adicione a URL de callback do seu projeto Supabase em *Authorized redirect URIs*:
     `https://SEU-ID-DO-PROJETO.supabase.co/auth/v1/callback`
   - No painel do Supabase, vá em **Authentication → Sign In / Providers → Google**, habilite o provedor e cole o **Client ID** e o **Client Secret** do Google.
   - Em **Authentication → URL Configuration**, adicione as URLs permitidas em **Redirect URLs** (ex.: `http://localhost:5173/**` e o domínio publicado em produção).

4. **Configure o arquivo `.env.local` na raiz do projeto**
   - Copie `.env.example` para `.env.local` e preencha:
     ```env
     VITE_SUPABASE_URL=https://SEU-ID-DO-PROJETO.supabase.co
     VITE_SUPABASE_ANON_KEY=sua-chave-anon-publica
     VITE_SUPERADMIN_EMAIL=seu-email@gmail.com
     ```

5. **(Opcional para criar usuários e resetar senha diretamente no Painel Superadmin) Publique a Edge Function `admin-users`**
   - Sem a Edge Function, você já consegue enviar links de redefinição de senha por e-mail e controlar permissões de quem entra com Google.
   - Para **criar usuários com senha imediata** e **redefinir a senha diretamente** de dentro do Painel Superadmin no site, publique a função [`supabase/functions/admin-users/index.ts`](supabase/functions/admin-users/index.ts):
     ```bash
     supabase functions deploy admin-users
     supabase secrets set SUPERADMIN_EMAIL=seu-email@gmail.com
     ```
     *(A função verifica o JWT do usuário logado e usa `SUPABASE_SERVICE_ROLE_KEY` apenas no servidor, nunca no navegador.)*

6. **Reinicie o servidor de desenvolvimento**
   - Como o PowerShell local bloqueia `npm.ps1` por ExecutionPolicy neste usuário, execute via `npm.cmd`:
     ```powershell
     npm.cmd run dev
     ```
   - Ao abrir o site, clique em **Entrar com Google** (ou entre com e-mail e senha). Como o seu e-mail coincide com `VITE_SUPERADMIN_EMAIL` / `campanhas.superadmin_email`, a aba **Superadmin** aparecerá automaticamente no menu superior.
