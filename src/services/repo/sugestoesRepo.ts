import {
  AppStateSnapshot,
  CategoriaSugestao,
  StatusSugestao,
  SugestaoMelhoria,
} from '../../types/domain';
import { saveLocalSnapshot } from '../localStore';
import { supabase } from '../supabaseClient';
import { fetchAppState } from './campanhaRepo';
import { appendAudit, makeUuid } from './types';

export interface CreateSugestaoInput {
  categoria: CategoriaSugestao;
  titulo: string;
  descricao: string;
}

export interface UpdateSugestaoInput {
  categoria: CategoriaSugestao;
  titulo: string;
  descricao: string;
}

export interface AvaliarSugestaoInput {
  status: StatusSugestao;
  respostaAdmin: string;
}

const STATUS_LABELS: Record<StatusSugestao, string> = {
  pendente: 'Pendente',
  em_analise: 'Em análise',
  aprovada: 'Aprovada para implementar',
  implementada: 'Implementada',
  nao_implementada: 'Não será implementada',
};

function validateSugestaoConteudo(titulo: string, descricao: string) {
  const t = titulo.trim();
  const d = descricao.trim();
  if (t.length < 3) {
    throw new Error('Informe um título com pelo menos 3 caracteres.');
  }
  if (d.length < 5) {
    throw new Error('Descreva a sugestão com pelo menos 5 caracteres.');
  }
  return { titulo: t, descricao: d };
}

export async function createSugestao(
  useSupabase: boolean,
  current: AppStateSnapshot,
  input: CreateSugestaoInput,
  actorEmail: string,
  actorNome: string,
  actorUserId?: string,
): Promise<AppStateSnapshot> {
  const { titulo, descricao } = validateSugestaoConteudo(input.titulo, input.descricao);
  const nome = actorNome.trim() || actorEmail;

  if (useSupabase && supabase) {
    const { data, error } = await supabase
      .from('sugestoes_melhorias')
      .insert({
        campanha_id: current.campanha.id,
        categoria: input.categoria,
        titulo,
        descricao,
        status: 'pendente',
        resposta_admin: '',
        autor_id: actorUserId || null,
        autor_nome: nome,
        autor_email: actorEmail,
      })
      .select('id, codigo_sequencial')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Erro ao enviar sugestão.');
    }

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      modulo: 'Sugestões',
      entidade: 'sugestao_melhoria',
      entidadeId: data.id,
      acao: 'CRIAR_SUGESTAO',
      resumo: `Nova sugestão SUG-${String(data.codigo_sequencial ?? 0).padStart(3, '0')}: "${titulo}"`,
      detalhes: {
        novo: {
          categoria: input.categoria,
          titulo,
          descricao,
          status: 'pendente',
          autorEmail: actorEmail,
        },
      },
      actorEmail,
      actorNome: nome,
    });

    return fetchAppState(true);
  }

  const next = {
    ...current,
    sugestoes: [...(current.sugestoes ?? [])],
    auditLogs: [...current.auditLogs],
  };
  const nextSeq =
    next.sugestoes.reduce((m, s) => Math.max(m, s.codigoSequencial), 0) + 1;
  const now = new Date().toISOString();
  const created: SugestaoMelhoria = {
    id: makeUuid(),
    campanhaId: current.campanha.id,
    codigoSequencial: nextSeq,
    categoria: input.categoria,
    titulo,
    descricao,
    status: 'pendente',
    respostaAdmin: '',
    autorId: actorUserId || null,
    autorNome: nome,
    autorEmail: actorEmail,
    avaliadoPor: '',
    avaliadoEm: '',
    createdAt: now,
    updatedAt: now,
  };
  next.sugestoes.unshift(created);

  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    modulo: 'Sugestões',
    entidade: 'sugestao_melhoria',
    entidadeId: created.id,
    acao: 'CRIAR_SUGESTAO',
    resumo: `Nova sugestão SUG-${String(nextSeq).padStart(3, '0')}: "${titulo}"`,
    detalhes: {
      novo: {
        categoria: input.categoria,
        titulo,
        descricao,
        status: 'pendente',
        autorEmail: actorEmail,
      },
    },
    actorEmail,
    actorNome: nome,
  });

  saveLocalSnapshot(next);
  return next;
}

export async function updateSugestaoConteudo(
  useSupabase: boolean,
  current: AppStateSnapshot,
  sugestaoId: string,
  input: UpdateSugestaoInput,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  const prev = (current.sugestoes ?? []).find((s) => s.id === sugestaoId);
  if (!prev) {
    throw new Error('Sugestão não encontrada.');
  }
  const { titulo, descricao } = validateSugestaoConteudo(input.titulo, input.descricao);
  const now = new Date().toISOString();

  if (useSupabase && supabase) {
    const { error } = await supabase
      .from('sugestoes_melhorias')
      .update({
        categoria: input.categoria,
        titulo,
        descricao,
        updated_at: now,
      })
      .eq('id', sugestaoId);

    if (error) {
      throw new Error(error.message);
    }

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      modulo: 'Sugestões',
      entidade: 'sugestao_melhoria',
      entidadeId: sugestaoId,
      acao: 'EDITAR_SUGESTAO',
      resumo: `Sugestão SUG-${String(prev.codigoSequencial).padStart(3, '0')} editada: "${titulo}"`,
      detalhes: {
        anterior: {
          categoria: prev.categoria,
          titulo: prev.titulo,
          descricao: prev.descricao,
        },
        novo: {
          categoria: input.categoria,
          titulo,
          descricao,
        },
      },
      actorEmail,
    });

    return fetchAppState(true);
  }

  const next = {
    ...current,
    sugestoes: (current.sugestoes ?? []).map((s) =>
      s.id === sugestaoId
        ? {
            ...s,
            categoria: input.categoria,
            titulo,
            descricao,
            updatedAt: now,
          }
        : s,
    ),
    auditLogs: [...current.auditLogs],
  };

  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    modulo: 'Sugestões',
    entidade: 'sugestao_melhoria',
    entidadeId: sugestaoId,
    acao: 'EDITAR_SUGESTAO',
    resumo: `Sugestão SUG-${String(prev.codigoSequencial).padStart(3, '0')} editada: "${titulo}"`,
    detalhes: {
      anterior: {
        categoria: prev.categoria,
        titulo: prev.titulo,
        descricao: prev.descricao,
      },
      novo: {
        categoria: input.categoria,
        titulo,
        descricao,
      },
    },
    actorEmail,
  });

  saveLocalSnapshot(next);
  return next;
}

