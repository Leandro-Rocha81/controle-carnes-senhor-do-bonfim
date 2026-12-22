import {
  AppStateSnapshot,
  ConciliacaoPix,
  DespesaObra,
  ExcedentePix,
  IngressoExtra,
} from '../../types/domain';
import { saveLocalSnapshot } from '../localStore';
import { supabase } from '../supabaseClient';
import { formatCurrency, todayISO } from '../../utils/formatters';
import { fromCents, reconcilePixBalanceCents, toCents } from '../../utils/pixPdfParser';
import {
  CreateDespesaInput,
  CreateExtraInput,
  UpdateExtraInput,
  appendAudit,
  makeUuid,
  uploadComprovanteIfNeeded,
} from './types';
import { fetchAppState } from './campanhaRepo';

export async function createExtra(
  useSupabase: boolean,
  current: AppStateSnapshot,
  input: CreateExtraInput,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  const uploadedPath = await uploadComprovanteIfNeeded(
    current.campanha.id,
    'extras',
    input.comprovanteFile,
  );

  if (useSupabase && supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { error } = await supabase.from('ingressos_extra').insert({
      campanha_id: current.campanha.id,
      data_entrada: input.dataEntrada,
      origem_canal: input.origemCanal,
      doador_descricao: input.doadorDescricao.trim() || null,
      valor: input.valor,
      forma_repasse: input.formaRepasse,
      recebido_por: input.recebidoPor.trim() || null,
      comprovante_pix_id: input.comprovantePixId.trim() || null,
      comprovante_path: uploadedPath || null,
      conferido_tesouraria: input.conferidoTesouraria,
      observacoes: input.observacoes.trim() || null,
      criado_por: user?.id ?? null,
    });
    if (error) throw new Error(error.message);
    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'extra',
      entidadeId: current.campanha.id,
      acao: 'NOVO_EXTRA',
      resumo: `Extra-Carnê (${input.origemCanal}): ${formatCurrency(input.valor)} via ${input.formaRepasse}`,
      actorEmail,
    });
    return fetchAppState(true);
  }

  const nextSeq =
    current.extras.reduce((max, e) => Math.max(max, e.codigoSequencial), 0) + 1;
  const created: IngressoExtra = {
    id: makeUuid(),
    campanhaId: current.campanha.id,
    codigoSequencial: nextSeq,
    dataEntrada: input.dataEntrada,
    origemCanal: input.origemCanal,
    doadorDescricao: input.doadorDescricao.trim(),
    valor: input.valor,
    formaRepasse: input.formaRepasse,
    recebidoPor: input.recebidoPor.trim(),
    comprovantePixId: input.comprovantePixId.trim(),
    comprovantePath: uploadedPath,
    conferidoTesouraria: input.conferidoTesouraria,
    observacoes: input.observacoes.trim(),
    createdAt: new Date().toISOString(),
  };

  const next: AppStateSnapshot = {
    ...current,
    extras: [created, ...current.extras],
  };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    entidade: 'extra',
    entidadeId: created.id,
    acao: 'NOVO_EXTRA',
    resumo: `Extra-Carnê (${input.origemCanal}): ${formatCurrency(input.valor)} via ${input.formaRepasse}`,
    actorEmail,
  });
  saveLocalSnapshot(next);
  return next;
}

