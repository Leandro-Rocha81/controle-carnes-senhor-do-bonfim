-- ============================================================================
-- Santuário Senhor do Bonfim — Migração 003
-- Exigir aprovação do Administrador/Superadmin para contas Google criadas por novos usuários
-- ============================================================================

-- Garante que o e-mail do administrador já fique gravado como Superadmin caso exista
update public.campanhas
set
  superadmin_email = case
    when nullif(trim(superadmin_email), '') is null then 'leandrocomercial81@gmail.com'
    else lower(trim(superadmin_email))
  end,
  updated_at = now()
where slug = 'energia-solar-ar';

-- Atualiza o trigger de sincronização de usuários:
-- 1) O Superadmin configurado entra automaticamente ativo (role = 'superadmin', ativo = true).
-- 2) Qualquer outro usuário que entrar/criar conta via Google entra com ativo = false,
--    aguardando autorização explícita do Administrador no Painel Superadmin.
create or replace function public.handle_auth_user_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_superadmin_email text;
  v_email text;
  v_name text;
  v_provider text;
  v_is_super boolean;
begin
  select lower(trim(superadmin_email))
  into v_superadmin_email
  from public.campanhas
  where slug = 'energia-solar-ar'
  limit 1;

  v_email := lower(trim(coalesce(new.email, '')));
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    split_part(v_email, '@', 1)
  );
  v_provider := coalesce(new.raw_app_meta_data ->> 'provider', 'email');
  v_is_super := v_superadmin_email <> '' and v_email = v_superadmin_email;

  insert into public.user_profiles (id, email, full_name, role, ativo, provider, last_sign_in_at)
  values (
    new.id,
    v_email,
    v_name,
    case when v_is_super then 'superadmin' else 'operador' end,
    case when v_is_super then true else false end,
    case when v_provider = 'google' then 'google' else 'email' end,
    new.last_sign_in_at
  )
  on conflict (id) do update
  set
    email = excluded.email,
    full_name = case
      when nullif(trim(public.user_profiles.full_name), '') is null then excluded.full_name
      else public.user_profiles.full_name
    end,
    role = case
      when v_is_super then 'superadmin'
      else public.user_profiles.role
    end,
    -- Preserva o status ativo já autorizado pelo administrador (nunca auto-libera usuário pendente)
    ativo = case
      when v_is_super then true
      else public.user_profiles.ativo
    end,
    provider = excluded.provider,
    last_sign_in_at = coalesce(excluded.last_sign_in_at, public.user_profiles.last_sign_in_at),
    updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_sync on auth.users;
create trigger on_auth_user_sync
  after insert or update of email, raw_user_meta_data, last_sign_in_at on auth.users
  for each row execute function public.handle_auth_user_sync();

-- Garante que funções auxiliares de segurança não fiquem expostas a anon/public
revoke all on function public.is_superadmin() from public, anon;
revoke all on function public.is_active_staff() from public, anon;
revoke all on function public.is_active_operator() from public, anon;
grant execute on function public.is_superadmin() to authenticated;
grant execute on function public.is_active_staff() to authenticated;
grant execute on function public.is_active_operator() to authenticated;
