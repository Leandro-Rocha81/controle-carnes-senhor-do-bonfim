import {
  AppStateSnapshot,
  AppUserProfile,
  Campanha,
  UserRole,
} from '../../types/domain';
import { saveLocalSnapshot } from '../localStore';
import { configuredSuperadminEmail, supabase } from '../supabaseClient';
import { appendAudit, makeUuid } from './types';

export function isEmailSuperadmin(email: string | null | undefined, campanha: Campanha): boolean {
  const normalized = (email ?? '').trim().toLowerCase();
  if (!normalized) return false;
  const configured = (campanha.superadminEmail || configuredSuperadminEmail || '').trim().toLowerCase();
  return Boolean(configured) && normalized === configured;
}

function mapSupabaseUserRow(row: Record<string, unknown>): AppUserProfile {
  const roleRaw = String(row.role ?? 'operador');
  const role: UserRole =
    roleRaw === 'superadmin' || roleRaw === 'leitor' ? roleRaw : 'operador';
  return {
    id: String(row.id),
    email: String(row.email ?? ''),
    nome: String(row.full_name ?? ''),
    role,
    ativo: row.ativo !== false,
    provider: row.provider === 'google' ? 'google' : 'email',
    createdAt: String(row.created_at ?? new Date().toISOString()),
    lastSignInAt: row.last_sign_in_at ? String(row.last_sign_in_at) : undefined,
  };
}

export async function fetchCurrentUserProfile(
  useSupabase: boolean,
  campanha: Campanha,
  userId: string,
  email: string,
  nomeFallback?: string,
  provider: 'google' | 'email' = 'email',
): Promise<AppUserProfile> {
  const normalizedEmail = email.trim().toLowerCase();
  const matchesSuperEmail = isEmailSuperadmin(normalizedEmail, campanha);

  if (useSupabase && supabase && userId) {
    const { data } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (data) {
      const mapped = mapSupabaseUserRow(data as Record<string, unknown>);
      if (matchesSuperEmail && (mapped.role !== 'superadmin' || !mapped.ativo)) {
        return { ...mapped, role: 'superadmin', ativo: true };
      }
      return mapped;
    }
  }

  return {
    id: userId || 'local-session',
    email: normalizedEmail,
    nome: nomeFallback?.trim() || normalizedEmail.split('@')[0] || 'Tesouraria',
    role: matchesSuperEmail ? 'superadmin' : 'operador',
    ativo: true,
    provider,
    createdAt: new Date().toISOString(),
  };
}

export async function fetchManagedUsers(
  useSupabase: boolean,
  current: AppStateSnapshot,
): Promise<AppUserProfile[]> {
  if (!useSupabase || !supabase) {
    return [...(current.users ?? [])].sort((a, b) => {
      if (a.role === 'superadmin' && b.role !== 'superadmin') return -1;
      if (b.role === 'superadmin' && a.role !== 'superadmin') return 1;
      return a.email.localeCompare(b.email);
    });
  }

  try {
    const { data, error } = await supabase.functions.invoke<{
      users?: Record<string, unknown>[];
      error?: string;
    }>('admin-users', {
      body: { action: 'list_users' },
    });
    if (!error && data && Array.isArray(data.users)) {
      return data.users.map(mapSupabaseUserRow);
    }
  } catch {
    // Fallback para consulta direta na tabela user_profiles caso a Edge Function ainda não esteja implantada
  }

  const { data, error } = await supabase
    .from('user_profiles')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    if (/does not exist/i.test(error.message)) {
      return [];
    }
    throw new Error(error.message);
  }
  return (data ?? []).map((r) => mapSupabaseUserRow(r as Record<string, unknown>));
}

export interface CreateManagedUserInput {
  email: string;
  password: string;
  nome: string;
  role: UserRole;
}