export async function avaliarSugestaoAdmin(
  useSupabase: boolean,
  current: AppStateSnapshot,
  sugestaoId: string,
  input: AvaliarSugestaoInput,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  const prev = (current.sugestoes ?? []).find((s) => s.id === sugestaoId);
  if (!prev) {
    throw new Error('Sugestão não encontrada.');
  }
  const respostaAdmin = input.respostaAdmin.trim();
  const now = new Date().toISOString();

  if (useSupabase && supabase) {
    const { error } = await supabase
      .from('sugestoes_melhorias')
      .update({
        status: input.status,
        resposta_admin: respostaAdmin,
        avaliado_por: actorEmail,
        avaliado_em: now,
        updated_at: now,
      })
      .eq('id', sugestaoId);

    if (error) {
      throw new Error(error.message);
    }

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      modulo: 'Sugestões',
      entidade: 'sugestao_melhoria',
      entidadeId: sugestaoId,
      acao: 'AVALIAR_SUGESTAO',
      resumo: `Sugestão SUG-${String(prev.codigoSequencial).padStart(3, '0')} marcada como "${STATUS_LABELS[input.status]}"`,
      detalhes: {
        anterior: {
          status: prev.status,
          respostaAdmin: prev.respostaAdmin,
        },
        novo: {
          status: input.status,
          respostaAdmin,
        },
      },
      actorEmail,
    });

    return fetchAppState(true);
  }

  const next = {
    ...current,
    sugestoes: (current.sugestoes ?? []).map((s) =>
      s.id === sugestaoId
        ? {
            ...s,
            status: input.status,
            respostaAdmin,
            avaliadoPor: actorEmail,
            avaliadoEm: now,
            updatedAt: now,
          }
        : s,
    ),
    auditLogs: [...current.auditLogs],
  };

  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    modulo: 'Sugestões',
    entidade: 'sugestao_melhoria',
    entidadeId: sugestaoId,
    acao: 'AVALIAR_SUGESTAO',
    resumo: `Sugestão SUG-${String(prev.codigoSequencial).padStart(3, '0')} marcada como "${STATUS_LABELS[input.status]}"`,
    detalhes: {
      anterior: {
        status: prev.status,
        respostaAdmin: prev.respostaAdmin,
      },
      novo: {
        status: input.status,
        respostaAdmin,
      },
    },
    actorEmail,
  });

  saveLocalSnapshot(next);
  return next;
}

export async function deleteSugestao(
  useSupabase: boolean,
  current: AppStateSnapshot,
  sugestaoId: string,
  actorEmail: string,
): Promise<AppStateSnapshot> {
  const prev = (current.sugestoes ?? []).find((s) => s.id === sugestaoId);
  if (!prev) {
    throw new Error('Sugestão não encontrada.');
  }

  if (useSupabase && supabase) {
    const { error } = await supabase
      .from('sugestoes_melhorias')
      .delete()
      .eq('id', sugestaoId);

    if (error) {
      throw new Error(error.message);
    }

    await appendAudit(true, current, {
      campanhaId: current.campanha.id,
      modulo: 'Sugestões',
      entidade: 'sugestao_melhoria',
      entidadeId: sugestaoId,
      acao: 'EXCLUIR_SUGESTAO',
      resumo: `Sugestão SUG-${String(prev.codigoSequencial).padStart(3, '0')} excluída: "${prev.titulo}"`,
      detalhes: {
        anterior: {
          codigoSequencial: prev.codigoSequencial,
          titulo: prev.titulo,
          categoria: prev.categoria,
          status: prev.status,
          autorEmail: prev.autorEmail,
        },
      },
      actorEmail,
    });

    return fetchAppState(true);
  }

  const next = {
    ...current,
    sugestoes: (current.sugestoes ?? []).filter((s) => s.id !== sugestaoId),
    auditLogs: [...current.auditLogs],
  };

  await appendAudit(false, next, {
    campanhaId: current.campanha.id,
    modulo: 'Sugestões',
    entidade: 'sugestao_melhoria',
    entidadeId: sugestaoId,
    acao: 'EXCLUIR_SUGESTAO',
    resumo: `Sugestão SUG-${String(prev.codigoSequencial).padStart(3, '0')} excluída: "${prev.titulo}"`,
    detalhes: {
      anterior: {
        codigoSequencial: prev.codigoSequencial,
        titulo: prev.titulo,
        categoria: prev.categoria,
        status: prev.status,
        autorEmail: prev.autorEmail,
      },
    },
    actorEmail,
  });

  saveLocalSnapshot(next);
  return next;
}
