-- ============================================================================
-- Santuário Senhor do Bonfim — Migração 013
-- Permite que operadores ativos lancem, editem e excluam ajustes em excedentes_pix
-- (todas as ações ficam registradas no log imutável de auditoria)
-- ============================================================================

drop policy if exists "operator_update_excedentes" on public.excedentes_pix;
create policy "operator_update_excedentes" on public.excedentes_pix
  for update to authenticated
  using (public.is_active_operator())
  with check (public.is_active_operator());

drop policy if exists "superadmin_delete_excedentes" on public.excedentes_pix;
drop policy if exists "operator_delete_excedentes" on public.excedentes_pix;
create policy "operator_delete_excedentes" on public.excedentes_pix
  for delete to authenticated
  using (public.is_active_operator());