export async function updateExtra(
  useSupabase: boolean,
  current: AppStateSnapshot,
  extraId: string,
  input: UpdateExtraInput,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  const prev = current.extras.find((e) => e.id === extraId);
  if (!prev) throw new Error('Registro Extra-Carnê não encontrado.');

  const estadoAnterior = {
    dataEntrada: prev.dataEntrada,
    origemCanal: prev.origemCanal,
    doadorDescricao: prev.doadorDescricao,
    valor: prev.valor,
    formaRepasse: prev.formaRepasse,
    recebidoPor: prev.recebidoPor,
    comprovantePixId: prev.comprovantePixId,
    conferidoTesouraria: prev.conferidoTesouraria,
    observacoes: prev.observacoes,
  };
  const estadoNovo = {
    dataEntrada: input.dataEntrada,
    origemCanal: input.origemCanal,
    doadorDescricao: input.doadorDescricao.trim(),
    valor: input.valor,
    formaRepasse: input.formaRepasse,
    recebidoPor: input.recebidoPor.trim(),
    comprovantePixId: input.comprovantePixId.trim(),
    conferidoTesouraria: input.conferidoTesouraria,
    observacoes: input.observacoes.trim(),
  };

  if (useSupabase && supabase) {
    const { error } = await supabase
      .from('ingressos_extra')
      .update({
        data_entrada: estadoNovo.dataEntrada,
        origem_canal: estadoNovo.origemCanal,
        doador_descricao: estadoNovo.doadorDescricao || null,
        valor: estadoNovo.valor,
        forma_repasse: estadoNovo.formaRepasse,
        recebido_por: estadoNovo.recebidoPor || null,
        comprovante_pix_id: estadoNovo.comprovantePixId || null,
        conferido_tesouraria: estadoNovo.conferidoTesouraria,
        observacoes: estadoNovo.observacoes || null,
      })
      .eq('id', extraId);
    if (error) throw new Error(error.message);

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      modulo: 'Extra-Carnê',
      entidade: 'extra',
      entidadeId: extraId,
      acao: 'EDITAR_EXTRA',
      resumo: `Edição Extra-Carnê (${estadoNovo.origemCanal}): ${formatCurrency(prev.valor)} → ${formatCurrency(estadoNovo.valor)}`,
      detalhes: {
        anterior: estadoAnterior,
        novo: estadoNovo,
      },
      actorEmail,
    });
    return fetchAppState(true);
  }

  const next: AppStateSnapshot = {
    ...current,
    extras: current.extras.map((e) =>
      e.id === extraId ? { ...e, ...estadoNovo } : e,
    ),
  };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    modulo: 'Extra-Carnê',
    entidade: 'extra',
    entidadeId: extraId,
    acao: 'EDITAR_EXTRA',
    resumo: `Edição Extra-Carnê (${estadoNovo.origemCanal}): ${formatCurrency(prev.valor)} → ${formatCurrency(estadoNovo.valor)}`,
    detalhes: {
      anterior: estadoAnterior,
      novo: estadoNovo,
    },
    actorEmail,
  });
  saveLocalSnapshot(next);
  return next;
}

export interface ReconcilePixInput {
  arquivoNome: string;
  periodoExtrato: string;
  valorExtrato: number;
  sistemaPixAtual: number;
  observacoes?: string;
}

export interface ReconcilePixResult {
  snapshot: AppStateSnapshot;
  tipoAjuste: 'entrada' | 'saida' | 'conciliado';
  diferenca: number;
  valorExtrato: number;
  valorAnteriorSistema: number;
}

