import {
  AppStateSnapshot,
  AppUserProfile,
  AuditLog,
  Campanha,
  CanalExtra,
  Carne,
  CategoriaDespesa,
  DatabaseUsageStats,
  DespesaObra,
  FormaPagamentoDespesa,
  FormaRepasse,
  IngressoExtra,
  LancamentoCarne,
  UserRole,
} from '../types/domain';
import {
  createInitialSnapshot,
  loadLocalSnapshot,
  saveLocalSnapshot,
} from './localStore';
import { configuredSuperadminEmail, supabase } from './supabaseClient';
import { formatCarneNumber, formatCurrency } from '../utils/formatters';

export interface CreateLancamentoInput {
  carneId: string;
  numeroCarne: number;
  parcelas: number[];
  dataPagamento: string;
  valorPorParcela: number;
  formaRepasse: FormaRepasse;
  comprovantePixId: string;
  comprovanteFile?: File | null;
  recebidoPor: string;
  conferidoTesouraria: boolean;
  observacoes: string;
}

export interface UpdateLancamentoInput {
  dataPagamento: string;
  valorPago: number;
  formaRepasse: FormaRepasse;
  comprovantePixId: string;
  recebidoPor: string;
  conferidoTesouraria: boolean;
  observacoes: string;
}

export interface CreateExtraInput {
  dataEntrada: string;
  origemCanal: CanalExtra;
  doadorDescricao: string;
  valor: number;
  formaRepasse: FormaRepasse;
  recebidoPor: string;
  comprovantePixId: string;
  comprovanteFile?: File | null;
  conferidoTesouraria: boolean;
  observacoes: string;
}

export interface CreateDespesaInput {
  dataDespesa: string;
  categoria: CategoriaDespesa;
  descricao: string;
  fornecedor: string;
  valor: number;
  formaPagamento: FormaPagamentoDespesa;
  observacoes: string;
}

