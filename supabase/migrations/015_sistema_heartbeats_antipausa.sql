-- 015_sistema_heartbeats_antipausa.sql
-- Tabela enxuta de heartbeats + RPC segura com rate-limit para blindagem anti-pausa custo zero no plano Free do Supabase.

create table if not exists public.sistema_heartbeats (
  id uuid primary key default gen_random_uuid(),
  origem text not null default 'cron' check (
    origem in ('vercel_schedule', 'github_actions', 'health_api', 'painel_admin', 'cron')
  ),
  registrado_em timestamptz not null default now(),
  detalhes jsonb not null default '{}'::jsonb
);

create index if not exists idx_sistema_heartbeats_registrado_em
  on public.sistema_heartbeats (registrado_em desc);

alter table public.sistema_heartbeats enable row level security;

drop policy if exists "staff_select_heartbeats" on public.sistema_heartbeats;
create policy "staff_select_heartbeats"
  on public.sistema_heartbeats for select
  to authenticated
  using (public.is_active_staff());

create or replace function public.registrar_heartbeat_sistema(
  p_origem text default 'cron'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_origem text := lower(btrim(coalesce(p_origem, 'cron')));
  v_now timestamptz := now();
  v_min_interval interval := interval '15 minutes';
  v_ultimo timestamptz;
  v_campanha_id uuid;
begin
  if v_origem not in ('vercel_schedule', 'github_actions', 'health_api', 'painel_admin', 'cron') then
    v_origem := 'cron';
  end if;

  if v_origem = 'painel_admin' then
    if coalesce(public.is_active_staff(), false) then
      v_min_interval := interval '10 seconds';
    else
      v_origem := 'health_api';
    end if;
  end if;

  -- Leitura real em tabela de domínio para contabilizar atividade efetiva no Postgres
  select id into v_campanha_id
  from public.campanhas
  where slug = 'energia-solar-ar'
  limit 1;

  select max(registrado_em) into v_ultimo
  from public.sistema_heartbeats;

  if v_ultimo is not null and (v_now - v_ultimo) < v_min_interval then
    return jsonb_build_object(
      'ok', true,
      'throttled', true,
      'status', 'ACTIVE_HEALTHY',
      'origem', v_origem,
      'ultimo_heartbeat', v_ultimo
    );
  end if;

  insert into public.sistema_heartbeats (origem, registrado_em, detalhes)
  values (
    v_origem,
    v_now,
    jsonb_build_object('campanha_ok', v_campanha_id is not null)
  );

  -- Mantém apenas os 30 heartbeats mais recentes (< 4 KB permanentes)
  delete from public.sistema_heartbeats
  where id in (
    select id
    from public.sistema_heartbeats
    order by registrado_em desc
    offset 30
  );

  return jsonb_build_object(
    'ok', true,
    'throttled', false,
    'status', 'ACTIVE_HEALTHY',
    'origem', v_origem,
    'registrado_em', v_now,
    'ultimo_heartbeat', v_now
  );
end;
$$;

grant execute on function public.registrar_heartbeat_sistema(text) to anon, authenticated;