export async function reconcilePixWithPdf(
  useSupabase: boolean,
  current: AppStateSnapshot,
  input: ReconcilePixInput,
  actorEmail: string,
): Promise<ReconcilePixResult> {
  const decision = reconcilePixBalanceCents(
    toCents(input.sistemaPixAtual),
    toCents(input.valorExtrato),
  );
  const valorExtrato = fromCents(decision.extratoTotalCents);
  const valorAnteriorSistema = fromCents(decision.sistemaPixCents);
  const diferenca = fromCents(decision.diferencaCents);
  const absAjuste = fromCents(decision.valorAjusteAbsCents);
  const motivo =
    decision.tipoAjuste === 'entrada'
      ? `Ajuste positivo via extrato PDF Pix (${input.arquivoNome}${input.periodoExtrato ? ` · ${input.periodoExtrato}` : ''})`
      : decision.tipoAjuste === 'saida'
        ? `Ajuste de correção (saída) via extrato PDF Pix (${input.arquivoNome}${input.periodoExtrato ? ` · ${input.periodoExtrato}` : ''})`
        : 'Saldo já conciliado com o extrato PDF Pix';

  const obs = input.observacoes?.trim() ?? '';

  if (useSupabase && supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { data: concRow, error: concErr } = await supabase
      .from('conciliacoes_pix')
      .insert({
        campanha_id: current.campanha.id,
        arquivo_nome: input.arquivoNome,
        periodo_extrato: input.periodoExtrato,
        valor_extrato: valorExtrato,
        valor_anterior_sistema: valorAnteriorSistema,
        diferenca,
        tipo_ajuste: decision.tipoAjuste,
        observacoes: obs,
        usuario_id: user?.id ?? null,
        usuario_email: actorEmail || user?.email || '',
      })
      .select('id')
      .single();

    if (concErr) throw new Error(concErr.message);

    if (decision.tipoAjuste !== 'conciliado') {
      const { error: excErr } = await supabase.from('excedentes_pix').insert({
        campanha_id: current.campanha.id,
        conciliacao_id: concRow.id,
        data_ajuste: todayISO(),
        tipo_ajuste: decision.tipoAjuste,
        valor: absAjuste,
        motivo,
        origem: 'conciliacao_pdf',
        observacoes: obs,
        criado_por: user?.id ?? null,
        actor_email: actorEmail || user?.email || '',
      });
      if (excErr) throw new Error(excErr.message);
    }

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      modulo: 'Excedente Pix',
      entidade: 'conciliacao_pix',
      entidadeId: concRow.id,
      acao:
        decision.tipoAjuste === 'conciliado'
          ? 'CONCILIACAO_PDF_OK'
          : decision.tipoAjuste === 'entrada'
            ? 'CONCILIACAO_PDF_ENTRADA'
            : 'CONCILIACAO_PDF_SAIDA',
      resumo:
        decision.tipoAjuste === 'conciliado'
          ? `Conciliação PDF Pix (${input.arquivoNome}): saldo já conferia em ${formatCurrency(valorExtrato)}`
          : `Conciliação PDF Pix (${input.arquivoNome}): ${formatCurrency(valorAnteriorSistema)} → ${formatCurrency(valorExtrato)} (ajuste ${decision.tipoAjuste === 'entrada' ? '+' : '-'}${formatCurrency(absAjuste)})`,
      detalhes: {
        anterior: { saldoPix: valorAnteriorSistema },
        novo: {
          saldoPix: valorExtrato,
          diferenca,
          tipoAjuste: decision.tipoAjuste,
          arquivo: input.arquivoNome,
          periodo: input.periodoExtrato,
        },
      },
      actorEmail,
    });

    const refreshed = await fetchAppState(true);
    return {
      snapshot: refreshed,
      tipoAjuste: decision.tipoAjuste,
      diferenca,
      valorExtrato,
      valorAnteriorSistema,
    };
  }

  const concId = makeUuid();
  const concItem: ConciliacaoPix = {
    id: concId,
    campanhaId: current.campanha.id,
    dataConciliacao: new Date().toISOString(),
    arquivoNome: input.arquivoNome,
    periodoExtrato: input.periodoExtrato,
    valorExtrato,
    valorAnteriorSistema,
    diferenca,
    tipoAjuste: decision.tipoAjuste,
    observacoes: obs,
    usuarioEmail: actorEmail,
    createdAt: new Date().toISOString(),
  };

  let nextExcedentes = [...(current.excedentes ?? [])];
  if (decision.tipoAjuste !== 'conciliado') {
    const nextSeq =
      nextExcedentes.reduce((max, x) => Math.max(max, x.codigoSequencial), 0) + 1;
    const excItem: ExcedentePix = {
      id: makeUuid(),
      campanhaId: current.campanha.id,
      conciliacaoId: concId,
      codigoSequencial: nextSeq,
      dataAjuste: todayISO(),
      tipoAjuste: decision.tipoAjuste,
      valor: absAjuste,
      motivo,
      origem: 'conciliacao_pdf',
      observacoes: obs,
      actorEmail,
      createdAt: new Date().toISOString(),
    };
    nextExcedentes = [excItem, ...nextExcedentes];
  }

  const next: AppStateSnapshot = {
    ...current,
    conciliacoes: [concItem, ...(current.conciliacoes ?? [])],
    excedentes: nextExcedentes,
  };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    modulo: 'Excedente Pix',
    entidade: 'conciliacao_pix',
    entidadeId: concId,
    acao:
      decision.tipoAjuste === 'conciliado'
        ? 'CONCILIACAO_PDF_OK'
        : decision.tipoAjuste === 'entrada'
          ? 'CONCILIACAO_PDF_ENTRADA'
          : 'CONCILIACAO_PDF_SAIDA',
    resumo:
      decision.tipoAjuste === 'conciliado'
        ? `Conciliação PDF Pix (${input.arquivoNome}): saldo já conferia em ${formatCurrency(valorExtrato)}`
        : `Conciliação PDF Pix (${input.arquivoNome}): ${formatCurrency(valorAnteriorSistema)} → ${formatCurrency(valorExtrato)} (ajuste ${decision.tipoAjuste === 'entrada' ? '+' : '-'}${formatCurrency(absAjuste)})`,
    detalhes: {
      anterior: { saldoPix: valorAnteriorSistema },
      novo: {
        saldoPix: valorExtrato,
        diferenca,
        tipoAjuste: decision.tipoAjuste,
        arquivo: input.arquivoNome,
        periodo: input.periodoExtrato,
      },
    },
    actorEmail,
  });
  saveLocalSnapshot(next);
  return {
    snapshot: next,
    tipoAjuste: decision.tipoAjuste,
    diferenca,
    valorExtrato,
    valorAnteriorSistema,
  };
}

