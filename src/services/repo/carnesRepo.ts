import {
  AppStateSnapshot,
  Carne,
  CarneTelefone,
  LancamentoCarne,
} from '../../types/domain';
import { saveLocalSnapshot } from '../localStore';
import { supabase } from '../supabaseClient';
import { formatCarneNumber, formatCurrency } from '../../utils/formatters';
import {
  CreateLancamentoInput,
  UpdateLancamentoInput,
  appendAudit,
  makeUuid,
  uploadComprovanteIfNeeded,
} from './types';
import { fetchAppState } from './campanhaRepo';

export async function updateCarne(
  useSupabase: boolean,
  current: AppStateSnapshot,
  carneId: string,
  patch: Partial<Carne>,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  const target = current.carnes.find((c) => c.id === carneId);
  if (!target) throw new Error('Carnê não encontrado.');

  const cleanedTelefones: CarneTelefone[] | undefined =
    patch.telefones !== undefined
      ? patch.telefones
          .map((t, idx) => ({
            ...t,
            id: t.id || makeUuid(),
            campanhaId: current.campanha.id,
            carneId,
            numero: t.numero.trim(),
            rotulo: t.rotulo.trim() || (idx === 0 ? 'Principal' : `Contato ${idx + 1}`),
            isWhatsapp: t.isWhatsapp !== false,
            isPrincipal: Boolean(t.isPrincipal),
            ordem: idx,
          }))
          .filter((t) => Boolean(t.numero))
      : undefined;

  if (cleanedTelefones && cleanedTelefones.length > 0 && !cleanedTelefones.some((t) => t.isPrincipal)) {
    cleanedTelefones[0].isPrincipal = true;
  }
  const primaryTel = cleanedTelefones
    ? (cleanedTelefones.find((t) => t.isPrincipal)?.numero ?? cleanedTelefones[0]?.numero ?? '')
    : (patch.telefone !== undefined ? patch.telefone.trim() : target.telefone.trim());

  const updated: Carne = {
    ...target,
    ...patch,
    telefone: primaryTel,
    ...(cleanedTelefones !== undefined ? { telefones: cleanedTelefones } : {}),
  };

  const estadoAnterior = {
    contribuinteNome: target.contribuinteNome,
    telefone: target.telefone,
    telefones: (target.telefones ?? []).map((t) => `${t.rotulo}: ${t.numero}`),
    valorSugerido: target.valorSugerido,
    dataEntrega: target.dataEntrega,
    statusManual: target.statusManual,
    observacoes: target.observacoes,
  };
  const estadoNovo = {
    contribuinteNome: updated.contribuinteNome.trim(),
    telefone: updated.telefone,
    telefones: (updated.telefones ?? []).map((t) => `${t.rotulo}: ${t.numero}`),
    valorSugerido: updated.valorSugerido,
    dataEntrega: updated.dataEntrega,
    statusManual: updated.statusManual.trim(),
    observacoes: updated.observacoes.trim(),
  };

  if (useSupabase && supabase) {
    const { error } = await supabase
      .from('carnes')
      .update({
        contribuinte_nome: estadoNovo.contribuinteNome || null,
        telefone: estadoNovo.telefone || null,
        valor_sugerido: updated.valorSugerido,
        data_entrega: updated.dataEntrega || null,
        status_manual: estadoNovo.statusManual || null,
        observacoes: estadoNovo.observacoes || null,
      })
      .eq('id', carneId);
    if (error) throw new Error(error.message);

    if (cleanedTelefones !== undefined) {
      await supabase.from('carne_telefones').delete().eq('carne_id', carneId);
      if (cleanedTelefones.length > 0) {
        const { error: telErr } = await supabase.from('carne_telefones').insert(
          cleanedTelefones.map((t, idx) => ({
            campanha_id: current.campanha.id,
            carne_id: carneId,
            numero: t.numero,
            rotulo: t.rotulo,
            is_whatsapp: t.isWhatsapp,
            is_principal: t.isPrincipal,
            ordem: idx,
          })),
        );
        if (telErr) throw new Error(telErr.message);
      }
    }

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      modulo: 'Contribuintes',
      entidade: 'carne',
      entidadeId: carneId,
      acao: 'EDITAR_CARNE',
      resumo: `Carnê ${formatCarneNumber(updated.numero)} atualizado (${updated.contribuinteNome || 'Disponível'})`,
      detalhes: { anterior: estadoAnterior, novo: estadoNovo },
      actorEmail,
    });
    return fetchAppState(true);
  }

  const next: AppStateSnapshot = {
    ...current,
    carnes: current.carnes.map((c) => (c.id === carneId ? updated : c)),
  };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    modulo: 'Contribuintes',
    entidade: 'carne',
    entidadeId: carneId,
    acao: 'EDITAR_CARNE',
    resumo: `Carnê ${formatCarneNumber(updated.numero)} atualizado (${updated.contribuinteNome || 'Disponível'})`,
    detalhes: { anterior: estadoAnterior, novo: estadoNovo },
    actorEmail,
  });
  saveLocalSnapshot(next);
  return next;
}