export async function createManagedUser(
  useSupabase: boolean,
  current: AppStateSnapshot,
  input: CreateManagedUserInput,
  actorEmail: string,
): Promise<{ user: AppUserProfile; snapshot: AppStateSnapshot }> {
  const email = input.email.trim().toLowerCase();
  const nome = input.nome.trim() || email.split('@')[0];

  if (!email || !email.includes('@')) {
    throw new Error('Informe um e-mail válido para o novo usuário.');
  }
  if (input.password.length < 6) {
    throw new Error('A senha inicial deve ter no mínimo 6 caracteres.');
  }

  if (useSupabase && supabase) {
    const { data, error } = await supabase.functions.invoke<{
      user?: Record<string, unknown>;
      error?: string;
    }>('admin-users', {
      body: {
        action: 'create_user',
        email,
        password: input.password,
        nome,
        role: input.role,
      },
    });

    if (error || data?.error || !data?.user) {
      throw new Error(
        data?.error ||
          error?.message ||
          'Para criar usuários diretamente pelo painel, implante a Edge Function admin-users no Supabase (veja SUPABASE_SETUP.md) ou peça ao colaborador para usar "Entrar com Google".',
      );
    }

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'usuario',
      entidadeId: String(data.user.id ?? ''),
      acao: 'CRIAR_USUARIO',
      resumo: `Usuário criado: ${email} (${input.role})`,
      actorEmail,
    });
    return { user: mapSupabaseUserRow(data.user), snapshot: current };
  }

  const existingUsers = current.users ?? [];
  if (existingUsers.some((u) => u.email.toLowerCase() === email)) {
    throw new Error('Já existe um usuário cadastrado com este e-mail.');
  }

  const created: AppUserProfile = {
    id: makeUuid(),
    email,
    nome,
    role: input.role,
    ativo: true,
    provider: 'email',
    localPassword: input.password,
    createdAt: new Date().toISOString(),
  };

  const next: AppStateSnapshot = {
    ...current,
    users: [...existingUsers, created],
  };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    entidade: 'usuario',
    entidadeId: created.id,
    acao: 'CRIAR_USUARIO',
    resumo: `Usuário criado: ${email} (${input.role})`,
    actorEmail,
  });
  saveLocalSnapshot(next);
  return { user: created, snapshot: next };
}

export async function resetManagedUserPassword(
  useSupabase: boolean,
  current: AppStateSnapshot,
  input: { userId: string; email: string; newPassword?: string; mode: 'direct' | 'email_link' },
  actorEmail: string,
): Promise<{ message: string; snapshot: AppStateSnapshot }> {
  const targetEmail = input.email.trim().toLowerCase();

  if (input.mode === 'email_link') {
    if (useSupabase && supabase) {
      const { error } = await supabase.auth.resetPasswordForEmail(targetEmail, {
        redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      });
      if (error) throw new Error(error.message);
      await appendAudit(true, current, {
        campanhaId: current.campanha.id,
        entidade: 'usuario',
        entidadeId: input.userId,
        acao: 'ENVIAR_LINK_SENHA',
        resumo: `Link de redefinição enviado para ${targetEmail}`,
        actorEmail,
      });
      return {
        message: `Link oficial de redefinição enviado para ${targetEmail}.`,
        snapshot: current,
      };
    }

    const next = structuredClone(current);
    await appendAudit(false, next, {
      campanhaId: current.campanha.id,
      entidade: 'usuario',
      entidadeId: input.userId,
      acao: 'ENVIAR_LINK_SENHA',
      resumo: `Simulação (Modo Local): link de redefinição para ${targetEmail}`,
      actorEmail,
    });
    saveLocalSnapshot(next);
    return {
      message: `Modo Local: e-mail de redefinição registrado para ${targetEmail}.`,
      snapshot: next,
    };
  }

  const newPassword = (input.newPassword ?? '').trim();
  if (newPassword.length < 6) {
    throw new Error('A nova senha deve ter no mínimo 6 caracteres.');
  }

  if (useSupabase && supabase) {
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>(
      'admin-users',
      {
        body: {
          action: 'reset_password',
          userId: input.userId,
          newPassword,
        },
      },
    );
    if (error || data?.error) {
      throw new Error(
        data?.error ||
          error?.message ||
          'Para redefinir senhas diretamente pelo painel, implante a Edge Function admin-users ou use o botão "Enviar link por e-mail".',
      );
    }
    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'usuario',
      entidadeId: input.userId,
      acao: 'RESETAR_SENHA',
      resumo: `Senha redefinida diretamente pelo Superadmin para ${targetEmail}`,
      actorEmail,
    });
    return {
      message: `Senha de ${targetEmail} atualizada com sucesso.`,
      snapshot: current,
    };
  }

  const next: AppStateSnapshot = {
    ...current,
    users: (current.users ?? []).map((u) =>
      u.id === input.userId ? { ...u, localPassword: newPassword } : u,
    ),
  };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    entidade: 'usuario',
    entidadeId: input.userId,
    acao: 'RESETAR_SENHA',
    resumo: `Senha redefinida (Modo Local) para ${targetEmail}`,
    actorEmail,
  });
  saveLocalSnapshot(next);
  return {
    message: `Senha de ${targetEmail} atualizada no Modo Local.`,
    snapshot: next,
  };
}

