-- ============================================================================
-- Santuário Senhor do Bonfim — Migração 006
-- Permite excluir contas de usuários mantendo histórico financeiro e auditoria
-- ============================================================================

alter table public.lancamentos_carnes
  drop constraint if exists lancamentos_carnes_criado_por_fkey,
  add constraint lancamentos_carnes_criado_por_fkey
    foreign key (criado_por) references auth.users(id) on delete set null;

alter table public.ingressos_extra
  drop constraint if exists ingressos_extra_criado_por_fkey,
  add constraint ingressos_extra_criado_por_fkey
    foreign key (criado_por) references auth.users(id) on delete set null;

alter table public.despesas_obra
  drop constraint if exists despesas_obra_criado_por_fkey,
  add constraint despesas_obra_criado_por_fkey
    foreign key (criado_por) references auth.users(id) on delete set null;

alter table public.audit_logs
  drop constraint if exists audit_logs_actor_id_fkey,
  add constraint audit_logs_actor_id_fkey
    foreign key (actor_id) references auth.users(id) on delete set null;