export async function removeContribuinteFromCarne(
  useSupabase: boolean,
  current: AppStateSnapshot,
  carneId: string,
  removeLancamentos: boolean,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  const target = current.carnes.find((c) => c.id === carneId);
  if (!target) throw new Error('Carnê não encontrado.');
  const nomeAnterior = target.contribuinteNome || `Carnê ${formatCarneNumber(target.numero)}`;

  if (useSupabase && supabase) {
    if (removeLancamentos) {
      const { error: delLancErr } = await supabase
        .from('lancamentos_carnes')
        .delete()
        .eq('carne_id', carneId);
      if (delLancErr) throw new Error(delLancErr.message);
    }

    const { error } = await supabase
      .from('carnes')
      .update({
        contribuinte_nome: null,
        telefone: null,
        valor_sugerido: null,
        data_entrega: null,
        status_manual: null,
        observacoes: null,
      })
      .eq('id', carneId);
    if (error) throw new Error(error.message);

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'carne',
      entidadeId: carneId,
      acao: 'EXCLUIR_CONTRIBUINTE',
      resumo: `Contribuinte removido do Carnê ${formatCarneNumber(target.numero)} (${nomeAnterior})${removeLancamentos ? ' com estorno de parcelas' : ''}`,
      actorEmail,
    });
    return fetchAppState(true);
  }

  const next: AppStateSnapshot = {
    ...current,
    carnes: current.carnes.map((c) =>
      c.id === carneId
        ? {
            ...c,
            contribuinteNome: '',
            telefone: '',
            valorSugerido: null,
            dataEntrega: '',
            statusManual: '',
            observacoes: '',
          }
        : c,
    ),
    lancamentos: removeLancamentos
      ? current.lancamentos.filter((l) => l.carneId !== carneId)
      : current.lancamentos,
  };

  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    entidade: 'carne',
    entidadeId: carneId,
    acao: 'EXCLUIR_CONTRIBUINTE',
    resumo: `Contribuinte removido do Carnê ${formatCarneNumber(target.numero)} (${nomeAnterior})${removeLancamentos ? ' com estorno de parcelas' : ''}`,
    actorEmail,
  });
  saveLocalSnapshot(next);
  return next;
}

