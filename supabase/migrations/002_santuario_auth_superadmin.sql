-- ============================================================================
-- Santuário Senhor do Bonfim — Migração 002
-- Atualização institucional, Login Google, Perfis de Usuários e Painel Superadmin
--
-- IMPORTANTE: Antes ou depois de executar este script, defina o e-mail do
-- Superadministrador substituindo 'seu-email@gmail.com' na instrução final
-- ou usando o Painel Superadmin na própria aplicação.
-- ============================================================================

-- 1. Novos campos na tabela de campanhas
alter table public.campanhas
  add column if not exists subtitulo_local text not null default 'Alto do Cruzeiro - Feira - BA',
  add column if not exists slogan_campanha text not null default 'Sua fé move montanhas, sua partilha mantém de pé nossa igreja!',
  add column if not exists superadmin_email text not null default '',
  add column if not exists permitir_login_google boolean not null default true;

update public.campanhas
set
  paroquia_nome = 'Santuário Senhor do Bonfim',
  nome = case
    when nome = 'Energia Solar & Ar-Condicionado' then 'Campanha para Energia Solar e Refrigeração'
    else nome
  end,
  subtitulo_local = coalesce(nullif(subtitulo_local, ''), 'Alto do Cruzeiro - Feira - BA'),
  slogan_campanha = coalesce(
    nullif(slogan_campanha, ''),
    'Sua fé move montanhas, sua partilha mantém de pé nossa igreja!'
  ),
  updated_at = now()
where slug = 'energia-solar-ar';

-- 2. Tabela de perfis e permissões dos usuários autenticados (Google ou E-mail/Senha)
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  role text not null default 'operador' check (role in ('superadmin', 'operador', 'leitor')),
  ativo boolean not null default true,
  provider text not null default 'google',
  last_sign_in_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_user_profiles_email on public.user_profiles (lower(email));

-- 3. Funções auxiliares de segurança (SECURITY DEFINER)
create or replace function public.is_superadmin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    (select auth.uid()) is not null
    and (
      exists (
        select 1
        from public.user_profiles up
        where up.id = (select auth.uid())
          and up.role = 'superadmin'
          and up.ativo = true
      )
      or exists (
        select 1
        from public.campanhas c
        where c.slug = 'energia-solar-ar'
          and nullif(trim(c.superadmin_email), '') is not null
          and lower(trim(c.superadmin_email)) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
      )
    );
$$;

create or replace function public.is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_superadmin()
    or exists (
      select 1
      from public.user_profiles up
      where up.id = (select auth.uid())
        and up.ativo = true
    );
$$;

create or replace function public.is_active_operator()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_superadmin()
    or exists (
      select 1
      from public.user_profiles up
      where up.id = (select auth.uid())
        and up.ativo = true
        and up.role in ('superadmin', 'operador')
    );
$$;

grant execute on function public.is_superadmin() to authenticated;
grant execute on function public.is_active_staff() to authenticated;
grant execute on function public.is_active_operator() to authenticated;

-- 4. Trigger automático para registrar usuários ao entrar com Google ou E-mail
create or replace function public.handle_auth_user_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_superadmin_email text;
  v_allow_google boolean;
  v_email text;
  v_name text;
  v_provider text;
  v_is_super boolean;
begin
  select lower(trim(superadmin_email)), permitir_login_google
  into v_superadmin_email, v_allow_google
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
    case when v_is_super then true else coalesce(v_allow_google, true) end,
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

-- Backfill de usuários existentes no auth.users
insert into public.user_profiles (id, email, full_name, role, ativo, provider, last_sign_in_at)
select
  u.id,
  lower(trim(coalesce(u.email, ''))),
  coalesce(
    nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(u.raw_user_meta_data ->> 'name'), ''),
    split_part(coalesce(u.email, ''), '@', 1)
  ),
  case
    when exists (
      select 1 from public.campanhas c
      where c.slug = 'energia-solar-ar'
        and lower(trim(c.superadmin_email)) = lower(trim(coalesce(u.email, '')))
        and trim(c.superadmin_email) <> ''
    ) then 'superadmin'
    else 'operador'
  end,
  true,
  case when (u.raw_app_meta_data ->> 'provider') = 'google' then 'google' else 'email' end,
  u.last_sign_in_at
from auth.users u
on conflict (id) do nothing;

-- 5. RLS por papel (Superadmin, Operador ativo, Leitor ativo)
alter table public.user_profiles enable row level security;

drop policy if exists "user_profiles_select" on public.user_profiles;
create policy "user_profiles_select" on public.user_profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.is_superadmin());

