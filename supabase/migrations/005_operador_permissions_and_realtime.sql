-- ============================================================================
-- Santuário Senhor do Bonfim — Migração 005
-- 1) Permite ao Operador ativo alterar meta e dados operacionais da campanha,
--    mantendo superadmin_email e login Google protegidos apenas ao Superadmin.
-- 2) Habilita Supabase Realtime para atualização simultânea em tempo real.
-- ============================================================================

-- Trigger de proteção: impede que não-superadmins alterem superadmin_email / permitir_login_google
create or replace function public.guard_campanhas_admin_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_superadmin() then
    new.superadmin_email := old.superadmin_email;
    new.permitir_login_google := old.permitir_login_google;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_campanhas_admin_fields() from public, anon, authenticated;

drop trigger if exists trg_guard_campanhas_admin on public.campanhas;
create trigger trg_guard_campanhas_admin
  before update on public.campanhas
  for each row execute function public.guard_campanhas_admin_fields();

-- Atualiza políticas da tabela campanhas: operador ativo pode atualizar meta e dados operacionais
drop policy if exists "superadmin_write_campanhas" on public.campanhas;
create policy "superadmin_insert_campanhas" on public.campanhas
  for insert to authenticated with check (public.is_superadmin());
create policy "superadmin_delete_campanhas" on public.campanhas
  for delete to authenticated using (public.is_superadmin());
create policy "operator_update_campanhas" on public.campanhas
  for update to authenticated
  using (public.is_active_operator())
  with check (public.is_active_operator());

-- Replica identity FULL para transmissão completa de mudanças/exclusões em tempo real
alter table public.campanhas replica identity full;
alter table public.carnes replica identity full;
alter table public.lancamentos_carnes replica identity full;
alter table public.ingressos_extra replica identity full;
alter table public.despesas_obra replica identity full;
alter table public.user_profiles replica identity full;

-- Publicação Supabase Realtime idempotente para múltiplas pessoas acessando simultaneamente
do $$
declare
  t text;
begin
  foreach t in array array[
    'campanhas',
    'carnes',
    'lancamentos_carnes',
    'ingressos_extra',
    'despesas_obra',
    'user_profiles'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;
