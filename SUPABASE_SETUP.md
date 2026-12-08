# Configuração do Banco de Dados Supabase — Santuário Senhor do Bonfim

Este sistema já está com o **projeto Supabase provisionado** (`vognqzdzpknhsrainkeb`, região `sa-east-1` — São Paulo), com as migrações `001` a `004` aplicadas e a Edge Function `admin-users` implantada.

## Resumo do que já está configurado na nuvem

- **Site publicado na Vercel:** https://controle-carnes-senhor-do-bonfim.vercel.app
- **Projeto Supabase:** `https://vognqzdzpknhsrainkeb.supabase.co`
- **Banco e Políticas RLS:** tabelas `campanhas`, `carnes` (100 carnês), `lancamentos_carnes`, `ingressos_extra`, `despesas_obra`, `audit_logs` e `user_profiles`.
- **Aprovação obrigatória de contas Google:** ao criar/entrar com uma conta Google que não seja a do Administrador (`leandrocomercial81@gmail.com`), o usuário fica com `ativo = false` até que o Administrador clique em **Autorizar** na aba **Administrador** (que só aparece para o Administrador).

## Passo final para ativar o botão "Entrar ou criar conta com Google"

Para o Google liberar a autenticação no seu domínio, falta apenas vincular um OAuth Client ID do Google Cloud no painel do Supabase:

1. Acesse o [Google Cloud Console → APIs e Serviços → Credenciais](https://console.cloud.google.com/apis/credentials).
2. Clique em **Criar credenciais → ID do cliente OAuth** (*Aplicativo da Web*).
3. Em **Origens JavaScript autorizadas**, adicione:
   - `https://controle-carnes-senhor-do-bonfim.vercel.app`
4. Em **URIs de redirecionamento autorizados**, adicione:
   - `https://vognqzdzpknhsrainkeb.supabase.co/auth/v1/callback`
5. Copie o **ID do cliente** e a **Chave secreta do cliente** gerados.
6. Abra o painel do Supabase em **Authentication → Sign In / Providers → Google**, ative o provedor e cole o **Client ID** e o **Client Secret**.
7. Ainda no Supabase, abra **Authentication → URL Configuration**:
   - **Site URL:** `https://controle-carnes-senhor-do-bonfim.vercel.app`
   - **Redirect URLs:** adicione `https://controle-carnes-senhor-do-bonfim.vercel.app/**` e `http://localhost:5173/**`

8. *(Recomendado para "Esqueci minha senha" e confirmação por código numérico de 6 dígitos)*:
   - Em **Authentication → Email Templates** → **Reset password** e **Confirm signup**, adicione `Código de autenticação: <strong>{{ .Token }}</strong>` no corpo do e-mail para que o usuário receba tanto o link quanto o código de 6 dígitos.

## Desenvolvimento local

```powershell
npm.cmd install
npm.cmd run dev
```

*(O arquivo `.env.local` guarda as chaves locais e não é enviado ao GitHub.)*