export async function createLancamentos(
  useSupabase: boolean,
  current: AppStateSnapshot,
  input: CreateLancamentoInput,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  if (input.parcelas.length === 0) {
    throw new Error('Selecione ao menos uma parcela para dar baixa.');
  }
  const uniqueParcelas = Array.from(new Set(input.parcelas));
  const duplicateLocal = current.lancamentos.find(
    (l) => l.carneId === input.carneId && uniqueParcelas.includes(l.numeroParcela),
  );
  if (duplicateLocal) {
    throw new Error(
      `Não é possível lançar outro valor para a Parcela ${String(duplicateLocal.numeroParcela).padStart(2, '0')} do Carnê ${formatCarneNumber(input.numeroCarne)}: ela já possui o lançamento de ${formatCurrency(duplicateLocal.valorPago)}. Se quiser, altere o valor da parcela já lançada ou selecione outra parcela em aberto.`,
    );
  }

  if (useSupabase && supabase) {
    const { data: existingRemote, error: checkErr } = await supabase
      .from('lancamentos_carnes')
      .select('numero_parcela, valor_pago')
      .eq('carne_id', input.carneId)
      .in('numero_parcela', uniqueParcelas);
    if (checkErr) throw new Error(checkErr.message);
    if (existingRemote && existingRemote.length > 0) {
      const firstDup = existingRemote[0] as { numero_parcela: number; valor_pago: number };
      throw new Error(
        `Não é possível lançar outro valor para a Parcela ${String(firstDup.numero_parcela).padStart(2, '0')} do Carnê ${formatCarneNumber(input.numeroCarne)}: ela já possui o lançamento de ${formatCurrency(Number(firstDup.valor_pago ?? 0))}. Se quiser, altere o valor da parcela existente ou selecione outra parcela em aberto.`,
      );
    }
  }

  const uploadedPath = await uploadComprovanteIfNeeded(
    current.campanha.id,
    'carnes',
    input.comprovanteFile,
  );

  if (useSupabase && supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const rows = uniqueParcelas.map((numeroParcela) => ({
      campanha_id: current.campanha.id,
      carne_id: input.carneId,
      numero_parcela: numeroParcela,
      data_pagamento: input.dataPagamento,
      valor_pago: input.valorPorParcela,
      forma_repasse: input.formaRepasse,
      comprovante_pix_id: input.comprovantePixId.trim() || null,
      comprovante_path: uploadedPath || null,
      recebido_por: input.recebidoPor.trim() || null,
      conferido_tesouraria: input.conferidoTesouraria,
      observacoes: input.observacoes.trim() || null,
      criado_por: user?.id ?? null,
    }));
    const { error } = await supabase.from('lancamentos_carnes').insert(rows);
    if (error) {
      if (error.code === '23505' || error.message.toLowerCase().includes('duplicate')) {
        throw new Error(
          `Não é possível lançar mais de um valor para a mesma parcela no Carnê ${formatCarneNumber(input.numeroCarne)}. Altere o valor da parcela existente ou selecione outra parcela em aberto.`,
        );
      }
      throw new Error(error.message);
    }

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'lancamento',
      entidadeId: input.carneId,
      acao: 'BAIXA_PARCELA',
      resumo: `Carnê ${formatCarneNumber(input.numeroCarne)}: baixa da(s) parcela(s) ${uniqueParcelas.join(', ')} (${formatCurrency(input.valorPorParcela * uniqueParcelas.length)} via ${input.formaRepasse})`,
      actorEmail,
    });
    return fetchAppState(true);
  }

  let nextSeq =
    current.lancamentos.reduce((max, l) => Math.max(max, l.codigoSequencial), 0) + 1;
  const created: LancamentoCarne[] = uniqueParcelas.map((numeroParcela) => {
    const row: LancamentoCarne = {
      id: makeUuid(),
      campanhaId: current.campanha.id,
      codigoSequencial: nextSeq,
      carneId: input.carneId,
      numeroCarne: input.numeroCarne,
      numeroParcela,
      dataPagamento: input.dataPagamento,
      valorPago: input.valorPorParcela,
      formaRepasse: input.formaRepasse,
      comprovantePixId: input.comprovantePixId.trim(),
      comprovantePath: uploadedPath,
      recebidoPor: input.recebidoPor.trim(),
      conferidoTesouraria: input.conferidoTesouraria,
      observacoes: input.observacoes.trim(),
      createdAt: new Date().toISOString(),
    };
    nextSeq += 1;
    return row;
  });

  const next: AppStateSnapshot = {
    ...current,
    lancamentos: [...created.reverse(), ...current.lancamentos],
  };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    entidade: 'lancamento',
    entidadeId: input.carneId,
    acao: 'BAIXA_PARCELA',
    resumo: `Carnê ${formatCarneNumber(input.numeroCarne)}: baixa da(s) parcela(s) ${uniqueParcelas.join(', ')} (${formatCurrency(input.valorPorParcela * uniqueParcelas.length)} via ${input.formaRepasse})`,
    actorEmail,
  });
  saveLocalSnapshot(next);
  return next;
}