export interface CreateExcedenteInput {
  dataAjuste: string;
  tipoAjuste: 'entrada' | 'saida';
  valor: number;
  motivo: string;
  observacoes: string;
}

export interface UpdateExcedenteInput {
  dataAjuste: string;
  tipoAjuste: 'entrada' | 'saida';
  valor: number;
  motivo: string;
  observacoes: string;
}

export async function createManualExcedente(
  useSupabase: boolean,
  current: AppStateSnapshot,
  input: CreateExcedenteInput,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  const valorCents = toCents(input.valor);
  if (!Number.isFinite(valorCents) || valorCents <= 0) {
    throw new Error('Informe um valor válido maior que zero.');
  }
  const motivo = input.motivo.trim();
  if (!motivo) {
    throw new Error('Informe o motivo do lançamento de excedente.');
  }
  const valor = fromCents(valorCents);
  const obs = input.observacoes.trim();
  const dataAjuste = input.dataAjuste || todayISO();

  const estadoNovo = {
    dataAjuste,
    tipoAjuste: input.tipoAjuste,
    valor,
    motivo,
    origem: 'manual' as const,
    observacoes: obs,
  };

  if (useSupabase && supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { data: inserted, error } = await supabase
      .from('excedentes_pix')
      .insert({
        campanha_id: current.campanha.id,
        conciliacao_id: null,
        data_ajuste: dataAjuste,
        tipo_ajuste: input.tipoAjuste,
        valor,
        motivo,
        origem: 'manual',
        observacoes: obs,
        criado_por: user?.id ?? null,
        actor_email: actorEmail || user?.email || '',
      })
      .select('id')
      .single();
    if (error) throw new Error(error.message);

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      modulo: 'Excedente Pix',
      entidade: 'excedente_pix',
      entidadeId: inserted?.id ?? current.campanha.id,
      acao: 'NOVO_EXCEDENTE_MANUAL',
      resumo: `Lançamento manual Excedente (${input.tipoAjuste === 'entrada' ? '+' : '-'}${formatCurrency(valor)}): ${motivo}`,
      detalhes: { novo: estadoNovo },
      actorEmail,
    });
    return fetchAppState(true);
  }

  const nextSeq =
    (current.excedentes ?? []).reduce((max, x) => Math.max(max, x.codigoSequencial), 0) + 1;
  const created: ExcedentePix = {
    id: makeUuid(),
    campanhaId: current.campanha.id,
    conciliacaoId: null,
    codigoSequencial: nextSeq,
    dataAjuste,
    tipoAjuste: input.tipoAjuste,
    valor,
    motivo,
    origem: 'manual',
    observacoes: obs,
    actorEmail,
    createdAt: new Date().toISOString(),
  };

  const next: AppStateSnapshot = {
    ...current,
    excedentes: [created, ...(current.excedentes ?? [])],
  };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    modulo: 'Excedente Pix',
    entidade: 'excedente_pix',
    entidadeId: created.id,
    acao: 'NOVO_EXCEDENTE_MANUAL',
    resumo: `Lançamento manual Excedente (${input.tipoAjuste === 'entrada' ? '+' : '-'}${formatCurrency(valor)}): ${motivo}`,
    detalhes: { novo: estadoNovo },
    actorEmail,
  });
  saveLocalSnapshot(next);
  return next;
}

