-- ============================================================================
-- Santuário Senhor do Bonfim — Migração 010
-- Hardening RLS em audit_logs e índices compostos para fluxo mensal / DRE
-- ============================================================================

drop policy if exists "auth_select_insert_audit" on public.audit_logs;
drop policy if exists "auth_insert_audit" on public.audit_logs;
drop policy if exists "staff_select_audit" on public.audit_logs;
drop policy if exists "operator_insert_audit" on public.audit_logs;

create policy "staff_select_audit" on public.audit_logs
  for select to authenticated
  using (public.is_active_staff());

create policy "operator_insert_audit" on public.audit_logs
  for insert to authenticated
  with check (public.is_active_operator());

create index if not exists idx_despesas_campanha_categoria
  on public.despesas_obra (campanha_id, categoria);

create index if not exists idx_lancamentos_campanha_data_parcela
  on public.lancamentos_carnes (campanha_id, data_pagamento, numero_parcela);