export async function updateLancamento(
  useSupabase: boolean,
  current: AppStateSnapshot,
  lancamentoId: string,
  patch: UpdateLancamentoInput,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  if (!Number.isFinite(patch.valorPago) || patch.valorPago <= 0) {
    throw new Error('Informe um valor válido maior que zero para alterar a parcela.');
  }
  const target = current.lancamentos.find((l) => l.id === lancamentoId);
  if (!target) {
    throw new Error('Lançamento da parcela não encontrado.');
  }

  if (useSupabase && supabase) {
    const { error } = await supabase
      .from('lancamentos_carnes')
      .update({
        data_pagamento: patch.dataPagamento,
        valor_pago: patch.valorPago,
        forma_repasse: patch.formaRepasse,
        comprovante_pix_id: patch.comprovantePixId.trim() || null,
        recebido_por: patch.recebidoPor.trim() || null,
        conferido_tesouraria: patch.conferidoTesouraria,
        observacoes: patch.observacoes.trim() || null,
      })
      .eq('id', lancamentoId);
    if (error) throw new Error(error.message);

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'lancamento',
      entidadeId: lancamentoId,
      acao: 'EDICAO_PARCELA',
      resumo: `Carnê ${formatCarneNumber(target.numeroCarne)} Parc. ${String(target.numeroParcela).padStart(2, '0')}: valor alterado de ${formatCurrency(target.valorPago)} para ${formatCurrency(patch.valorPago)} (${patch.formaRepasse})`,
      actorEmail,
    });
    return fetchAppState(true);
  }

  const next: AppStateSnapshot = {
    ...current,
    lancamentos: current.lancamentos.map((l) =>
      l.id === lancamentoId
        ? {
            ...l,
            dataPagamento: patch.dataPagamento,
            valorPago: patch.valorPago,
            formaRepasse: patch.formaRepasse,
            comprovantePixId: patch.comprovantePixId.trim(),
            recebidoPor: patch.recebidoPor.trim(),
            conferidoTesouraria: patch.conferidoTesouraria,
            observacoes: patch.observacoes.trim(),
          }
        : l,
    ),
  };

  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    entidade: 'lancamento',
    entidadeId: lancamentoId,
    acao: 'EDICAO_PARCELA',
    resumo: `Carnê ${formatCarneNumber(target.numeroCarne)} Parc. ${String(target.numeroParcela).padStart(2, '0')}: valor alterado de ${formatCurrency(target.valorPago)} para ${formatCurrency(patch.valorPago)} (${patch.formaRepasse})`,
    actorEmail,
  });
  saveLocalSnapshot(next);
  return next;
}

export async function toggleLancamentoConferido(
  useSupabase: boolean,
  current: AppStateSnapshot,
  lancamentoId: string,
  conferido: boolean,
): Promise<AppStateSnapshot> {
  if (useSupabase && supabase) {
    const { error } = await supabase
      .from('lancamentos_carnes')
      .update({ conferido_tesouraria: conferido })
      .eq('id', lancamentoId);
    if (error) throw new Error(error.message);
    return fetchAppState(true);
  }

  const next: AppStateSnapshot = {
    ...current,
    lancamentos: current.lancamentos.map((l) =>
      l.id === lancamentoId ? { ...l, conferidoTesouraria: conferido } : l,
    ),
  };
  saveLocalSnapshot(next);
  return next;
}

export async function deleteLancamento(
  useSupabase: boolean,
  current: AppStateSnapshot,
  lancamentoId: string,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  const target = current.lancamentos.find((l) => l.id === lancamentoId);
  if (!target) return current;

  if (useSupabase && supabase) {
    const { error } = await supabase
      .from('lancamentos_carnes')
      .delete()
      .eq('id', lancamentoId);
    if (error) throw new Error(error.message);
    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'lancamento',
      entidadeId: lancamentoId,
      acao: 'ESTORNO_PARCELA',
      resumo: `Estorno Carnê ${formatCarneNumber(target.numeroCarne)} Parc. ${target.numeroParcela} (${formatCurrency(target.valorPago)})`,
      actorEmail,
    });
    return fetchAppState(true);
  }

  const next: AppStateSnapshot = {
    ...current,
    lancamentos: current.lancamentos.filter((l) => l.id !== lancamentoId),
  };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    entidade: 'lancamento',
    entidadeId: lancamentoId,
    acao: 'ESTORNO_PARCELA',
    resumo: `Estorno Carnê ${formatCarneNumber(target.numeroCarne)} Parc. ${target.numeroParcela} (${formatCurrency(target.valorPago)})`,
    actorEmail,
  });
  saveLocalSnapshot(next);
  return next;
}