drop policy if exists "user_profiles_insert_superadmin" on public.user_profiles;
create policy "user_profiles_insert_superadmin" on public.user_profiles
  for insert to authenticated
  with check (public.is_superadmin());

drop policy if exists "user_profiles_update_superadmin" on public.user_profiles;
create policy "user_profiles_update_superadmin" on public.user_profiles
  for update to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

drop policy if exists "user_profiles_delete_superadmin" on public.user_profiles;
create policy "user_profiles_delete_superadmin" on public.user_profiles
  for delete to authenticated
  using (public.is_superadmin() and id <> (select auth.uid()));

-- Campanhas: todos ativos leem; apenas Superadmin altera configurações
drop policy if exists "auth_all_campanhas" on public.campanhas;
create policy "staff_select_campanhas" on public.campanhas
  for select to authenticated using (public.is_active_staff());
create policy "superadmin_write_campanhas" on public.campanhas
  for all to authenticated using (public.is_superadmin()) with check (public.is_superadmin());

-- Carnês, Lançamentos, Extras e Despesas: ativos leem; operadores/superadmin gravam
drop policy if exists "auth_all_carnes" on public.carnes;
create policy "staff_select_carnes" on public.carnes
  for select to authenticated using (public.is_active_staff());
create policy "operator_write_carnes" on public.carnes
  for insert to authenticated with check (public.is_active_operator());
create policy "operator_update_carnes" on public.carnes
  for update to authenticated using (public.is_active_operator()) with check (public.is_active_operator());
create policy "operator_delete_carnes" on public.carnes
  for delete to authenticated using (public.is_superadmin());

drop policy if exists "auth_all_lancamentos" on public.lancamentos_carnes;
create policy "staff_select_lancamentos" on public.lancamentos_carnes
  for select to authenticated using (public.is_active_staff());
create policy "operator_write_lancamentos" on public.lancamentos_carnes
  for insert to authenticated with check (public.is_active_operator());
create policy "operator_update_lancamentos" on public.lancamentos_carnes
  for update to authenticated using (public.is_active_operator()) with check (public.is_active_operator());
create policy "operator_delete_lancamentos" on public.lancamentos_carnes
  for delete to authenticated using (public.is_active_operator());

drop policy if exists "auth_all_extra" on public.ingressos_extra;
create policy "staff_select_extra" on public.ingressos_extra
  for select to authenticated using (public.is_active_staff());
create policy "operator_write_extra" on public.ingressos_extra
  for insert to authenticated with check (public.is_active_operator());
create policy "operator_update_extra" on public.ingressos_extra
  for update to authenticated using (public.is_active_operator()) with check (public.is_active_operator());
create policy "operator_delete_extra" on public.ingressos_extra
  for delete to authenticated using (public.is_active_operator());

drop policy if exists "auth_all_despesas" on public.despesas_obra;
create policy "staff_select_despesas" on public.despesas_obra
  for select to authenticated using (public.is_active_staff());
create policy "operator_write_despesas" on public.despesas_obra
  for insert to authenticated with check (public.is_active_operator());
create policy "operator_update_despesas" on public.despesas_obra
  for update to authenticated using (public.is_active_operator()) with check (public.is_active_operator());
create policy "operator_delete_despesas" on public.despesas_obra
  for delete to authenticated using (public.is_active_operator());

-- 6. Atualiza get_resumo_publico para incluir subtítulo e slogan do Santuário
create or replace function public.get_resumo_publico(p_slug text default 'energia-solar-ar')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_campanha public.campanhas%rowtype;
  v_carnes_pix numeric(12,2);
  v_carnes_dinheiro numeric(12,2);
  v_extra_pix numeric(12,2);
  v_extra_dinheiro numeric(12,2);
  v_despesas numeric(12,2);
  v_entregues integer;
  v_status jsonb;
  v_parcelas jsonb;
  v_canais jsonb;
