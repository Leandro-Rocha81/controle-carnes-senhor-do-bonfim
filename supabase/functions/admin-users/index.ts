// Supabase Edge Function: admin-users
// Permite ao Superadministrador criar usuários, redefinir senhas e alterar permissões
// com segurança utilizando SUPABASE_SERVICE_ROLE_KEY apenas no servidor.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type AdminAction =
  | { action: 'list_users' }
  | {
      action: 'create_user';
      email: string;
      password: string;
      nome: string;
      role: 'superadmin' | 'operador' | 'leitor';
    }
  | { action: 'reset_password'; userId: string; newPassword: string }
  | {
      action: 'update_user';
      userId: string;
      nome?: string;
      role?: 'superadmin' | 'operador' | 'leitor';
      ativo?: boolean;
    }
  | { action: 'delete_user'; userId: string };

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const envSuperadminEmail = (Deno.env.get('SUPERADMIN_EMAIL') ?? '').trim().toLowerCase();

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: 'Variáveis SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY não configuradas.' }, 500);
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user: caller },
      error: authError,
    } = await callerClient.auth.getUser();

    if (authError || !caller) {
      return jsonResponse({ error: 'Sessão inválida ou expirada.' }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const callerEmail = (caller.email ?? '').trim().toLowerCase();
    const { data: callerProfile } = await adminClient
      .from('user_profiles')
      .select('role, ativo')
      .eq('id', caller.id)
      .maybeSingle();

    const { data: campanhaRow } = await adminClient
      .from('campanhas')
      .select('superadmin_email')
      .eq('slug', 'energia-solar-ar')
      .maybeSingle();

    const dbSuperadminEmail = ((campanhaRow?.superadmin_email as string | undefined) ?? '')
      .trim()
      .toLowerCase();

    const isSuperadmin =
      (callerProfile?.role === 'superadmin' && callerProfile?.ativo !== false) ||
      (dbSuperadminEmail !== '' && callerEmail === dbSuperadminEmail) ||
      (envSuperadminEmail !== '' && callerEmail === envSuperadminEmail);

    if (!isSuperadmin) {
      return jsonResponse({ error: 'Acesso restrito ao Superadministrador.' }, 403);
    }

    const body = (await req.json()) as AdminAction;

    if (body.action === 'list_users') {
      const { data, error } = await adminClient
        .from('user_profiles')
        .select('*')
        .order('role', { ascending: true })
        .order('created_at', { ascending: false });
      if (error) return jsonResponse({ error: error.message }, 400);
      return jsonResponse({ users: data ?? [] });
    }

    if (body.action === 'create_user') {
      const email = body.email.trim().toLowerCase();
      if (!email || body.password.length < 6) {
        return jsonResponse({ error: 'Informe um e-mail válido e senha com ao menos 6 caracteres.' }, 400);
      }

      const { data: created, error: createError } = await adminClient.auth.admin.createUser({
        email,
        password: body.password,
        email_confirm: true,
        user_metadata: { full_name: body.nome.trim() },
      });

      if (createError || !created.user) {
        return jsonResponse({ error: createError?.message ?? 'Erro ao criar usuário.' }, 400);
      }

      const { data: profile, error: profileError } = await adminClient
        .from('user_profiles')
        .upsert(
          {
            id: created.user.id,
            email,
            full_name: body.nome.trim() || email.split('@')[0],
            role: body.role,
            ativo: true,
            provider: 'email',
          },
          { onConflict: 'id' },
        )
        .select('*')
        .single();

      if (profileError) {
        return jsonResponse({ error: profileError.message }, 400);
      }

      return jsonResponse({ user: profile });
    }

    if (body.action === 'reset_password') {
      if (!body.userId || body.newPassword.length < 6) {
        return jsonResponse({ error: 'A nova senha deve ter no mínimo 6 caracteres.' }, 400);
      }
      const { error } = await adminClient.auth.admin.updateUserById(body.userId, {
        password: body.newPassword,
      });
      if (error) return jsonResponse({ error: error.message }, 400);
      return jsonResponse({ ok: true });
    }

    if (body.action === 'update_user') {
      if (body.userId === caller.id && (body.ativo === false || (body.role && body.role !== 'superadmin'))) {
        return jsonResponse({ error: 'Você não pode desativar ou rebaixar o próprio usuário Superadmin.' }, 400);
      }
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (body.nome !== undefined) patch.full_name = body.nome.trim();
      if (body.role !== undefined) patch.role = body.role;
      if (body.ativo !== undefined) patch.ativo = body.ativo;

      const { data, error } = await adminClient
        .from('user_profiles')
        .update(patch)
        .eq('id', body.userId)
        .select('*')
        .single();

      if (error) return jsonResponse({ error: error.message }, 400);
      return jsonResponse({ user: data });
    }

    if (body.action === 'delete_user') {
      if (!body.userId) {
        return jsonResponse({ error: 'ID do usuário é obrigatório.' }, 400);
      }
      if (body.userId === caller.id) {
        return jsonResponse({ error: 'Você não pode excluir sua própria conta de acesso.' }, 400);
      }

      const { data: targetProfile } = await adminClient
        .from('user_profiles')
        .select('email')
        .eq('id', body.userId)
        .maybeSingle();

      const targetEmail = ((targetProfile?.email as string | undefined) ?? '').trim().toLowerCase();
      if (
        targetEmail &&
        ((dbSuperadminEmail !== '' && targetEmail === dbSuperadminEmail) ||
          (envSuperadminEmail !== '' && targetEmail === envSuperadminEmail))
      ) {
        return jsonResponse({ error: 'Não é permitido excluir o e-mail principal do Superadministrador.' }, 400);
      }

      await adminClient.from('lancamentos_carnes').update({ criado_por: null }).eq('criado_por', body.userId);
      await adminClient.from('ingressos_extra').update({ criado_por: null }).eq('criado_por', body.userId);
      await adminClient.from('despesas_obra').update({ criado_por: null }).eq('criado_por', body.userId);
      await adminClient.from('audit_logs').update({ actor_id: null }).eq('actor_id', body.userId);

      const { error: delAuthErr } = await adminClient.auth.admin.deleteUser(body.userId);
      if (delAuthErr) {
        return jsonResponse({ error: delAuthErr.message }, 400);
      }

      await adminClient.from('user_profiles').delete().eq('id', body.userId);
      return jsonResponse({ ok: true, deletedId: body.userId });
    }

    return jsonResponse({ error: 'Ação desconhecida.' }, 400);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Erro interno na Edge Function admin-users.' },
      500,
    );
  }
});

