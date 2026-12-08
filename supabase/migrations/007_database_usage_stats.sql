-- ============================================================================
-- Santuário Senhor do Bonfim — Migração 007
-- Métricas reais de consumo do PostgreSQL (500 MB) e Storage (1 GB) para Superadmin
-- ============================================================================

create or replace function public.get_database_usage_stats()
returns jsonb
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_db_used bigint;
  v_db_quota bigint := 524288000; -- 500 MB (Plano Free PostgreSQL)
  v_storage_quota bigint := 1073741824; -- 1 GB (Plano Free Storage)
  v_public_total bigint;
  v_text_bytes bigint := 0;
  v_struct_bytes bigint := 0;
  v_audit_data_bytes bigint := 0;
  v_indexes_tuples_bytes bigint := 0;
  v_system_base_bytes bigint := 0;

  v_text_rows bigint := 0;
  v_struct_rows bigint := 0;
  v_audit_rows bigint := 0;

  v_storage_total bigint := 0;
  v_storage_count bigint := 0;
  v_img_bytes bigint := 0;
  v_img_count bigint := 0;
  v_pdf_bytes bigint := 0;
  v_pdf_count bigint := 0;
  v_other_bytes bigint := 0;
  v_other_count bigint := 0;

  v_t_carnes_cnt bigint := 0;
  v_t_lanc_cnt bigint := 0;
  v_t_extra_cnt bigint := 0;
  v_t_desp_cnt bigint := 0;
  v_t_audit_cnt bigint := 0;
  v_t_users_cnt bigint := 0;
  v_t_camp_cnt bigint := 0;

  v_tables jsonb;