begin
  select * into v_campanha
  from public.campanhas
  where slug = p_slug
  limit 1;

  if v_campanha.id is null or not v_campanha.painel_publico_ativo then
    return jsonb_build_object('habilitado', false);
  end if;

  select
    coalesce(sum(valor_pago) filter (where forma_repasse = 'Pix'), 0),
    coalesce(sum(valor_pago) filter (where forma_repasse = 'Dinheiro'), 0)
  into v_carnes_pix, v_carnes_dinheiro
  from public.lancamentos_carnes
  where campanha_id = v_campanha.id;

  select
    coalesce(sum(valor) filter (where forma_repasse = 'Pix'), 0),
    coalesce(sum(valor) filter (where forma_repasse = 'Dinheiro'), 0)
  into v_extra_pix, v_extra_dinheiro
  from public.ingressos_extra
  where campanha_id = v_campanha.id;

  select coalesce(sum(valor), 0)
  into v_despesas
  from public.despesas_obra
  where campanha_id = v_campanha.id;

  select count(*)
  into v_entregues
  from public.carnes
  where campanha_id = v_campanha.id
    and nullif(trim(contribuinte_nome), '') is not null;

  select jsonb_build_object(
    'quitados', count(*) filter (where parcelas_pagas = v_campanha.total_parcelas and nullif(trim(status_manual), '') is null),
    'faltando_1', count(*) filter (where parcelas_pagas = v_campanha.total_parcelas - 1 and nullif(trim(status_manual), '') is null),
    'em_andamento', count(*) filter (where parcelas_pagas between 1 and v_campanha.total_parcelas - 2 and nullif(trim(status_manual), '') is null),
    'sem_pagto', count(*) filter (where parcelas_pagas = 0 and nullif(trim(contribuinte_nome), '') is not null and nullif(trim(status_manual), '') is null),
    'disponiveis', count(*) filter (where nullif(trim(contribuinte_nome), '') is null and nullif(trim(status_manual), '') is null)
  )
  into v_status
  from public.vw_controle_carnes
  where campanha_id = v_campanha.id;

  select jsonb_agg(
    jsonb_build_object(
      'parcela', gs.p,
      'qtd_pagas', (
        select count(distinct l.carne_id)
        from public.lancamentos_carnes l
        where l.campanha_id = v_campanha.id and l.numero_parcela = gs.p
      ),
      'total_valor', (
        select coalesce(sum(l.valor_pago), 0)
        from public.lancamentos_carnes l
        where l.campanha_id = v_campanha.id and l.numero_parcela = gs.p
      )
    ) order by gs.p
  )
  into v_parcelas
  from generate_series(1, v_campanha.total_parcelas) as gs(p);

  select jsonb_agg(
    jsonb_build_object(
      'canal', c.canal,
      'qtd', coalesce(e.qtd, 0),
      'pix', coalesce(e.pix, 0),
      'dinheiro', coalesce(e.dinheiro, 0),
      'total', coalesce(e.total, 0)
    )
  )
  into v_canais
  from (
    values
      ('Caixinha da Igreja'),
      ('Doação Direta (Padre)'),
      ('Doação Avulsa (Tesouraria)'),
      ('QR Code Igreja'),
      ('Evento / Campanha'),
      ('Outros')
  ) as c(canal)
  left join (
    select
      origem_canal,
      count(*) as qtd,
      coalesce(sum(valor) filter (where forma_repasse = 'Pix'), 0) as pix,
      coalesce(sum(valor) filter (where forma_repasse = 'Dinheiro'), 0) as dinheiro,
      coalesce(sum(valor), 0) as total
    from public.ingressos_extra
    where campanha_id = v_campanha.id
    group by origem_canal
  ) e on e.origem_canal = c.canal;

  return jsonb_build_object(
    'habilitado', true,
    'campanha', jsonb_build_object(
      'nome', v_campanha.nome,
      'paroquia_nome', v_campanha.paroquia_nome,
      'subtitulo_local', v_campanha.subtitulo_local,
      'slogan_campanha', v_campanha.slogan_campanha,
      'meta_valor', v_campanha.meta_valor,
      'qtd_carnes', v_campanha.qtd_carnes,
      'total_parcelas', v_campanha.total_parcelas,
      'chave_pix_oficial', v_campanha.chave_pix_oficial
    ),
    'totais', jsonb_build_object(
      'carnes_pix', v_carnes_pix,
      'carnes_dinheiro', v_carnes_dinheiro,
      'carnes_total', v_carnes_pix + v_carnes_dinheiro,
      'extra_pix', v_extra_pix,
      'extra_dinheiro', v_extra_dinheiro,
      'extra_total', v_extra_pix + v_extra_dinheiro,
      'geral_pix', v_carnes_pix + v_extra_pix,
      'geral_dinheiro', v_carnes_dinheiro + v_extra_dinheiro,
      'geral_total', v_carnes_pix + v_carnes_dinheiro + v_extra_pix + v_extra_dinheiro,
      'despesas_total', v_despesas,
      'carnes_entregues', v_entregues
    ),
    'status', v_status,
    'parcelas', coalesce(v_parcelas, '[]'::jsonb),
    'canais_extra', coalesce(v_canais, '[]'::jsonb)
  );
end;
$$;

-- Defina aqui o e-mail oficial do Superadministrador (substitua pelo seu e-mail Google)
-- Exemplo:
-- update public.campanhas set superadmin_email = 'seu-email@gmail.com' where slug = 'energia-solar-ar';