export async function updateManagedUser(
  useSupabase: boolean,
  current: AppStateSnapshot,
  input: { userId: string; nome?: string; role?: UserRole; ativo?: boolean },
  actorEmail: string,
): Promise<{ user: AppUserProfile; snapshot: AppStateSnapshot }> {
  if (useSupabase && supabase) {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (input.nome !== undefined) patch.full_name = input.nome.trim();
    if (input.role !== undefined) patch.role = input.role;
    if (input.ativo !== undefined) patch.ativo = input.ativo;

    const { data, error } = await supabase
      .from('user_profiles')
      .update(patch)
      .eq('id', input.userId)
      .select('*')
      .single();

    if (error) {
      // Tenta via Edge Function se disponível
      const { data: fnData, error: fnErr } = await supabase.functions.invoke<{
        user?: Record<string, unknown>;
        error?: string;
      }>('admin-users', {
        body: { action: 'update_user', ...input },
      });
      if (fnErr || fnData?.error || !fnData?.user) {
        throw new Error(fnData?.error ?? error.message);
      }
      await appendAudit(true, current, {
        campanhaId: current.campanha.id,
        entidade: 'usuario',
        entidadeId: input.userId,
        acao: 'ATUALIZAR_USUARIO',
        resumo: `Perfil atualizado para ${String(fnData.user.email ?? '')}`,
        actorEmail,
      });
      return { user: mapSupabaseUserRow(fnData.user), snapshot: current };
    }

    const mapped = mapSupabaseUserRow(data as Record<string, unknown>);
    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'usuario',
      entidadeId: input.userId,
      acao: 'ATUALIZAR_USUARIO',
      resumo: `Permissão/status atualizado: ${mapped.email} (${mapped.role}, ${mapped.ativo ? 'Ativo' : 'Bloqueado'})`,
      actorEmail,
    });
    return { user: mapped, snapshot: current };
  }

  let updatedUser: AppUserProfile | undefined;
  const nextUsers = (current.users ?? []).map((u) => {
    if (u.id !== input.userId) return u;
    updatedUser = {
      ...u,
      nome: input.nome !== undefined ? input.nome.trim() : u.nome,
      role: input.role !== undefined ? input.role : u.role,
      ativo: input.ativo !== undefined ? input.ativo : u.ativo,
    };
    return updatedUser;
  });

  if (!updatedUser) throw new Error('Usuário não encontrado.');

  const next: AppStateSnapshot = { ...current, users: nextUsers };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    entidade: 'usuario',
    entidadeId: input.userId,
    acao: 'ATUALIZAR_USUARIO',
    resumo: `Permissão/status atualizado: ${updatedUser.email} (${updatedUser.role}, ${updatedUser.ativo ? 'Ativo' : 'Bloqueado'})`,
    actorEmail,
  });
  saveLocalSnapshot(next);
  return { user: updatedUser, snapshot: next };
}

export async function deleteManagedUser(
  useSupabase: boolean,
  current: AppStateSnapshot,
  input: { userId: string; email: string },
  actorEmail: string,
): Promise<{ message: string; snapshot: AppStateSnapshot }> {
  const targetEmail = input.email.trim().toLowerCase();
  if (!input.userId) {
    throw new Error('Usuário inválido para exclusão.');
  }
  if (targetEmail && targetEmail === actorEmail.trim().toLowerCase()) {
    throw new Error('Você não pode excluir a própria conta conectada.');
  }
  if (isEmailSuperadmin(targetEmail, current.campanha)) {
    throw new Error('Não é permitido excluir o e-mail principal do Superadministrador.');
  }

  if (useSupabase && supabase) {
    const { data, error } = await supabase.functions.invoke<{
      ok?: boolean;
      error?: string;
    }>('admin-users', {
      body: { action: 'delete_user', userId: input.userId },
    });

    if (error || data?.error || !data?.ok) {
      throw new Error(
        data?.error ||
          error?.message ||
          'Não foi possível excluir a conta no Supabase. Confira se a Edge Function admin-users está atualizada.',
      );
    }

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'usuario',
      entidadeId: input.userId,
      acao: 'EXCLUIR_USUARIO',
      resumo: `Conta excluída pelo Superadmin: ${targetEmail || input.userId}`,
      actorEmail,
    });

    return {
      message: `Conta ${targetEmail || 'selecionada'} excluída permanentemente.`,
      snapshot: current,
    };
  }

  const nextUsers = (current.users ?? []).filter((u) => u.id !== input.userId);
  if (nextUsers.length === (current.users ?? []).length) {
    throw new Error('Usuário não encontrado no armazenamento local.');
  }

  const next: AppStateSnapshot = { ...current, users: nextUsers };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    entidade: 'usuario',
    entidadeId: input.userId,
    acao: 'EXCLUIR_USUARIO',
    resumo: `Conta excluída (Modo Local): ${targetEmail || input.userId}`,
    actorEmail,
  });
  saveLocalSnapshot(next);
  return {
    message: `Conta ${targetEmail || 'selecionada'} excluída do sistema.`,
    snapshot: next,
  };
}

