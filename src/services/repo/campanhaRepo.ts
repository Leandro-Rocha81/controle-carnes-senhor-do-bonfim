import {
  AppStateSnapshot,
  AuditLog,
  Campanha,
  Carne,
  CarneTelefone,
  CategoriaSugestao,
  ConciliacaoPix,
  DatabaseUsageStats,
  DespesaObra,
  ExcedentePix,
  IngressoExtra,
  LancamentoCarne,
  StatusSugestao,
  SugestaoMelhoria,
} from '../../types/domain';
import {
  createInitialSnapshot,
  loadLocalSnapshot,
  saveLocalSnapshot,
} from '../localStore';
import { configuredSuperadminEmail, supabase } from '../supabaseClient';
import { formatCarneNumber, formatCurrency } from '../../utils/formatters';
import {
  ImportedExcelPayload,
  appendAudit,
  makeUuid,
} from './types';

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

  const [carnesRes, lancRes, extraRes, despRes, excRes, concRes, telRes, sugRes, auditRes] =
    await Promise.all([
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
        .from('excedentes_pix')
        .select('*')
        .eq('campanha_id', campanha.id)
        .order('data_ajuste', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('conciliacoes_pix')
        .select('*')
        .eq('campanha_id', campanha.id)
        .order('data_conciliacao', { ascending: false }),
      supabase
        .from('carne_telefones')
        .select('*')
        .eq('campanha_id', campanha.id)
        .order('is_principal', { ascending: false })
        .order('ordem', { ascending: true }),
      supabase
        .from('sugestoes_melhorias')
        .select('*')
        .eq('campanha_id', campanha.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('audit_logs')
        .select('*')
        .eq('campanha_id', campanha.id)
        .order('created_at', { ascending: false })
        .limit(500),
    ]);

  if (carnesRes.error) throw new Error(carnesRes.error.message);
  if (lancRes.error) throw new Error(lancRes.error.message);
  if (extraRes.error) throw new Error(extraRes.error.message);
  if (despRes.error) throw new Error(despRes.error.message);

  const telefonesByCarne = new Map<string, CarneTelefone[]>();
  if (!telRes.error && Array.isArray(telRes.data)) {
    for (const r of telRes.data) {
      const tel: CarneTelefone = {
        id: r.id,
        campanhaId: r.campanha_id,
        carneId: r.carne_id,
        numero: r.numero,
        rotulo: r.rotulo ?? 'Principal',
        isWhatsapp: r.is_whatsapp !== false,
        isPrincipal: Boolean(r.is_principal),
        ordem: Number(r.ordem ?? 0),
      };
      const list = telefonesByCarne.get(tel.carneId);
      if (list) list.push(tel);
      else telefonesByCarne.set(tel.carneId, [tel]);
    }
  }

  const carneNumeroById = new Map<string, number>();
  const carnes: Carne[] = (carnesRes.data ?? []).map((r) => {
    const numero = Number(r.numero);
    carneNumeroById.set(r.id, numero);
    const linked = telefonesByCarne.get(r.id) ?? [];
    const fallbackTel = (r.telefone ?? '').trim();
    const telefones: CarneTelefone[] =
      linked.length > 0
        ? linked
        : fallbackTel
          ? [
              {
                id: `tel-legacy-${r.id}`,
                campanhaId: r.campanha_id,
                carneId: r.id,
                numero: fallbackTel,
                rotulo: 'Principal',
                isWhatsapp: true,
                isPrincipal: true,
                ordem: 0,
              },
            ]
          : [];
    return {
      id: r.id,
      campanhaId: r.campanha_id,
      numero,
      contribuinteNome: r.contribuinte_nome ?? '',
      telefone: telefones[0]?.numero ?? fallbackTel,
      telefones,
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

  const excedentes: ExcedentePix[] =
    !excRes.error && Array.isArray(excRes.data)
      ? excRes.data.map((r) => ({
          id: r.id,
          campanhaId: r.campanha_id,
          conciliacaoId: r.conciliacao_id ?? null,
          codigoSequencial: Number(r.codigo_sequencial ?? 0),
          dataAjuste: r.data_ajuste,
          tipoAjuste: r.tipo_ajuste,
          valor: Number(r.valor),
          motivo: r.motivo ?? '',
          origem: r.origem ?? 'conciliacao_pdf',
          observacoes: r.observacoes ?? '',
          actorEmail: r.actor_email ?? '',
          createdAt: r.created_at,
        }))
      : [];

  const conciliacoes: ConciliacaoPix[] =
    !concRes.error && Array.isArray(concRes.data)
      ? concRes.data.map((r) => ({
          id: r.id,
          campanhaId: r.campanha_id,
          dataConciliacao: r.data_conciliacao,
          arquivoNome: r.arquivo_nome ?? '',
          periodoExtrato: r.periodo_extrato ?? '',
          valorExtrato: Number(r.valor_extrato),
          valorAnteriorSistema: Number(r.valor_anterior_sistema),
          diferenca: Number(r.diferenca),
          tipoAjuste: r.tipo_ajuste,
          observacoes: r.observacoes ?? '',
          usuarioEmail: r.usuario_email ?? '',
          createdAt: r.created_at,
        }))
      : [];

  const sugestoes: SugestaoMelhoria[] =
    !sugRes.error && Array.isArray(sugRes.data)
      ? sugRes.data.map((r) => ({
          id: r.id,
          campanhaId: r.campanha_id,
          codigoSequencial: Number(r.codigo_sequencial ?? 0),
          categoria: (r.categoria ?? 'Outros') as CategoriaSugestao,
          titulo: r.titulo ?? '',
          descricao: r.descricao ?? '',
          status: (r.status ?? 'pendente') as StatusSugestao,
          respostaAdmin: r.resposta_admin ?? '',
          autorId: r.autor_id ?? null,
          autorNome: r.autor_nome ?? '',
          autorEmail: r.autor_email ?? '',
          avaliadoPor: r.avaliado_por ?? '',
          avaliadoEm: r.avaliado_em ?? '',
          createdAt: r.created_at,
          updatedAt: r.updated_at ?? r.created_at,
        }))
      : [];

  const auditLogs: AuditLog[] =
    !auditRes.error && Array.isArray(auditRes.data)
      ? auditRes.data.map((r) => ({
          id: r.id,
          campanhaId: r.campanha_id,
          modulo: (r.modulo as string | undefined) ?? r.entidade,
          entidade: r.entidade,
          entidadeId: r.entidade_id ?? '',
          acao: r.acao,
          resumo: r.resumo,
          detalhes: (r.detalhes as Record<string, unknown> | null) ?? null,
          actorEmail: r.actor_email ?? '',
          actorNome: (r.actor_nome as string | undefined) ?? '',
          createdAt: r.created_at,
        }))
      : [];

  return {
    campanha,
    carnes,
    lancamentos,
    extras,
    excedentes,
    conciliacoes,
    despesas,
    sugestoes,
    auditLogs,
  };
}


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
    (current.sugestoes ?? []).reduce(
      (s, sug) =>
        s +
        strBytes(sug.categoria) +
        strBytes(sug.titulo) +
        strBytes(sug.descricao) +
        strBytes(sug.respostaAdmin) +
        strBytes(sug.autorNome) +
        strBytes(sug.autorEmail),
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
  const sugBytes = sumObjBytes(current.sugestoes ?? []);
  const auditBytes = sumObjBytes(current.auditLogs);
  const usersBytes = sumObjBytes(current.users ?? []);
  const campBytes = encoder.encode(JSON.stringify(current.campanha)).length;

  const usedBytes =
    carnesBytes + lancBytes + extraBytes + despBytes + sugBytes + auditBytes + usersBytes + campBytes;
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
      { tableName: 'sugestoes_melhorias', label: 'Sugestões de Melhorias', rowCount: (current.sugestoes ?? []).length, dataBytes: sugBytes, indexBytes: 0, totalBytes: sugBytes },
      { tableName: 'audit_logs', label: 'Logs de Auditoria', rowCount: current.auditLogs.length, dataBytes: auditBytes, indexBytes: 0, totalBytes: auditBytes },
      { tableName: 'user_profiles', label: 'Perfis e Permissões', rowCount: (current.users ?? []).length, dataBytes: usersBytes, indexBytes: 0, totalBytes: usersBytes },
      { tableName: 'campanhas', label: 'Configurações da Campanha', rowCount: 1, dataBytes: campBytes, indexBytes: 0, totalBytes: campBytes },
    ],
  };
}