begin
  if not public.is_superadmin() then
    raise exception 'Acesso restrito ao Superadministrador.';
  end if;

  v_db_used := pg_database_size(current_database());

  select coalesce(sum(pg_total_relation_size(c.oid)), 0)
  into v_public_total
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r';

  -- Mede bytes de texto e bytes estruturais/numéricos nas tabelas principais
  select
    count(*),
    coalesce(sum(
      coalesce(pg_column_size(contribuinte_nome), 0) +
      coalesce(pg_column_size(telefone), 0) +
      coalesce(pg_column_size(status_manual), 0) +
      coalesce(pg_column_size(observacoes), 0)
    ), 0),
    coalesce(sum(
      coalesce(pg_column_size(id), 0) +
      coalesce(pg_column_size(campanha_id), 0) +
      coalesce(pg_column_size(numero), 0) +
      coalesce(pg_column_size(valor_sugerido), 0) +
      coalesce(pg_column_size(data_entrega), 0) +
      coalesce(pg_column_size(created_at), 0) +
      coalesce(pg_column_size(updated_at), 0)
    ), 0)
  into v_t_carnes_cnt, v_text_bytes, v_struct_bytes
  from public.carnes;

  select
    count(*),
    v_text_bytes + coalesce(sum(
      coalesce(pg_column_size(forma_repasse), 0) +
      coalesce(pg_column_size(comprovante_pix_id), 0) +
      coalesce(pg_column_size(comprovante_path), 0) +
      coalesce(pg_column_size(recebido_por), 0) +
      coalesce(pg_column_size(observacoes), 0)
    ), 0),
    v_struct_bytes + coalesce(sum(
      coalesce(pg_column_size(id), 0) +
      coalesce(pg_column_size(campanha_id), 0) +
      coalesce(pg_column_size(codigo_sequencial), 0) +
      coalesce(pg_column_size(carne_id), 0) +
      coalesce(pg_column_size(numero_parcela), 0) +
      coalesce(pg_column_size(data_pagamento), 0) +
      coalesce(pg_column_size(valor_pago), 0) +
      coalesce(pg_column_size(conferido_tesouraria), 0) +
      coalesce(pg_column_size(criado_por), 0) +
      coalesce(pg_column_size(created_at), 0)
    ), 0)
  into v_t_lanc_cnt, v_text_bytes, v_struct_bytes
  from public.lancamentos_carnes;

  select
    count(*),
    v_text_bytes + coalesce(sum(
      coalesce(pg_column_size(origem_canal), 0) +
      coalesce(pg_column_size(doador_descricao), 0) +
      coalesce(pg_column_size(forma_repasse), 0) +
      coalesce(pg_column_size(recebido_por), 0) +
      coalesce(pg_column_size(comprovante_pix_id), 0) +
      coalesce(pg_column_size(comprovante_path), 0) +
      coalesce(pg_column_size(observacoes), 0)
    ), 0),
    v_struct_bytes + coalesce(sum(
      coalesce(pg_column_size(id), 0) +
      coalesce(pg_column_size(campanha_id), 0) +
      coalesce(pg_column_size(codigo_sequencial), 0) +
      coalesce(pg_column_size(data_entrada), 0) +
      coalesce(pg_column_size(valor), 0) +
      coalesce(pg_column_size(conferido_tesouraria), 0) +
      coalesce(pg_column_size(criado_por), 0) +
      coalesce(pg_column_size(created_at), 0)
    ), 0)
  into v_t_extra_cnt, v_text_bytes, v_struct_bytes
  from public.ingressos_extra;

  select
    count(*),
    v_text_bytes + coalesce(sum(
      coalesce(pg_column_size(categoria), 0) +
      coalesce(pg_column_size(descricao), 0) +
      coalesce(pg_column_size(fornecedor), 0) +
      coalesce(pg_column_size(forma_pagamento), 0) +
      coalesce(pg_column_size(comprovante_path), 0) +
      coalesce(pg_column_size(observacoes), 0)
    ), 0),
    v_struct_bytes + coalesce(sum(
      coalesce(pg_column_size(id), 0) +
      coalesce(pg_column_size(campanha_id), 0) +
      coalesce(pg_column_size(data_despesa), 0) +
      coalesce(pg_column_size(valor), 0) +
      coalesce(pg_column_size(criado_por), 0) +
      coalesce(pg_column_size(created_at), 0)
    ), 0)
  into v_t_desp_cnt, v_text_bytes, v_struct_bytes
  from public.despesas_obra;

  select
    count(*),
    v_text_bytes + coalesce(sum(
      coalesce(pg_column_size(slug), 0) +
      coalesce(pg_column_size(nome), 0) +
      coalesce(pg_column_size(paroquia_nome), 0) +
      coalesce(pg_column_size(subtitulo_local), 0) +
      coalesce(pg_column_size(slogan_campanha), 0) +
      coalesce(pg_column_size(superadmin_email), 0) +
      coalesce(pg_column_size(chave_pix_oficial), 0)
    ), 0),
    v_struct_bytes + coalesce(sum(
      coalesce(pg_column_size(id), 0) +
      coalesce(pg_column_size(meta_valor), 0) +
      coalesce(pg_column_size(qtd_carnes), 0) +
      coalesce(pg_column_size(total_parcelas), 0) +
      coalesce(pg_column_size(dias_alerta_atraso), 0) +
      coalesce(pg_column_size(painel_publico_ativo), 0) +
      coalesce(pg_column_size(permitir_login_google), 0) +
      coalesce(pg_column_size(created_at), 0) +
      coalesce(pg_column_size(updated_at), 0)
    ), 0)
  into v_t_camp_cnt, v_text_bytes, v_struct_bytes
  from public.campanhas;

  select
    count(*),
    v_text_bytes + coalesce(sum(
      coalesce(pg_column_size(email), 0) +
      coalesce(pg_column_size(full_name), 0) +
      coalesce(pg_column_size(role), 0) +
      coalesce(pg_column_size(provider), 0)
    ), 0),
    v_struct_bytes + coalesce(sum(
      coalesce(pg_column_size(id), 0) +
      coalesce(pg_column_size(ativo), 0) +
      coalesce(pg_column_size(last_sign_in_at), 0) +
      coalesce(pg_column_size(created_at), 0) +
      coalesce(pg_column_size(updated_at), 0)
    ), 0)
  into v_t_users_cnt, v_text_bytes, v_struct_bytes
  from public.user_profiles;

  select
    count(*),
    coalesce(sum(
      coalesce(pg_column_size(id), 0) +
      coalesce(pg_column_size(campanha_id), 0) +
      coalesce(pg_column_size(entidade), 0) +
      coalesce(pg_column_size(entidade_id), 0) +
      coalesce(pg_column_size(acao), 0) +
      coalesce(pg_column_size(resumo), 0) +
      coalesce(pg_column_size(detalhes), 0) +
      coalesce(pg_column_size(actor_id), 0) +
      coalesce(pg_column_size(actor_email), 0) +
      coalesce(pg_column_size(created_at), 0)
    ), 0)
  into v_t_audit_cnt, v_audit_data_bytes
  from public.audit_logs;

  v_text_rows := v_t_carnes_cnt + v_t_lanc_cnt + v_t_extra_cnt + v_t_desp_cnt + v_t_camp_cnt + v_t_users_cnt;
  v_struct_rows := v_text_rows;
  v_audit_rows := v_t_audit_cnt;

  v_indexes_tuples_bytes := greatest(0, v_public_total - v_text_bytes - v_struct_bytes - v_audit_data_bytes);
  v_system_base_bytes := greatest(0, v_db_used - v_public_total);

  -- Mede Storage de arquivos/imagens (comprovantes)
  select
    count(*),
    coalesce(sum(coalesce((metadata->>'size')::bigint, 0)), 0),
    count(*) filter (
      where lower(coalesce(metadata->>'mimetype', '')) like 'image/%'
         or lower(name) ~ '\.(png|jpe?g|webp|gif|bmp|svg)$'
    ),
    coalesce(sum(coalesce((metadata->>'size')::bigint, 0)) filter (
      where lower(coalesce(metadata->>'mimetype', '')) like 'image/%'
         or lower(name) ~ '\.(png|jpe?g|webp|gif|bmp|svg)$'
    ), 0),
    count(*) filter (
      where not (
        lower(coalesce(metadata->>'mimetype', '')) like 'image/%'
        or lower(name) ~ '\.(png|jpe?g|webp|gif|bmp|svg)$'
      )
      and (
        lower(coalesce(metadata->>'mimetype', '')) = 'application/pdf'
        or lower(name) ~ '\.pdf$'
      )
    ),
    coalesce(sum(coalesce((metadata->>'size')::bigint, 0)) filter (
      where not (
        lower(coalesce(metadata->>'mimetype', '')) like 'image/%'
        or lower(name) ~ '\.(png|jpe?g|webp|gif|bmp|svg)$'
      )
      and (
        lower(coalesce(metadata->>'mimetype', '')) = 'application/pdf'
        or lower(name) ~ '\.pdf$'
      )
    ), 0)
  into v_storage_count, v_storage_total, v_img_count, v_img_bytes, v_pdf_count, v_pdf_bytes
  from storage.objects;

  v_other_count := greatest(0, v_storage_count - v_img_count - v_pdf_count);
  v_other_bytes := greatest(0, v_storage_total - v_img_bytes - v_pdf_bytes);

  select coalesce(jsonb_agg(t order by (t->>'totalBytes')::bigint desc), '[]'::jsonb)
  into v_tables
  from (
    select jsonb_build_object(
      'tableName', 'carnes',
      'label', 'Carnês e Contribuintes',
      'rowCount', v_t_carnes_cnt,
      'dataBytes', pg_relation_size('public.carnes'::regclass),
      'indexBytes', pg_indexes_size('public.carnes'::regclass),
      'totalBytes', pg_total_relation_size('public.carnes'::regclass)
    ) as t
    union all
    select jsonb_build_object(
      'tableName', 'lancamentos_carnes',
      'label', 'Pagamentos de Parcelas',
      'rowCount', v_t_lanc_cnt,
      'dataBytes', pg_relation_size('public.lancamentos_carnes'::regclass),
      'indexBytes', pg_indexes_size('public.lancamentos_carnes'::regclass),
      'totalBytes', pg_total_relation_size('public.lancamentos_carnes'::regclass)
    )
    union all
    select jsonb_build_object(
      'tableName', 'ingressos_extra',
      'label', 'Entradas Extra-Carnê',
      'rowCount', v_t_extra_cnt,
      'dataBytes', pg_relation_size('public.ingressos_extra'::regclass),
      'indexBytes', pg_indexes_size('public.ingressos_extra'::regclass),
      'totalBytes', pg_total_relation_size('public.ingressos_extra'::regclass)
    )
    union all
    select jsonb_build_object(
      'tableName', 'despesas_obra',
      'label', 'Despesas da Obra',
      'rowCount', v_t_desp_cnt,
      'dataBytes', pg_relation_size('public.despesas_obra'::regclass),
      'indexBytes', pg_indexes_size('public.despesas_obra'::regclass),
      'totalBytes', pg_total_relation_size('public.despesas_obra'::regclass)
    )
    union all
    select jsonb_build_object(
      'tableName', 'audit_logs',
      'label', 'Logs de Auditoria',
      'rowCount', v_t_audit_cnt,
      'dataBytes', pg_relation_size('public.audit_logs'::regclass),
      'indexBytes', pg_indexes_size('public.audit_logs'::regclass),
      'totalBytes', pg_total_relation_size('public.audit_logs'::regclass)
    )
    union all
    select jsonb_build_object(
      'tableName', 'user_profiles',
      'label', 'Perfis e Permissões',
      'rowCount', v_t_users_cnt,
      'dataBytes', pg_relation_size('public.user_profiles'::regclass),
      'indexBytes', pg_indexes_size('public.user_profiles'::regclass),
      'totalBytes', pg_total_relation_size('public.user_profiles'::regclass)
    )
    union all
    select jsonb_build_object(
      'tableName', 'campanhas',
      'label', 'Configurações da Campanha',
      'rowCount', v_t_camp_cnt,
      'dataBytes', pg_relation_size('public.campanhas'::regclass),
      'indexBytes', pg_indexes_size('public.campanhas'::regclass),
      'totalBytes', pg_total_relation_size('public.campanhas'::regclass)
    )
  ) sub;

  return jsonb_build_object(
    'measuredAt', now(),
    'isLocalEstimate', false,
    'database', jsonb_build_object(
      'usedBytes', v_db_used,
      'quotaBytes', v_db_quota,
      'freeBytes', greatest(0, v_db_quota - v_db_used),
      'percentUsed', round((v_db_used::numeric / v_db_quota::numeric) * 100, 2),
      'percentFree', round((greatest(0, v_db_quota - v_db_used)::numeric / v_db_quota::numeric) * 100, 2),
      'appTablesBytes', v_public_total,
      'systemOverheadBytes', v_system_base_bytes
    ),
    'storage', jsonb_build_object(
      'usedBytes', v_storage_total,
      'quotaBytes', v_storage_quota,
      'freeBytes', greatest(0, v_storage_quota - v_storage_total),
      'percentUsed', round((v_storage_total::numeric / v_storage_quota::numeric) * 100, 2),
      'percentFree', round((greatest(0, v_storage_quota - v_storage_total)::numeric / v_storage_quota::numeric) * 100, 2),
      'totalObjects', v_storage_count,
      'imageBytes', v_img_bytes,
      'imageCount', v_img_count,
      'pdfBytes', v_pdf_bytes,
      'pdfCount', v_pdf_count,
      'otherBytes', v_other_bytes,
      'otherCount', v_other_count
    ),
    'breakdown', jsonb_build_array(
      jsonb_build_object(
        'id', 'images',
        'label', 'Imagens e Fotos de Comprovantes',
        'location', 'Storage de Arquivos',
        'bytes', v_img_bytes,
        'count', v_img_count,
        'description', 'Prints e fotos (PNG/JPG/WebP) anexados aos pagamentos via Pix.'
      ),
      jsonb_build_object(
        'id', 'pdfs',
        'label', 'Comprovantes PDF e Outros Anexos',
        'location', 'Storage de Arquivos',
        'bytes', v_pdf_bytes + v_other_bytes,
        'count', v_pdf_count + v_other_count,
        'description', 'Documentos PDF ou outros arquivos enviados no bucket comprovantes.'
      ),
      jsonb_build_object(
        'id', 'text_data',
        'label', 'Textos Cadastrais e Descrições',
        'location', 'Banco de Dados',
        'bytes', v_text_bytes,
        'count', v_text_rows,
        'description', 'Nomes de contribuintes, telefones, observações, IDs Pix, despesas e usuários.'
      ),
      jsonb_build_object(
        'id', 'numeric_struct',
        'label', 'Valores Financeiros, Datas e IDs',
        'location', 'Banco de Dados',
        'bytes', v_struct_bytes,
        'count', v_struct_rows,
        'description', 'Valores em R$, números dos carnês/parcelas, datas, status booleanos e UUIDs.'
      ),
      jsonb_build_object(
        'id', 'audit_logs',
        'label', 'Histórico de Auditoria (Logs)',
        'location', 'Banco de Dados',
        'bytes', v_audit_data_bytes,
        'count', v_audit_rows,
        'description', 'Registros textuais e JSON de alterações feitas pelos usuários.'
      ),
      jsonb_build_object(
        'id', 'indexes_tuples',
        'label', 'Índices de Busca e Cabeçalhos das Tabelas',
        'location', 'Banco de Dados',
        'bytes', v_indexes_tuples_bytes,
        'count', 7,
        'description', 'Índices B-Tree e metadados internos das tabelas da campanha para buscas rápidas.'
      ),
      jsonb_build_object(
        'id', 'system_base',
        'label', 'Estrutura Base Supabase (Auth, Realtime e Extensões)',
        'location', 'Banco de Dados',
        'bytes', v_system_base_bytes,
        'count', 0,
        'description', 'Espaço inicial padrão de autenticação, Realtime e catálogos do PostgreSQL.'
      )
    ),
    'tables', v_tables
  );
end;
$$;

revoke all on function public.get_database_usage_stats() from public, anon;
grant execute on function public.get_database_usage_stats() to authenticated;
