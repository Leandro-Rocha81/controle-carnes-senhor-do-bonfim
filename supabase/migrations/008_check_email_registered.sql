-- ============================================================================
-- Santuário Senhor do Bonfim — Migração 008
-- Verifica de forma segura se um e-mail já está cadastrado antes de enviar
-- e-mail de recuperação de senha (evitando disparos para e-mails inexistentes)
-- ============================================================================

create or replace function public.is_email_registered(p_email text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_normalized text := lower(trim(coalesce(p_email, '')));
begin
  if v_normalized = '' or position('@' in v_normalized) = 0 then
    return false;
  end if;

  return exists (
    select 1
    from auth.users
    where lower(trim(coalesce(email, ''))) = v_normalized
      and deleted_at is null
  )
  or exists (
    select 1
    from public.user_profiles
    where lower(trim(coalesce(email, ''))) = v_normalized
  );
end;
$$;

revoke all on function public.is_email_registered(text) from public;
grant execute on function public.is_email_registered(text) to anon, authenticated;
