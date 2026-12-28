import {
  AppStateSnapshot,
  OrigemHeartbeat,
  SistemaHeartbeat,
} from '../../types/domain';
import { saveLocalSnapshot } from '../localStore';
import { supabase } from '../supabaseClient';
import { fetchAppState } from './campanhaRepo';
import { appendAudit } from './types';

export interface KeepalivePingResult {
  ok: boolean;
  throttled: boolean;
  status: string;
  origem: OrigemHeartbeat;
  ultimoHeartbeat: string;
  message?: string;
}

const VALID_ORIGENS: OrigemHeartbeat[] = [
  'vercel_schedule',
  'github_actions',
  'health_api',
  'painel_admin',
  'cron',
];

function normalizeOrigem(val: unknown): OrigemHeartbeat {
  const s = String(val ?? 'cron').toLowerCase() as OrigemHeartbeat;
  return VALID_ORIGENS.includes(s) ? s : 'cron';
}

export async function fetchRecentHeartbeats(
  useSupabase: boolean,
  limit = 8,
): Promise<SistemaHeartbeat[]> {
  if (!useSupabase || !supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from('sistema_heartbeats')
    .select('id, origem, registrado_em')
    .order('registrado_em', { ascending: false })
    .limit(limit);

  if (error || !Array.isArray(data)) {
    return [];
  }

  return data.map((row) => ({
    id: String(row.id),
    origem: normalizeOrigem(row.origem),
    registradoEm: String(row.registrado_em),
  }));
}

export async function triggerManualKeepalivePing(
  useSupabase: boolean,
): Promise<KeepalivePingResult> {
  if (!useSupabase || !supabase) {
    return {
      ok: true,
      throttled: false,
      status: 'LOCAL_MODE',
      origem: 'painel_admin',
      ultimoHeartbeat: new Date().toISOString(),
      message: 'Modo local ativo — nenhum banco na nuvem precisa de ping.',
    };
  }

  const { data, error } = await supabase.rpc('registrar_heartbeat_sistema', {
    p_origem: 'painel_admin',
  });

  if (error) {
    throw new Error(`Falha ao enviar ping anti-pausa: ${error.message}`);
  }

  const payload = (data ?? {}) as Record<string, unknown>;
  return {
    ok: Boolean(payload.ok),
    throttled: Boolean(payload.throttled),
    status: String(payload.status ?? 'ACTIVE_HEALTHY'),
    origem: normalizeOrigem(payload.origem ?? 'painel_admin'),
    ultimoHeartbeat: String(
      payload.ultimo_heartbeat ?? payload.registrado_em ?? new Date().toISOString(),
    ),
  };
}

/**
 * Restaura um backup integral (.json validado por SHA-256) com segurança.
 * IMPORTANTE: nunca apaga nem modifica `audit_logs` (tabela imutável); apenas acrescenta
 * um novo registro de auditoria documentando a restauração.
 */
export async function restoreFullSystemBackup(
  useSupabase: boolean,
  current: AppStateSnapshot,
  imported: AppStateSnapshot,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  const counts = {
    carnes: imported.carnes.length,
    lancamentos: imported.lancamentos.length,
    extras: imported.extras.length,
    excedentes: imported.excedentes.length,
    conciliacoes: imported.conciliacoes.length,
    despesas: imported.despesas.length,
    sugestoes: imported.sugestoes.length,
  };

  if (!useSupabase || !supabase) {
    const next: AppStateSnapshot = {
      campanha: { ...current.campanha, ...imported.campanha, id: current.campanha.id },
      carnes: imported.carnes.map((c) => ({ ...c, campanhaId: current.campanha.id })),
      lancamentos: imported.lancamentos.map((l) => ({
        ...l,
        campanhaId: current.campanha.id,
      })),
      extras: imported.extras.map((e) => ({ ...e, campanhaId: current.campanha.id })),
      excedentes: imported.excedentes.map((ex) => ({
        ...ex,
        campanhaId: current.campanha.id,
      })),
      conciliacoes: imported.conciliacoes.map((co) => ({
        ...co,
        campanhaId: current.campanha.id,
      })),
      despesas: imported.despesas.map((d) => ({ ...d, campanhaId: current.campanha.id })),
      sugestoes: imported.sugestoes.map((s) => ({
        ...s,
        campanhaId: current.campanha.id,
      })),
      // Preserva logs existentes (imutáveis)
      auditLogs: [...current.auditLogs],
      users: current.users,
    };

    await appendAudit(false, next, {
      campanhaId: current.campanha.id,
      modulo: 'Backup & Saúde',
      entidade: 'backup_integral',
      entidadeId: current.campanha.id,
      acao: 'RESTAURAR_BACKUP_INTEGRAL',
      resumo: `Backup integral restaurado localmente (${counts.carnes} carnês, ${counts.lancamentos} lançamentos, ${counts.extras} extras, ${counts.excedentes} excedentes, ${counts.despesas} despesas, ${counts.sugestoes} sugestões)`,
      detalhes: { novo: counts },
      actorEmail,
    });

    saveLocalSnapshot(next);
    return next;
  }

  const campanhaId = current.campanha.id;

  // 1. Atualiza configurações da campanha
  const { error: campErr } = await supabase
    .from('campanhas')
    .update({
      nome: imported.campanha.nome,
      paroquia_nome: imported.campanha.paroquiaNome,
      subtitulo_local: imported.campanha.subtituloLocal ?? 'Alto do Cruzeiro - Feira - BA',
      slogan_campanha: imported.campanha.sloganCampanha ?? '',
      meta_valor: imported.campanha.metaValor,
      qtd_carnes: Math.max(imported.campanha.qtdCarnes, imported.carnes.length),
      dias_alerta_atraso: imported.campanha.diasAlertaAtraso,
      chave_pix_oficial: imported.campanha.chavePixOficial || null,
      painel_publico_ativo: imported.campanha.painelPublicoAtivo,
    })
    .eq('id', campanhaId);

  if (campErr) {
    throw new Error(`Falha ao restaurar configurações da campanha: ${campErr.message}`);
  }

  // 2. Upsert carnês por (campanha_id, numero) e mapeia numero -> id real no banco
  if (imported.carnes.length > 0) {
    const carneRows = imported.carnes.map((c) => ({
      campanha_id: campanhaId,
      numero: c.numero,
      contribuinte_nome: c.contribuinteNome || null,
      telefone: c.telefone || null,
      valor_sugerido: c.valorSugerido,
      data_entrega: c.dataEntrega || null,
      status_manual: c.statusManual || null,
      observacoes: c.observacoes || null,
    }));

    const { error: carneErr } = await supabase
      .from('carnes')
      .upsert(carneRows, { onConflict: 'campanha_id,numero' });

    if (carneErr) {
      throw new Error(`Falha ao restaurar carnês: ${carneErr.message}`);
    }
  }

  const { data: realCarnes, error: fetchCarnesErr } = await supabase
    .from('carnes')
    .select('id, numero')
    .eq('campanha_id', campanhaId);

  if (fetchCarnesErr || !realCarnes) {
    throw new Error(fetchCarnesErr?.message ?? 'Falha ao mapear carnês restaurados.');
  }

  const carneIdByNumero = new Map<number, string>();
  for (const row of realCarnes) {
    carneIdByNumero.set(Number(row.numero), String(row.id));
  }

  // 3. Upsert múltiplos telefones/WhatsApps
  const telRows = imported.carnes.flatMap((c) => {
    const realCarneId = carneIdByNumero.get(c.numero);
    if (!realCarneId) return [];
    const tels = Array.isArray(c.telefones) ? c.telefones : [];
    return tels
      .filter((t) => t.id && !t.id.startsWith('tel-legacy-') && t.numero?.trim())
      .map((t, idx) => ({
        id: t.id,
        campanha_id: campanhaId,
        carne_id: realCarneId,
        numero: t.numero.trim(),
        rotulo: t.rotulo || 'Principal',
        is_whatsapp: t.isWhatsapp !== false,
        is_principal: Boolean(t.isPrincipal),
        ordem: Number(t.ordem ?? idx),
      }));
  });
  if (telRows.length > 0) {
    const { error } = await supabase
      .from('carne_telefones')
      .upsert(telRows, { onConflict: 'id' });
    if (error) throw new Error(`Falha ao restaurar telefones: ${error.message}`);
  }

  // 4. Upsert lançamentos de carnês
  const lancRows = imported.lancamentos
    .map((l) => {
      const realCarneId = carneIdByNumero.get(l.numeroCarne) ?? l.carneId;
      if (!realCarneId) return null;
      return {
        id: l.id,
        campanha_id: campanhaId,
        carne_id: realCarneId,
        numero_parcela: l.numeroParcela,
        data_pagamento: l.dataPagamento,
        valor_pago: l.valorPago,
        forma_repasse: l.formaRepasse,
        comprovante_pix_id: l.comprovantePixId || null,
        comprovante_path: l.comprovantePath || null,
        recebido_por: l.recebidoPor || null,
        conferido_tesouraria: Boolean(l.conferidoTesouraria),
        observacoes: l.observacoes || null,
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);
  if (lancRows.length > 0) {
    const { error } = await supabase
      .from('lancamentos_carnes')
      .upsert(lancRows, { onConflict: 'id' });
    if (error) throw new Error(`Falha ao restaurar lançamentos: ${error.message}`);
  }

  // 5. Upsert extras
  if (imported.extras.length > 0) {
    const extraRows = imported.extras.map((e) => ({
      id: e.id,
      campanha_id: campanhaId,
      data_entrada: e.dataEntrada,
      origem_canal: e.origemCanal,
      doador_descricao: e.doadorDescricao || null,
      valor: e.valor,
      forma_repasse: e.formaRepasse,
      recebido_por: e.recebidoPor || null,
      comprovante_pix_id: e.comprovantePixId || null,
      comprovante_path: e.comprovantePath || null,
      conferido_tesouraria: Boolean(e.conferidoTesouraria),
      observacoes: e.observacoes || null,
    }));
    const { error } = await supabase
      .from('ingressos_extra')
      .upsert(extraRows, { onConflict: 'id' });
    if (error) throw new Error(`Falha ao restaurar extra-carnês: ${error.message}`);
  }

  // 6. Upsert conciliações antes de excedentes (respeita FK opcional)
  if (imported.conciliacoes.length > 0) {
    const concRows = imported.conciliacoes.map((c) => ({
      id: c.id,
      campanha_id: campanhaId,
      data_conciliacao: c.dataConciliacao,
      arquivo_nome: c.arquivoNome || '',
      periodo_extrato: c.periodoExtrato || '',
      valor_extrato: c.valorExtrato,
      valor_anterior_sistema: c.valorAnteriorSistema,
      diferenca: c.diferenca,
      tipo_ajuste: c.tipoAjuste,
      observacoes: c.observacoes || '',
      usuario_email: c.usuarioEmail || '',
    }));
    const { error } = await supabase
      .from('conciliacoes_pix')
      .upsert(concRows, { onConflict: 'id' });
    if (error) throw new Error(`Falha ao restaurar conciliações Pix: ${error.message}`);
  }

  // 7. Upsert excedentes
  if (imported.excedentes.length > 0) {
    const excRows = imported.excedentes.map((ex) => ({
      id: ex.id,
      campanha_id: campanhaId,
      conciliacao_id: ex.conciliacaoId || null,
      data_ajuste: ex.dataAjuste,
      tipo_ajuste: ex.tipoAjuste,
      valor: ex.valor,
      motivo: ex.motivo || '',
      origem: ex.origem || 'manual',
      observacoes: ex.observacoes || '',
      actor_email: ex.actorEmail || '',
    }));
    const { error } = await supabase
      .from('excedentes_pix')
      .upsert(excRows, { onConflict: 'id' });
    if (error) throw new Error(`Falha ao restaurar excedentes Pix: ${error.message}`);
  }

  // 8. Upsert despesas da obra
  if (imported.despesas.length > 0) {
    const despRows = imported.despesas.map((d) => ({
      id: d.id,
      campanha_id: campanhaId,
      data_despesa: d.dataDespesa,
      categoria: d.categoria,
      descricao: d.descricao,
      fornecedor: d.fornecedor || null,
      valor: d.valor,
      forma_pagamento: d.formaPagamento,
      comprovante_path: d.comprovantePath || null,
      observacoes: d.observacoes || null,
    }));
    const { error } = await supabase
      .from('despesas_obra')
      .upsert(despRows, { onConflict: 'id' });
    if (error) throw new Error(`Falha ao restaurar despesas: ${error.message}`);
  }

  // 9. Upsert sugestões de melhorias
  if (imported.sugestoes.length > 0) {
    const sugRows = imported.sugestoes.map((s) => ({
      id: s.id,
      campanha_id: campanhaId,
      categoria: s.categoria,
      titulo: s.titulo,
      descricao: s.descricao,
      status: s.status,
      resposta_admin: s.respostaAdmin || '',
      autor_id: s.autorId || null,
      autor_nome: s.autorNome || '',
      autor_email: s.autorEmail || '',
      avaliado_por: s.avaliadoPor || '',
      avaliado_em: s.avaliadoEm || null,
    }));
    const { error } = await supabase
      .from('sugestoes_melhorias')
      .upsert(sugRows, { onConflict: 'id' });
    if (error) throw new Error(`Falha ao restaurar sugestões: ${error.message}`);
  }

  // 10. Registra novo evento imutável em audit_logs (sem tocar nos logs históricos!)
  await appendAudit(true, current, {
    campanhaId,
    modulo: 'Backup & Saúde',
    entidade: 'backup_integral',
    entidadeId: campanhaId,
    acao: 'RESTAURAR_BACKUP_INTEGRAL',
    resumo: `Backup integral restaurado no Supabase (${counts.carnes} carnês, ${counts.lancamentos} lançamentos, ${counts.extras} extras, ${counts.excedentes} excedentes, ${counts.despesas} despesas, ${counts.sugestoes} sugestões)`,
    detalhes: { novo: counts },
    actorEmail,
  });

  return fetchAppState(true);
}