export interface ImportedExcelPayload {
  metaValor?: number;
  carnesUpdates: Array<{
    numero: number;
    contribuinteNome: string;
    telefone: string;
    valorSugerido: number | null;
    dataEntrega: string;
    statusManual: string;
    observacoes: string;
  }>;
  lancamentos: Array<{
    numeroCarne: number;
    numeroParcela: number;
    dataPagamento: string;
    valorPago: number;
    formaRepasse: FormaRepasse;
    comprovantePixId: string;
    recebidoPor: string;
    observacoes: string;
  }>;
  extras: Array<{
    dataEntrada: string;
    origemCanal: CanalExtra;
    doadorDescricao: string;
    valor: number;
    formaRepasse: FormaRepasse;
    recebidoPor: string;
    comprovantePixId: string;
    observacoes: string;
  }>;
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

async function uploadComprovanteIfNeeded(
  campanhaId: string,
  pasta: 'carnes' | 'extras',
  file?: File | null,
): Promise<string> {
  if (!file || !supabase) return '';
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${campanhaId}/${pasta}/${Date.now()}-${safeName}`;
  const { error } = await supabase.storage.from('comprovantes').upload(path, file, {
    upsert: false,
  });
  if (error) {
    throw new Error(`Erro ao enviar comprovante: ${error.message}`);
  }
  return path;
}

export async function getComprovanteSignedUrl(path: string): Promise<string | null> {
  if (!path || !supabase) return null;
  const { data, error } = await supabase.storage
    .from('comprovantes')
    .createSignedUrl(path, 300);
  if (error) return null;
  return data.signedUrl;
}

// ============================================================================
// Carregamento (Supabase vs Local)
// ============================================================================

export async function fetchAppState(useSupabase: boolean): Promise<AppStateSnapshot> {
  if (!useSupabase || !supabase) {
    return loadLocalSnapshot();
  }

  const { data: campRow, error: campErr } = await supabase
    .from('campanhas')
    .select('*')
    .eq('slug', 'energia-solar-ar')
    .single();

  if (campErr || !campRow) {
    throw new Error(
      campErr?.message ??
        'Campanha não encontrada no Supabase. Execute o script supabase/migrations/001_initial_schema.sql.',
    );
  }

  const rawParoquia = String(campRow.paroquia_nome ?? '').trim();
  const campanha: Campanha = {
    id: campRow.id,
    slug: campRow.slug,
    nome: campRow.nome,
    paroquiaNome:
      !rawParoquia || rawParoquia === 'Paróquia Senhor do Bonfim'
        ? 'Santuário Senhor do Bonfim'
        : rawParoquia,
    subtituloLocal: (campRow.subtitulo_local as string | undefined) ?? 'Alto do Cruzeiro - Feira - BA',
    sloganCampanha:
      (campRow.slogan_campanha as string | undefined) ??
      'Sua fé move montanhas, sua partilha mantém de pé nossa igreja!',
    superadminEmail:
      ((campRow.superadmin_email as string | undefined) || configuredSuperadminEmail || '')
        .trim()
        .toLowerCase(),
    permitirLoginGoogle:
      campRow.permitir_login_google !== undefined ? Boolean(campRow.permitir_login_google) : true,
    metaValor: Number(campRow.meta_valor),
    qtdCarnes: Number(campRow.qtd_carnes),
    totalParcelas: Number(campRow.total_parcelas),
    diasAlertaAtraso: Number(campRow.dias_alerta_atraso),
    chavePixOficial: campRow.chave_pix_oficial ?? '',
    painelPublicoAtivo: Boolean(campRow.painel_publico_ativo),
  };

  const [carnesRes, lancRes, extraRes, despRes, auditRes] = await Promise.all([
    supabase
      .from('carnes')
      .select('*')
      .eq('campanha_id', campanha.id)
      .order('numero', { ascending: true }),
    supabase
      .from('lancamentos_carnes')
      .select('*')
      .eq('campanha_id', campanha.id)
      .order('codigo_sequencial', { ascending: false }),
    supabase
      .from('ingressos_extra')
      .select('*')
      .eq('campanha_id', campanha.id)
      .order('codigo_sequencial', { ascending: false }),
    supabase
      .from('despesas_obra')
      .select('*')
      .eq('campanha_id', campanha.id)
      .order('data_despesa', { ascending: false }),
    supabase
      .from('audit_logs')
      .select('*')
      .eq('campanha_id', campanha.id)
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  if (carnesRes.error) throw new Error(carnesRes.error.message);
  if (lancRes.error) throw new Error(lancRes.error.message);
  if (extraRes.error) throw new Error(extraRes.error.message);
  if (despRes.error) throw new Error(despRes.error.message);

  const carneNumeroById = new Map<string, number>();
  const carnes: Carne[] = (carnesRes.data ?? []).map((r) => {
    const numero = Number(r.numero);
    carneNumeroById.set(r.id, numero);
    return {
      id: r.id,
      campanhaId: r.campanha_id,
      numero,
      contribuinteNome: r.contribuinte_nome ?? '',
      telefone: r.telefone ?? '',
      valorSugerido: r.valor_sugerido !== null ? Number(r.valor_sugerido) : null,
      dataEntrega: r.data_entrega ?? '',
      statusManual: r.status_manual ?? '',
      observacoes: r.observacoes ?? '',
    };
  });

  const lancamentos: LancamentoCarne[] = (lancRes.data ?? []).map((r) => ({
    id: r.id,
    campanhaId: r.campanha_id,
    codigoSequencial: Number(r.codigo_sequencial),
    carneId: r.carne_id,
    numeroCarne: carneNumeroById.get(r.carne_id) ?? 0,
    numeroParcela: Number(r.numero_parcela),
    dataPagamento: r.data_pagamento,
    valorPago: Number(r.valor_pago),
    formaRepasse: r.forma_repasse,
    comprovantePixId: r.comprovante_pix_id ?? '',
    comprovantePath: r.comprovante_path ?? '',
    recebidoPor: r.recebido_por ?? '',
    conferidoTesouraria: Boolean(r.conferido_tesouraria),
    observacoes: r.observacoes ?? '',
    createdAt: r.created_at,
  }));

  const extras: IngressoExtra[] = (extraRes.data ?? []).map((r) => ({
    id: r.id,
    campanhaId: r.campanha_id,
    codigoSequencial: Number(r.codigo_sequencial),
    dataEntrada: r.data_entrada,
    origemCanal: r.origem_canal,
    doadorDescricao: r.doador_descricao ?? '',
    valor: Number(r.valor),
    formaRepasse: r.forma_repasse,
    recebidoPor: r.recebido_por ?? '',
    comprovantePixId: r.comprovante_pix_id ?? '',
    comprovantePath: r.comprovante_path ?? '',
    conferidoTesouraria: Boolean(r.conferido_tesouraria),
    observacoes: r.observacoes ?? '',
    createdAt: r.created_at,
  }));

  const despesas: DespesaObra[] = (despRes.data ?? []).map((r) => ({
    id: r.id,
    campanhaId: r.campanha_id,
    dataDespesa: r.data_despesa,
    categoria: r.categoria,
    descricao: r.descricao,
    fornecedor: r.fornecedor ?? '',
    valor: Number(r.valor),
    formaPagamento: r.forma_pagamento,
    comprovantePath: r.comprovante_path ?? '',
    observacoes: r.observacoes ?? '',
    createdAt: r.created_at,
  }));

  const auditLogs: AuditLog[] = (auditRes.data ?? []).map((r) => ({
    id: r.id,
    campanhaId: r.campanha_id,
    entidade: r.entidade,
    entidadeId: r.entidade_id ?? '',
    acao: r.acao,
    resumo: r.resumo,
    actorEmail: r.actor_email ?? '',
    createdAt: r.created_at,
  }));

  return { campanha, carnes, lancamentos, extras, despesas, auditLogs };
}

async function appendAudit(
  useSupabase: boolean,
  snapshot: AppStateSnapshot,
  entry: Omit<AuditLog, 'id' | 'createdAt'>,
): Promise<void> {
  if (useSupabase && supabase) {
    await supabase.from('audit_logs').insert({
      campanha_id: entry.campanhaId,
      entidade: entry.entidade,
      entidade_id: entry.entidadeId || null,
      acao: entry.acao,
      resumo: entry.resumo,
      actor_email: entry.actorEmail || null,
    });
    return;
  }
  snapshot.auditLogs.unshift({
    ...entry,
    id: makeUuid(),
    createdAt: new Date().toISOString(),
  });
  snapshot.auditLogs = snapshot.auditLogs.slice(0, 150);
}

// ============================================================================
// Mutações
// ============================================================================

export async function updateCampanhaConfig(
  useSupabase: boolean,
  current: AppStateSnapshot,
  patch: Partial<Campanha>,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  const normalizedPatch: Partial<Campanha> = {
    ...patch,
    ...(patch.superadminEmail !== undefined
      ? { superadminEmail: patch.superadminEmail.trim().toLowerCase() }
      : {}),
  };
  const nextCampanha = { ...current.campanha, ...normalizedPatch };
  if (useSupabase && supabase) {
    const basePayload = {
      nome: nextCampanha.nome,
      paroquia_nome: nextCampanha.paroquiaNome,
      meta_valor: nextCampanha.metaValor,
      dias_alerta_atraso: nextCampanha.diasAlertaAtraso,
      chave_pix_oficial: nextCampanha.chavePixOficial || null,
      painel_publico_ativo: nextCampanha.painelPublicoAtivo,
    };

    const fullPayload = {
      ...basePayload,
      subtitulo_local: nextCampanha.subtituloLocal ?? 'Alto do Cruzeiro - Feira - BA',
      slogan_campanha:
        nextCampanha.sloganCampanha ??
        'Sua fé move montanhas, sua partilha mantém de pé nossa igreja!',
      superadmin_email: nextCampanha.superadminEmail ?? '',
      permitir_login_google: nextCampanha.permitirLoginGoogle ?? true,
    };

    let { error } = await supabase
      .from('campanhas')
      .update(fullPayload)
      .eq('id', nextCampanha.id);

    // Compatibilidade caso a migração 002 ainda não tenha sido executada no Supabase
    if (error && /column .* does not exist/i.test(error.message)) {
      const retry = await supabase
        .from('campanhas')
        .update(basePayload)
        .eq('id', nextCampanha.id);
      error = retry.error;
    }

    if (error) throw new Error(error.message);
    await appendAudit(true, current, {
      campanhaId: nextCampanha.id,
      entidade: 'campanha',
      entidadeId: nextCampanha.id,
      acao: 'ATUALIZAR_CONFIG',
      resumo: `Configurações atualizadas (Meta: ${formatCurrency(nextCampanha.metaValor)})`,
      actorEmail,
    });
    return fetchAppState(true);
  }

  let updatedUsers = [...(current.users ?? [])];
  if (nextCampanha.superadminEmail) {
    const targetEmail = nextCampanha.superadminEmail.toLowerCase();
    const existsIdx = updatedUsers.findIndex((u) => u.email.toLowerCase() === targetEmail);
    if (existsIdx >= 0) {
      updatedUsers[existsIdx] = {
        ...updatedUsers[existsIdx],
        role: 'superadmin',
        ativo: true,
      };
    } else {
      updatedUsers = [
        {
          id: makeUuid(),
          email: targetEmail,
          nome: 'Superadministrador',
          role: 'superadmin',
          ativo: true,
          provider: 'google',
          createdAt: new Date().toISOString(),
        },
        ...updatedUsers,
      ];
    }
  }

  const next: AppStateSnapshot = { ...current, campanha: nextCampanha, users: updatedUsers };
  await appendAudit(false, next, {
    campanhaId: nextCampanha.id,
    entidade: 'campanha',
    entidadeId: nextCampanha.id,
    acao: 'ATUALIZAR_CONFIG',
    resumo: `Configurações atualizadas (Meta: ${formatCurrency(nextCampanha.metaValor)})`,
    actorEmail,
  });
  saveLocalSnapshot(next);
  return next;
}

export async function updateCarne(
  useSupabase: boolean,
  current: AppStateSnapshot,
  carneId: string,
  patch: Partial<Carne>,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  const target = current.carnes.find((c) => c.id === carneId);
  if (!target) throw new Error('Carnê não encontrado.');
  const updated = { ...target, ...patch };

  if (useSupabase && supabase) {
    const { error } = await supabase
      .from('carnes')
      .update({
        contribuinte_nome: updated.contribuinteNome.trim() || null,
        telefone: updated.telefone.trim() || null,
        valor_sugerido: updated.valorSugerido,
        data_entrega: updated.dataEntrega || null,
        status_manual: updated.statusManual.trim() || null,
        observacoes: updated.observacoes.trim() || null,
      })
      .eq('id', carneId);
    if (error) throw new Error(error.message);
    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'carne',
      entidadeId: carneId,
      acao: 'EDITAR_CARNE',
      resumo: `Carnê ${formatCarneNumber(updated.numero)} atualizado (${updated.contribuinteNome || 'Disponível'})`,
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
    entidade: 'carne',
    entidadeId: carneId,
    acao: 'EDITAR_CARNE',
    resumo: `Carnê ${formatCarneNumber(updated.numero)} atualizado (${updated.contribuinteNome || 'Disponível'})`,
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

export async function applyImportedExcel(
  useSupabase: boolean,
  current: AppStateSnapshot,
  payload: ImportedExcelPayload,
  mode: 'merge' | 'replace',
  actorEmail: string,
): Promise<AppStateSnapshot> {
  const maxImportedNumero = Math.max(
    0,
    ...payload.carnesUpdates.map((c) => c.numero),
    ...payload.lancamentos.map((l) => l.numeroCarne),
  );
  const maxExistingNumero = current.carnes.reduce((m, c) => Math.max(m, c.numero), 0);
  if (maxImportedNumero > maxExistingNumero) {
    let remaining = maxImportedNumero - maxExistingNumero;
    while (remaining > 0) {
      const batch = Math.min(200, remaining);
      current = await addExtraCarnesBatch(useSupabase, current, batch, actorEmail);
      remaining -= batch;
    }
  }

  if (useSupabase && supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (mode === 'replace') {
      await supabase.from('lancamentos_carnes').delete().eq('campanha_id', current.campanha.id);
      await supabase.from('ingressos_extra').delete().eq('campanha_id', current.campanha.id);
    }

    if (typeof payload.metaValor === 'number' && payload.metaValor > 0) {
      await supabase
        .from('campanhas')
        .update({ meta_valor: payload.metaValor })
        .eq('id', current.campanha.id);
    }

    const carneIdByNumero = new Map(current.carnes.map((c) => [c.numero, c.id]));

    for (const c of payload.carnesUpdates) {
      const id = carneIdByNumero.get(c.numero);
      if (!id) continue;
      await supabase
        .from('carnes')
        .update({
          contribuinte_nome: c.contribuinteNome.trim() || null,
          telefone: c.telefone.trim() || null,
          valor_sugerido: c.valorSugerido,
          data_entrega: c.dataEntrega || null,
          status_manual: c.statusManual.trim() || null,
          observacoes: c.observacoes.trim() || null,
        })
        .eq('id', id);
    }

    const lancSeenKeys = new Set<string>(
      mode === 'merge'
        ? current.lancamentos.map((l) => `${l.carneId}:${l.numeroParcela}`)
        : [],
    );
    const lancRows = payload.lancamentos
      .map((l) => {
        const carneId = carneIdByNumero.get(l.numeroCarne);
        if (!carneId) return null;
        const pairKey = `${carneId}:${l.numeroParcela}`;
        if (lancSeenKeys.has(pairKey)) {
          throw new Error(
            `Planilha contém mais de um pagamento para o Carnê ${formatCarneNumber(l.numeroCarne)}, Parcela ${String(l.numeroParcela).padStart(2, '0')} (ou ela já está paga no sistema). Remova a duplicidade ou importe no modo "Substituir".`,
          );
        }
        lancSeenKeys.add(pairKey);
        return {
          campanha_id: current.campanha.id,
          carne_id: carneId,
          numero_parcela: l.numeroParcela,
          data_pagamento: l.dataPagamento,
          valor_pago: l.valorPago,
          forma_repasse: l.formaRepasse,
          comprovante_pix_id: l.comprovantePixId.trim() || null,
          recebido_por: l.recebidoPor.trim() || null,
          conferido_tesouraria: l.formaRepasse === 'Pix',
          observacoes: l.observacoes.trim() || null,
          criado_por: user?.id ?? null,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (lancRows.length > 0) {
      const { error } = await supabase.from('lancamentos_carnes').insert(lancRows);
      if (error) throw new Error(error.message);
    }

    const extraRows = payload.extras.map((e) => ({
      campanha_id: current.campanha.id,
      data_entrada: e.dataEntrada,
      origem_canal: e.origemCanal,
      doador_descricao: e.doadorDescricao.trim() || null,
      valor: e.valor,
      forma_repasse: e.formaRepasse,
      recebido_por: e.recebidoPor.trim() || null,
      comprovante_pix_id: e.comprovantePixId.trim() || null,
      conferido_tesouraria: e.formaRepasse === 'Pix',
      observacoes: e.observacoes.trim() || null,
      criado_por: user?.id ?? null,
    }));

    if (extraRows.length > 0) {
      const { error } = await supabase.from('ingressos_extra').insert(extraRows);
      if (error) throw new Error(error.message);
    }

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'importacao',
      entidadeId: current.campanha.id,
      acao: 'IMPORTAR_XLSX',
      resumo: `Importação XLSX (${mode}): ${payload.carnesUpdates.length} carnês, ${lancRows.length} lançamentos, ${extraRows.length} extras`,
      actorEmail,
    });
    return fetchAppState(true);
  }

  // Modo Local
  const base = mode === 'replace' ? createInitialSnapshot() : structuredClone(current);
  if (mode === 'replace') {
    base.campanha = { ...current.campanha };
  }
  if (typeof payload.metaValor === 'number' && payload.metaValor > 0) {
    base.campanha.metaValor = payload.metaValor;
  }

  const carneByNum = new Map(base.carnes.map((c) => [c.numero, c]));
  for (const upd of payload.carnesUpdates) {
    const existing = carneByNum.get(upd.numero);
    if (existing) {
      existing.contribuinteNome = upd.contribuinteNome;
      existing.telefone = upd.telefone;
      existing.valorSugerido = upd.valorSugerido;
      existing.dataEntrega = upd.dataEntrega || existing.dataEntrega;
      existing.statusManual = upd.statusManual;
      existing.observacoes = upd.observacoes || existing.observacoes;
    }
  }

  let seqL = base.lancamentos.reduce((m, l) => Math.max(m, l.codigoSequencial), 0) + 1;
  const lancLocalKeys = new Set<string>(
    mode === 'merge' ? base.lancamentos.map((l) => `${l.carneId}:${l.numeroParcela}`) : [],
  );
  const newLancs: LancamentoCarne[] = [];
  for (const l of payload.lancamentos) {
    const c = carneByNum.get(l.numeroCarne);
    if (!c) continue;
    const pairKey = `${c.id}:${l.numeroParcela}`;
    if (lancLocalKeys.has(pairKey)) {
      throw new Error(
        `Planilha contém mais de um pagamento para o Carnê ${formatCarneNumber(l.numeroCarne)}, Parcela ${String(l.numeroParcela).padStart(2, '0')} (ou ela já está paga no sistema). Remova a duplicidade ou importe no modo "Substituir".`,
      );
    }
    lancLocalKeys.add(pairKey);
    newLancs.push({
      id: makeUuid(),
      campanhaId: base.campanha.id,
      codigoSequencial: seqL++,
      carneId: c.id,
      numeroCarne: l.numeroCarne,
      numeroParcela: l.numeroParcela,
      dataPagamento: l.dataPagamento,
      valorPago: l.valorPago,
      formaRepasse: l.formaRepasse,
      comprovantePixId: l.comprovantePixId,
      comprovantePath: '',
      recebidoPor: l.recebidoPor,
      conferidoTesouraria: l.formaRepasse === 'Pix',
      observacoes: l.observacoes,
      createdAt: new Date().toISOString(),
    });
  }

  let seqE = base.extras.reduce((m, e) => Math.max(m, e.codigoSequencial), 0) + 1;
  const newExtras: IngressoExtra[] = payload.extras.map((e) => ({
    id: makeUuid(),
    campanhaId: base.campanha.id,
    codigoSequencial: seqE++,
    dataEntrada: e.dataEntrada,
    origemCanal: e.origemCanal,
    doadorDescricao: e.doadorDescricao,
    valor: e.valor,
    formaRepasse: e.formaRepasse,
    recebidoPor: e.recebidoPor,
    comprovantePixId: e.comprovantePixId,
    comprovantePath: '',
    conferidoTesouraria: e.formaRepasse === 'Pix',
    observacoes: e.observacoes,
    createdAt: new Date().toISOString(),
  }));

  base.lancamentos = [...newLancs.reverse(), ...base.lancamentos];
  base.extras = [...newExtras.reverse(), ...base.extras];

  await appendAudit(false, base, {
    campanhaId: base.campanha.id,
    entidade: 'importacao',
    entidadeId: base.campanha.id,
    acao: 'IMPORTAR_XLSX',
    resumo: `Importação XLSX (${mode}): ${payload.carnesUpdates.length} carnês, ${newLancs.length} lançamentos, ${newExtras.length} extras`,
    actorEmail,
  });
  saveLocalSnapshot(base);
  return base;
}

// ============================================================================
// Superadmin — Gestão de Usuários, Permissões e Expansão de Carnês
// ============================================================================

export function isEmailSuperadmin(email: string | null | undefined, campanha: Campanha): boolean {
  const normalized = (email ?? '').trim().toLowerCase();
  if (!normalized) return false;
  const configured = (campanha.superadminEmail || configuredSuperadminEmail || '').trim().toLowerCase();
  return Boolean(configured) && normalized === configured;
}

function mapSupabaseUserRow(row: Record<string, unknown>): AppUserProfile {
  const roleRaw = String(row.role ?? 'operador');
  const role: UserRole =
    roleRaw === 'superadmin' || roleRaw === 'leitor' ? roleRaw : 'operador';
  return {
    id: String(row.id),
    email: String(row.email ?? ''),
    nome: String(row.full_name ?? ''),
    role,
    ativo: row.ativo !== false,
    provider: row.provider === 'google' ? 'google' : 'email',
    createdAt: String(row.created_at ?? new Date().toISOString()),
    lastSignInAt: row.last_sign_in_at ? String(row.last_sign_in_at) : undefined,
  };
}

export async function fetchCurrentUserProfile(
  useSupabase: boolean,
  campanha: Campanha,
  userId: string,
  email: string,
  nomeFallback?: string,
  provider: 'google' | 'email' = 'email',
): Promise<AppUserProfile> {
  const normalizedEmail = email.trim().toLowerCase();
  const matchesSuperEmail = isEmailSuperadmin(normalizedEmail, campanha);

  if (useSupabase && supabase && userId) {
    const { data } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (data) {
      const mapped = mapSupabaseUserRow(data as Record<string, unknown>);
      if (matchesSuperEmail && (mapped.role !== 'superadmin' || !mapped.ativo)) {
        return { ...mapped, role: 'superadmin', ativo: true };
      }
      return mapped;
    }
  }

  return {
    id: userId || 'local-session',
    email: normalizedEmail,
    nome: nomeFallback?.trim() || normalizedEmail.split('@')[0] || 'Tesouraria',
    role: matchesSuperEmail ? 'superadmin' : 'operador',
    ativo: true,
    provider,
    createdAt: new Date().toISOString(),
  };
}

export async function fetchManagedUsers(
  useSupabase: boolean,
  current: AppStateSnapshot,
): Promise<AppUserProfile[]> {
  if (!useSupabase || !supabase) {
    return [...(current.users ?? [])].sort((a, b) => {
      if (a.role === 'superadmin' && b.role !== 'superadmin') return -1;
      if (b.role === 'superadmin' && a.role !== 'superadmin') return 1;
      return a.email.localeCompare(b.email);
    });
  }

  try {
    const { data, error } = await supabase.functions.invoke<{
      users?: Record<string, unknown>[];
      error?: string;
    }>('admin-users', {
      body: { action: 'list_users' },
    });
    if (!error && data && Array.isArray(data.users)) {
      return data.users.map(mapSupabaseUserRow);
    }
  } catch {
    // Fallback para consulta direta na tabela user_profiles caso a Edge Function ainda não esteja implantada
  }

  const { data, error } = await supabase
    .from('user_profiles')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    if (/does not exist/i.test(error.message)) {
      return [];
    }
    throw new Error(error.message);
  }
  return (data ?? []).map((r) => mapSupabaseUserRow(r as Record<string, unknown>));
}

export interface CreateManagedUserInput {
  email: string;
  password: string;
  nome: string;
  role: UserRole;
}

export async function createManagedUser(
  useSupabase: boolean,
  current: AppStateSnapshot,
  input: CreateManagedUserInput,
  actorEmail: string,
): Promise<{ user: AppUserProfile; snapshot: AppStateSnapshot }> {
  const email = input.email.trim().toLowerCase();
  const nome = input.nome.trim() || email.split('@')[0];

  if (!email || !email.includes('@')) {
    throw new Error('Informe um e-mail válido para o novo usuário.');
  }
  if (input.password.length < 6) {
    throw new Error('A senha inicial deve ter no mínimo 6 caracteres.');
  }

  if (useSupabase && supabase) {
    const { data, error } = await supabase.functions.invoke<{
      user?: Record<string, unknown>;
      error?: string;
    }>('admin-users', {
      body: {
        action: 'create_user',
        email,
        password: input.password,
        nome,
        role: input.role,
      },
    });

    if (error || data?.error || !data?.user) {
      throw new Error(
        data?.error ||
          error?.message ||
          'Para criar usuários diretamente pelo painel, implante a Edge Function admin-users no Supabase (veja SUPABASE_SETUP.md) ou peça ao colaborador para usar "Entrar com Google".',
      );
    }

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'usuario',
      entidadeId: String(data.user.id ?? ''),
      acao: 'CRIAR_USUARIO',
      resumo: `Usuário criado: ${email} (${input.role})`,
      actorEmail,
    });
    return { user: mapSupabaseUserRow(data.user), snapshot: current };
  }

  const existingUsers = current.users ?? [];
  if (existingUsers.some((u) => u.email.toLowerCase() === email)) {
    throw new Error('Já existe um usuário cadastrado com este e-mail.');
  }

  const created: AppUserProfile = {
    id: makeUuid(),
    email,
    nome,
    role: input.role,
    ativo: true,
    provider: 'email',
    localPassword: input.password,
    createdAt: new Date().toISOString(),
  };

  const next: AppStateSnapshot = {
    ...current,
    users: [...existingUsers, created],
  };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    entidade: 'usuario',
    entidadeId: created.id,
    acao: 'CRIAR_USUARIO',
    resumo: `Usuário criado: ${email} (${input.role})`,
    actorEmail,
  });
  saveLocalSnapshot(next);
  return { user: created, snapshot: next };
}

export async function resetManagedUserPassword(
  useSupabase: boolean,
  current: AppStateSnapshot,
  input: { userId: string; email: string; newPassword?: string; mode: 'direct' | 'email_link' },
  actorEmail: string,
): Promise<{ message: string; snapshot: AppStateSnapshot }> {
  const targetEmail = input.email.trim().toLowerCase();

  if (input.mode === 'email_link') {
    if (useSupabase && supabase) {
      const { error } = await supabase.auth.resetPasswordForEmail(targetEmail, {
        redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      });
      if (error) throw new Error(error.message);
      await appendAudit(true, current, {
        campanhaId: current.campanha.id,
        entidade: 'usuario',
        entidadeId: input.userId,
        acao: 'ENVIAR_LINK_SENHA',
        resumo: `Link de redefinição enviado para ${targetEmail}`,
        actorEmail,
      });
      return {
        message: `Link oficial de redefinição enviado para ${targetEmail}.`,
        snapshot: current,
      };
    }

    const next = structuredClone(current);
    await appendAudit(false, next, {
      campanhaId: current.campanha.id,
      entidade: 'usuario',
      entidadeId: input.userId,
      acao: 'ENVIAR_LINK_SENHA',
      resumo: `Simulação (Modo Local): link de redefinição para ${targetEmail}`,
      actorEmail,
    });
    saveLocalSnapshot(next);
    return {
      message: `Modo Local: e-mail de redefinição registrado para ${targetEmail}.`,
      snapshot: next,
    };
  }

  const newPassword = (input.newPassword ?? '').trim();
  if (newPassword.length < 6) {
    throw new Error('A nova senha deve ter no mínimo 6 caracteres.');
  }

  if (useSupabase && supabase) {
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>(
      'admin-users',
      {
        body: {
          action: 'reset_password',
          userId: input.userId,
          newPassword,
        },
      },
    );
    if (error || data?.error) {
      throw new Error(
        data?.error ||
          error?.message ||
          'Para redefinir senhas diretamente pelo painel, implante a Edge Function admin-users ou use o botão "Enviar link por e-mail".',
      );
    }
    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'usuario',
      entidadeId: input.userId,
      acao: 'RESETAR_SENHA',
      resumo: `Senha redefinida diretamente pelo Superadmin para ${targetEmail}`,
      actorEmail,
    });
    return {
      message: `Senha de ${targetEmail} atualizada com sucesso.`,
      snapshot: current,
    };
  }

  const next: AppStateSnapshot = {
    ...current,
    users: (current.users ?? []).map((u) =>
      u.id === input.userId ? { ...u, localPassword: newPassword } : u,
    ),
  };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    entidade: 'usuario',
    entidadeId: input.userId,
    acao: 'RESETAR_SENHA',
    resumo: `Senha redefinida (Modo Local) para ${targetEmail}`,
    actorEmail,
  });
  saveLocalSnapshot(next);
  return {
    message: `Senha de ${targetEmail} atualizada no Modo Local.`,
    snapshot: next,
  };
}

export async function updateManagedUser(
  useSupabase: boolean,
  current: AppStateSnapshot,
  input: { userId: string; nome?: string; role?: UserRole; ativo?: boolean },
  actorEmail: string,
): Promise<{ user: AppUserProfile; snapshot: AppStateSnapshot }> {
  if (useSupabase && supabase) {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (input.nome !== undefined) patch.full_name = input.nome.trim();
    if (input.role !== undefined) patch.role = input.role;
    if (input.ativo !== undefined) patch.ativo = input.ativo;

    const { data, error } = await supabase
      .from('user_profiles')
      .update(patch)
      .eq('id', input.userId)
      .select('*')
      .single();

    if (error) {
      // Tenta via Edge Function se disponível
      const { data: fnData, error: fnErr } = await supabase.functions.invoke<{
        user?: Record<string, unknown>;
        error?: string;
      }>('admin-users', {
        body: { action: 'update_user', ...input },
      });
      if (fnErr || fnData?.error || !fnData?.user) {
        throw new Error(fnData?.error ?? error.message);
      }
      await appendAudit(true, current, {
        campanhaId: current.campanha.id,
        entidade: 'usuario',
        entidadeId: input.userId,
        acao: 'ATUALIZAR_USUARIO',
        resumo: `Perfil atualizado para ${String(fnData.user.email ?? '')}`,
        actorEmail,
      });
      return { user: mapSupabaseUserRow(fnData.user), snapshot: current };
    }

    const mapped = mapSupabaseUserRow(data as Record<string, unknown>);
    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'usuario',
      entidadeId: input.userId,
      acao: 'ATUALIZAR_USUARIO',
      resumo: `Permissão/status atualizado: ${mapped.email} (${mapped.role}, ${mapped.ativo ? 'Ativo' : 'Bloqueado'})`,
      actorEmail,
    });
    return { user: mapped, snapshot: current };
  }

  let updatedUser: AppUserProfile | undefined;
  const nextUsers = (current.users ?? []).map((u) => {
    if (u.id !== input.userId) return u;
    updatedUser = {
      ...u,
      nome: input.nome !== undefined ? input.nome.trim() : u.nome,
      role: input.role !== undefined ? input.role : u.role,
      ativo: input.ativo !== undefined ? input.ativo : u.ativo,
    };
    return updatedUser;
  });

  if (!updatedUser) throw new Error('Usuário não encontrado.');

  const next: AppStateSnapshot = { ...current, users: nextUsers };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    entidade: 'usuario',
    entidadeId: input.userId,
    acao: 'ATUALIZAR_USUARIO',
    resumo: `Permissão/status atualizado: ${updatedUser.email} (${updatedUser.role}, ${updatedUser.ativo ? 'Ativo' : 'Bloqueado'})`,
    actorEmail,
  });
  saveLocalSnapshot(next);
  return { user: updatedUser, snapshot: next };
}

export async function deleteManagedUser(
  useSupabase: boolean,
  current: AppStateSnapshot,
  input: { userId: string; email: string },
  actorEmail: string,
): Promise<{ message: string; snapshot: AppStateSnapshot }> {
  const targetEmail = input.email.trim().toLowerCase();
  if (!input.userId) {
    throw new Error('Usuário inválido para exclusão.');
  }
  if (targetEmail && targetEmail === actorEmail.trim().toLowerCase()) {
    throw new Error('Você não pode excluir a própria conta conectada.');
  }
  if (isEmailSuperadmin(targetEmail, current.campanha)) {
    throw new Error('Não é permitido excluir o e-mail principal do Superadministrador.');
  }

  if (useSupabase && supabase) {
    const { data, error } = await supabase.functions.invoke<{
      ok?: boolean;
      error?: string;
    }>('admin-users', {
      body: { action: 'delete_user', userId: input.userId },
    });

    if (error || data?.error || !data?.ok) {
      throw new Error(
        data?.error ||
          error?.message ||
          'Não foi possível excluir a conta no Supabase. Confira se a Edge Function admin-users está atualizada.',
      );
    }

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'usuario',
      entidadeId: input.userId,
      acao: 'EXCLUIR_USUARIO',
      resumo: `Conta excluída pelo Superadmin: ${targetEmail || input.userId}`,
      actorEmail,
    });

    return {
      message: `Conta ${targetEmail || 'selecionada'} excluída permanentemente.`,
      snapshot: current,
    };
  }

  const nextUsers = (current.users ?? []).filter((u) => u.id !== input.userId);
  if (nextUsers.length === (current.users ?? []).length) {
    throw new Error('Usuário não encontrado no armazenamento local.');
  }

  const next: AppStateSnapshot = { ...current, users: nextUsers };
  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    entidade: 'usuario',
    entidadeId: input.userId,
    acao: 'EXCLUIR_USUARIO',
    resumo: `Conta excluída (Modo Local): ${targetEmail || input.userId}`,
    actorEmail,
  });
  saveLocalSnapshot(next);
  return {
    message: `Conta ${targetEmail || 'selecionada'} excluída do sistema.`,
    snapshot: next,
  };
}

export async function addExtraCarnesBatch(
  useSupabase: boolean,
  current: AppStateSnapshot,
  quantidadeAdicionar: number,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  if (quantidadeAdicionar <= 0 || quantidadeAdicionar > 200) {
    throw new Error('Informe uma quantidade entre 1 e 200 novos carnês.');
  }
  const maxNum = current.carnes.reduce((m, c) => Math.max(m, c.numero), 0);
  const novoTotal = maxNum + quantidadeAdicionar;

  if (useSupabase && supabase) {
    const novosRows = Array.from({ length: quantidadeAdicionar }, (_, i) => ({
      campanha_id: current.campanha.id,
      numero: maxNum + i + 1,
    }));
    const { error: insErr } = await supabase.from('carnes').insert(novosRows);
    if (insErr) throw new Error(insErr.message);

    const { error: campErr } = await supabase
      .from('campanhas')
      .update({ qtd_carnes: novoTotal })
      .eq('id', current.campanha.id);
    if (campErr) throw new Error(campErr.message);

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      entidade: 'campanha',
      entidadeId: current.campanha.id,
      acao: 'EXPANDIR_CARNES',
      resumo: `Lote expandido com +${quantidadeAdicionar} carnês (${formatCarneNumber(maxNum + 1)} a ${formatCarneNumber(novoTotal)})`,
      actorEmail,
    });
    return fetchAppState(true);
  }

  const novosCarnes: Carne[] = Array.from({ length: quantidadeAdicionar }, (_, i) => {
    const numero = maxNum + i + 1;
    return {
      id: `carne-${formatCarneNumber(numero)}`,
      campanhaId: current.campanha.id,
      numero,
      contribuinteNome: '',
      telefone: '',
      valorSugerido: null,
      dataEntrega: '',
      statusManual: '',
      observacoes: '',
    };
  });

  const next: AppStateSnapshot = {
    ...current,
    campanha: { ...current.campanha, qtdCarnes: novoTotal },
    carnes: [...current.carnes, ...novosCarnes],
  };

  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    entidade: 'campanha',
    entidadeId: current.campanha.id,
    acao: 'EXPANDIR_CARNES',
    resumo: `Lote expandido com +${quantidadeAdicionar} carnês (${formatCarneNumber(maxNum + 1)} a ${formatCarneNumber(novoTotal)})`,
    actorEmail,
  });
  saveLocalSnapshot(next);
  return next;
}

export async function fetchDatabaseUsageStats(
  useSupabase: boolean,
  current: AppStateSnapshot,
): Promise<DatabaseUsageStats> {
  if (useSupabase && supabase) {
    const { data, error } = await supabase.rpc('get_database_usage_stats');
    if (error) {
      throw new Error(
        error.message || 'Não foi possível consultar o consumo do banco de dados.',
      );
    }
    const raw = (data ?? {}) as Record<string, unknown>;
    const dbRaw = (raw.database ?? {}) as Record<string, unknown>;
    const stRaw = (raw.storage ?? {}) as Record<string, unknown>;
    const breakdownRaw = Array.isArray(raw.breakdown)
      ? (raw.breakdown as Array<Record<string, unknown>>)
      : [];
    const tablesRaw = Array.isArray(raw.tables)
      ? (raw.tables as Array<Record<string, unknown>>)
      : [];

    const dbUsed = Number(dbRaw.usedBytes ?? 0);
    const dbQuota = Math.max(1, Number(dbRaw.quotaBytes ?? 524288000));
    const stUsed = Number(stRaw.usedBytes ?? 0);
    const stQuota = Math.max(1, Number(stRaw.quotaBytes ?? 1073741824));

    return {
      measuredAt: String(raw.measuredAt ?? new Date().toISOString()),
      isLocalEstimate: false,
      database: {
        usedBytes: dbUsed,
        quotaBytes: dbQuota,
        freeBytes: Number(dbRaw.freeBytes ?? Math.max(0, dbQuota - dbUsed)),
        percentUsed: Number(dbRaw.percentUsed ?? (dbUsed / dbQuota) * 100),
        percentFree: Number(dbRaw.percentFree ?? Math.max(0, 100 - (dbUsed / dbQuota) * 100)),
        appTablesBytes: Number(dbRaw.appTablesBytes ?? 0),
        systemOverheadBytes: Number(dbRaw.systemOverheadBytes ?? 0),
      },
      storage: {
        usedBytes: stUsed,
        quotaBytes: stQuota,
        freeBytes: Number(stRaw.freeBytes ?? Math.max(0, stQuota - stUsed)),
        percentUsed: Number(stRaw.percentUsed ?? (stUsed / stQuota) * 100),
        percentFree: Number(stRaw.percentFree ?? Math.max(0, 100 - (stUsed / stQuota) * 100)),
        totalObjects: Number(stRaw.totalObjects ?? 0),
        imageBytes: Number(stRaw.imageBytes ?? 0),
        imageCount: Number(stRaw.imageCount ?? 0),
        pdfBytes: Number(stRaw.pdfBytes ?? 0),
        pdfCount: Number(stRaw.pdfCount ?? 0),
        otherBytes: Number(stRaw.otherBytes ?? 0),
        otherCount: Number(stRaw.otherCount ?? 0),
      },
      breakdown: breakdownRaw.map((b) => ({
        id: String(b.id ?? ''),
        label: String(b.label ?? ''),
        location: String(b.location ?? ''),
        bytes: Number(b.bytes ?? 0),
        count: Number(b.count ?? 0),
        description: String(b.description ?? ''),
      })),
      tables: tablesRaw.map((t) => ({
        tableName: String(t.tableName ?? ''),
        label: String(t.label ?? ''),
        rowCount: Number(t.rowCount ?? 0),
        dataBytes: Number(t.dataBytes ?? 0),
        indexBytes: Number(t.indexBytes ?? 0),
        totalBytes: Number(t.totalBytes ?? 0),
      })),
    };
  }

  // Modo Local: calcula bytes aproximados do JSON salvo no navegador (limite típico 5 MB do localStorage)
  const encoder = new TextEncoder();
  const strBytes = (val: unknown) => encoder.encode(String(val ?? '')).length;
  const sumObjBytes = (arr: unknown[]) => encoder.encode(JSON.stringify(arr)).length;

  const textBytes =
    current.carnes.reduce(
      (s, c) =>
        s +
        strBytes(c.contribuinteNome) +
        strBytes(c.telefone) +
        strBytes(c.statusManual) +
        strBytes(c.observacoes),
      0,
    ) +
    current.lancamentos.reduce(
      (s, l) =>
        s +
        strBytes(l.formaRepasse) +
        strBytes(l.comprovantePixId) +
        strBytes(l.recebidoPor) +
        strBytes(l.observacoes),
      0,
    ) +
    current.extras.reduce(
      (s, e) =>
        s +
        strBytes(e.origemCanal) +
        strBytes(e.doadorDescricao) +
        strBytes(e.recebidoPor) +
        strBytes(e.observacoes),
      0,
    ) +
    current.despesas.reduce(
      (s, d) =>
        s +
        strBytes(d.categoria) +
        strBytes(d.descricao) +
        strBytes(d.fornecedor) +
        strBytes(d.observacoes),
      0,
    ) +
    (current.users ?? []).reduce(
      (s, u) => s + strBytes(u.email) + strBytes(u.nome) + strBytes(u.role),
      0,
    );

  const carnesBytes = sumObjBytes(current.carnes);
  const lancBytes = sumObjBytes(current.lancamentos);
  const extraBytes = sumObjBytes(current.extras);
  const despBytes = sumObjBytes(current.despesas);
  const auditBytes = sumObjBytes(current.auditLogs);
  const usersBytes = sumObjBytes(current.users ?? []);
  const campBytes = encoder.encode(JSON.stringify(current.campanha)).length;

  const usedBytes = carnesBytes + lancBytes + extraBytes + despBytes + auditBytes + usersBytes + campBytes;
  const structBytes = Math.max(0, usedBytes - textBytes - auditBytes);
  const localQuota = 5 * 1024 * 1024; // 5 MB estimado de localStorage

  return {
    measuredAt: new Date().toISOString(),
    isLocalEstimate: true,
    database: {
      usedBytes,
      quotaBytes: localQuota,
      freeBytes: Math.max(0, localQuota - usedBytes),
      percentUsed: Number(((usedBytes / localQuota) * 100).toFixed(2)),
      percentFree: Number(Math.max(0, 100 - (usedBytes / localQuota) * 100).toFixed(2)),
      appTablesBytes: usedBytes,
      systemOverheadBytes: 0,
    },
    storage: {
      usedBytes: 0,
      quotaBytes: 1073741824,
      freeBytes: 1073741824,
      percentUsed: 0,
      percentFree: 100,
      totalObjects: 0,
      imageBytes: 0,
      imageCount: 0,
      pdfBytes: 0,
      pdfCount: 0,
      otherBytes: 0,
      otherCount: 0,
    },
    breakdown: [
      {
        id: 'images',
        label: 'Imagens e Fotos de Comprovantes',
        location: 'Storage de Arquivos',
        bytes: 0,
        count: 0,
        description: 'No Modo Local os comprovantes não são enviados ao Storage da nuvem.',
      },
      {
        id: 'text_data',
        label: 'Textos Cadastrais e Descrições',
        location: 'Armazenamento Local',
        bytes: textBytes,
        count: current.carnes.length + current.lancamentos.length + current.extras.length,
        description: 'Nomes, telefones, observações, despesas e e-mails de usuários.',
      },
      {
        id: 'numeric_struct',
        label: 'Valores Financeiros, Datas e Chaves JSON',
        location: 'Armazenamento Local',
        bytes: structBytes,
        count: current.carnes.length + current.lancamentos.length,
        description: 'Valores, números, datas e estrutura JSON dos registros.',
      },
      {
        id: 'audit_logs',
        label: 'Histórico de Auditoria (Logs)',
        location: 'Armazenamento Local',
        bytes: auditBytes,
        count: current.auditLogs.length,
        description: 'Registros de alterações salvas no navegador.',
      },
    ],
    tables: [
      { tableName: 'carnes', label: 'Carnês e Contribuintes', rowCount: current.carnes.length, dataBytes: carnesBytes, indexBytes: 0, totalBytes: carnesBytes },
      { tableName: 'lancamentos_carnes', label: 'Pagamentos de Parcelas', rowCount: current.lancamentos.length, dataBytes: lancBytes, indexBytes: 0, totalBytes: lancBytes },
      { tableName: 'ingressos_extra', label: 'Entradas Extra-Carnê', rowCount: current.extras.length, dataBytes: extraBytes, indexBytes: 0, totalBytes: extraBytes },
      { tableName: 'despesas_obra', label: 'Despesas da Obra', rowCount: current.despesas.length, dataBytes: despBytes, indexBytes: 0, totalBytes: despBytes },
      { tableName: 'audit_logs', label: 'Logs de Auditoria', rowCount: current.auditLogs.length, dataBytes: auditBytes, indexBytes: 0, totalBytes: auditBytes },
      { tableName: 'user_profiles', label: 'Perfis e Permissões', rowCount: (current.users ?? []).length, dataBytes: usersBytes, indexBytes: 0, totalBytes: usersBytes },
      { tableName: 'campanhas', label: 'Configurações da Campanha', rowCount: 1, dataBytes: campBytes, indexBytes: 0, totalBytes: campBytes },
    ],
  };
}

