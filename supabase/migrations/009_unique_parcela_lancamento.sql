-- ============================================================================
-- Santuário Senhor do Bonfim — Migração 009
-- Impede múltiplos lançamentos de pagamento para a mesma parcela de um carnê
-- ============================================================================

create unique index if not exists uq_lancamentos_carne_parcela
  on public.lancamentos_carnes (carne_id, numero_parcela);