export async function updateExcedente(
  useSupabase: boolean,
  current: AppStateSnapshot,
  excedenteId: string,
  input: UpdateExcedenteInput,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  const prev = (current.excedentes ?? []).find((x) => x.id === excedenteId);
  if (!prev) throw new Error('Registro de excedente não encontrado.');

  const valorCents = toCents(input.valor);
  if (!Number.isFinite(valorCents) || valorCents <= 0) {
    throw new Error('Informe um valor válido maior que zero.');
  }
  const motivo = input.motivo.trim();
  if (!motivo) {
    throw new Error('Informe o motivo do lançamento de excedente.');
  }
  const valor = fromCents(valorCents);
  const obs = input.observacoes.trim();
  const dataAjuste = input.dataAjuste || prev.dataAjuste;

  const estadoAnterior = {
    dataAjuste: prev.dataAjuste,
    tipoAjuste: prev.tipoAjuste,
    valor: prev.valor,
    motivo: prev.motivo,
    observacoes: prev.observacoes,
  };
  const estadoNovo = {
    dataAjuste,
    tipoAjuste: input.tipoAjuste,
    valor,
    motivo,
    observacoes: obs,
  };

  if (useSupabase && supabase) {
    const { error } = await supabase
      .from('excedentes_pix')
      .update({
        data_ajuste: dataAjuste,
        tipo_ajuste: input.tipoAjuste,
        valor,
        motivo,
        observacoes: obs,
      })
      .eq('id', excedenteId);
    if (error) throw new Error(error.message);

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      modulo: 'Excedente Pix',
      entidade: 'excedente_pix',
      entidadeId: excedenteId,
      acao: 'EDITAR_EXCEDENTE',
      resumo: `Edição Excedente EXC-${String(prev.codigoSequencial).padStart(3, '0')}: ${prev.tipoAjuste === 'entrada' ? '+' : '-'}${formatCurrency(prev.valor)} → ${input.tipoAjuste === 'entrada' ? '+' : '-'}${formatCurrency(valor)}`,
      detalhes: { anterior: estadoAnterior, novo: estadoNovo },
      actorEmail,
    });
    return fetchAppState(true);
  }

  const next: AppStateSnapshot = {
    ...current,
    excedentes: (current.excedentes ?? []).map((x) =>
      x.id === excedenteId ? { ...x, ...estadoNovo } : x,
    ),
  };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    modulo: 'Excedente Pix',
    entidade: 'excedente_pix',
    entidadeId: excedenteId,
    acao: 'EDITAR_EXCEDENTE',
    resumo: `Edição Excedente EXC-${String(prev.codigoSequencial).padStart(3, '0')}: ${prev.tipoAjuste === 'entrada' ? '+' : '-'}${formatCurrency(prev.valor)} → ${input.tipoAjuste === 'entrada' ? '+' : '-'}${formatCurrency(valor)}`,
    detalhes: { anterior: estadoAnterior, novo: estadoNovo },
    actorEmail,
  });
  saveLocalSnapshot(next);
  return next;
}

export async function deleteExcedente(
  useSupabase: boolean,
  current: AppStateSnapshot,
  excedenteId: string,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  const target = (current.excedentes ?? []).find((x) => x.id === excedenteId);
  if (!target) return current;

  const estadoAnterior = {
    codigoSequencial: target.codigoSequencial,
    dataAjuste: target.dataAjuste,
    tipoAjuste: target.tipoAjuste,
    valor: target.valor,
    motivo: target.motivo,
    origem: target.origem,
    observacoes: target.observacoes,
  };

  if (useSupabase && supabase) {
    const { error } = await supabase
      .from('excedentes_pix')
      .delete()
      .eq('id', excedenteId);
    if (error) throw new Error(error.message);

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      modulo: 'Excedente Pix',
      entidade: 'excedente_pix',
      entidadeId: excedenteId,
      acao: 'EXCLUIR_EXCEDENTE',
      resumo: `Exclusão Excedente EXC-${String(target.codigoSequencial).padStart(3, '0')} (${target.tipoAjuste === 'entrada' ? '+' : '-'}${formatCurrency(target.valor)}): ${target.motivo}`,
      detalhes: { anterior: estadoAnterior },
      actorEmail,
    });
    return fetchAppState(true);
  }

  const next: AppStateSnapshot = {
    ...current,
    excedentes: (current.excedentes ?? []).filter((x) => x.id !== excedenteId),
  };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    modulo: 'Excedente Pix',
    entidade: 'excedente_pix',
    entidadeId: excedenteId,
    acao: 'EXCLUIR_EXCEDENTE',
    resumo: `Exclusão Excedente EXC-${String(target.codigoSequencial).padStart(3, '0')} (${target.tipoAjuste === 'entrada' ? '+' : '-'}${formatCurrency(target.valor)}): ${target.motivo}`,
    detalhes: { anterior: estadoAnterior },
    actorEmail,
  });
  saveLocalSnapshot(next);
  return next;
}

