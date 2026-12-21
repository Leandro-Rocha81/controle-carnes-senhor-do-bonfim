import {
  AppStateSnapshot,
  AuditLog,
  CanalExtra,
  CategoriaDespesa,
  FormaPagamentoDespesa,
  FormaRepasse,
} from '../../types/domain';
import { supabase } from '../supabaseClient';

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

export function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function uploadComprovanteIfNeeded(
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

export async function appendAudit(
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

