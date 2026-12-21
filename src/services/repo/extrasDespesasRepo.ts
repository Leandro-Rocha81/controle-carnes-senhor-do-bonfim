import {
  AppStateSnapshot,
  DespesaObra,
  IngressoExtra,
} from '../../types/domain';
import { saveLocalSnapshot } from '../localStore';
import { supabase } from '../supabaseClient';
import { formatCurrency } from '../../utils/formatters';
import {
  CreateDespesaInput,
  CreateExtraInput,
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