export async function toggleExtraConferido(
  useSupabase: boolean,
  current: AppStateSnapshot,
  extraId: string,
  conferido: boolean,
): Promise<AppStateSnapshot> {
  if (useSupabase && supabase) {
    const { error } = await supabase
      .from('ingressos_extra')
      .update({ conferido_tesouraria: conferido })
      .eq('id', extraId);
    if (error) throw new Error(error.message);
    return fetchAppState(true);
  }

  const next: AppStateSnapshot = {
    ...current,
    extras: current.extras.map((e) =>
      e.id === extraId ? { ...e, conferidoTesouraria: conferido } : e,
    ),
  };
  saveLocalSnapshot(next);
  return next;
}

export async function deleteExtra(
  useSupabase: boolean,
  current: AppStateSnapshot,
  extraId: string,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  const target = current.extras.find((e) => e.id === extraId);
  if (!target) return current;

  if (useSupabase && supabase) {
    const { error } = await supabase
      .from('ingressos_extra')
      .delete()
      .eq('id', extraId);
    if (error) throw new Error(error.message);
    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'extra',
      entidadeId: extraId,
      acao: 'ESTORNO_EXTRA',
      resumo: `Estorno Extra-Carnê (${target.origemCanal}): ${formatCurrency(target.valor)}`,
      actorEmail,
    });
    return fetchAppState(true);
  }

  const next: AppStateSnapshot = {
    ...current,
    extras: current.extras.filter((e) => e.id !== extraId),
  };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    entidade: 'extra',
    entidadeId: extraId,
    acao: 'ESTORNO_EXTRA',
    resumo: `Estorno Extra-Carnê (${target.origemCanal}): ${formatCurrency(target.valor)}`,
    actorEmail,
  });
  saveLocalSnapshot(next);
  return next;
}

export async function createDespesa(
  useSupabase: boolean,
  current: AppStateSnapshot,
  input: CreateDespesaInput,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  if (useSupabase && supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { error } = await supabase.from('despesas_obra').insert({
      campanha_id: current.campanha.id,
      data_despesa: input.dataDespesa,
      categoria: input.categoria,
      descricao: input.descricao.trim(),
      fornecedor: input.fornecedor.trim() || null,
      valor: input.valor,
      forma_pagamento: input.formaPagamento,
      observacoes: input.observacoes.trim() || null,
      criado_por: user?.id ?? null,
    });
    if (error) throw new Error(error.message);
    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'despesa',
      entidadeId: current.campanha.id,
      acao: 'NOVA_DESPESA',
      resumo: `Despesa (${input.categoria}): ${input.descricao} - ${formatCurrency(input.valor)}`,
      actorEmail,
    });
    return fetchAppState(true);
  }

  const created: DespesaObra = {
    id: makeUuid(),
    campanhaId: current.campanha.id,
    dataDespesa: input.dataDespesa,
    categoria: input.categoria,
    descricao: input.descricao.trim(),
    fornecedor: input.fornecedor.trim(),
    valor: input.valor,
    formaPagamento: input.formaPagamento,
    comprovantePath: '',
    observacoes: input.observacoes.trim(),
    createdAt: new Date().toISOString(),
  };

  const next: AppStateSnapshot = {
    ...current,
    despesas: [created, ...current.despesas],
  };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    entidade: 'despesa',
    entidadeId: created.id,
    acao: 'NOVA_DESPESA',
    resumo: `Despesa (${input.categoria}): ${input.descricao} - ${formatCurrency(input.valor)}`,
    actorEmail,
  });
  saveLocalSnapshot(next);
  return next;
}

export async function deleteDespesa(
  useSupabase: boolean,
  current: AppStateSnapshot,
  despesaId: string,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  const target = current.despesas.find((d) => d.id === despesaId);
  if (!target) return current;

  if (useSupabase && supabase) {
    const { error } = await supabase
      .from('despesas_obra')
      .delete()
      .eq('id', despesaId);
    if (error) throw new Error(error.message);
    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'despesa',
      entidadeId: despesaId,
      acao: 'EXCLUIR_DESPESA',
      resumo: `Exclusão despesa: ${target.descricao} (${formatCurrency(target.valor)})`,
      actorEmail,
    });
    return fetchAppState(true);
  }

  const next: AppStateSnapshot = {
    ...current,
    despesas: current.despesas.filter((d) => d.id !== despesaId),
  };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    entidade: 'despesa',
    entidadeId: despesaId,
    acao: 'EXCLUIR_DESPESA',
    resumo: `Exclusão despesa: ${target.descricao} (${formatCurrency(target.valor)})`,
    actorEmail,
  });
  saveLocalSnapshot(next);
  return next;
}

