import { AppStateSnapshot } from '../types/domain';
import { todayISO } from './formatters';

export const FULL_BACKUP_FORMAT = 'santuario-bonfim-backup-integral-v1';
const MIRROR_STORAGE_KEY = 'santuario_cloud_mirror_v1';
const LAST_BACKUP_KEY = 'santuario_last_full_backup_at';

export interface FullBackupCounts {
  carnes: number;
  telefones: number;
  lancamentos: number;
  extras: number;
  excedentes: number;
  conciliacoes: number;
  despesas: number;
  sugestoes: number;
  auditLogs: number;
}

export interface FullBackupEnvelope {
  format: typeof FULL_BACKUP_FORMAT;
  exportedAt: string;
  campanhaNome: string;
  paroquiaNome: string;
  counts: FullBackupCounts;
  sha256: string;
  data: AppStateSnapshot;
}

export interface ParsedFullBackup {
  envelope: FullBackupEnvelope;
  counts: FullBackupCounts;
  snapshot: AppStateSnapshot;
}

function sanitizeSnapshotForBackup(snapshot: AppStateSnapshot): AppStateSnapshot {
  return {
    campanha: snapshot.campanha,
    carnes: snapshot.carnes ?? [],
    lancamentos: snapshot.lancamentos ?? [],
    extras: snapshot.extras ?? [],
    excedentes: snapshot.excedentes ?? [],
    conciliacoes: snapshot.conciliacoes ?? [],
    despesas: snapshot.despesas ?? [],
    sugestoes: snapshot.sugestoes ?? [],
    auditLogs: snapshot.auditLogs ?? [],
    users: (snapshot.users ?? []).map(({ localPassword: _omit, ...rest }) => rest),
  };
}

export function computeBackupCounts(snapshot: AppStateSnapshot): FullBackupCounts {
  const telefones = (snapshot.carnes ?? []).reduce(
    (sum, c) => sum + (Array.isArray(c.telefones) ? c.telefones.length : c.telefone ? 1 : 0),
    0,
  );
  return {
    carnes: (snapshot.carnes ?? []).length,
    telefones,
    lancamentos: (snapshot.lancamentos ?? []).length,
    extras: (snapshot.extras ?? []).length,
    excedentes: (snapshot.excedentes ?? []).length,
    conciliacoes: (snapshot.conciliacoes ?? []).length,
    despesas: (snapshot.despesas ?? []).length,
    sugestoes: (snapshot.sugestoes ?? []).length,
    auditLogs: (snapshot.auditLogs ?? []).length,
  };
}

async function computeSha256Hex(text: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Navegador sem suporte a crypto.subtle para calcular SHA-256.');
  }
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function buildFullSystemBackupEnvelope(
  snapshot: AppStateSnapshot,
): Promise<FullBackupEnvelope> {
  const cleanData = sanitizeSnapshotForBackup(snapshot);
  const canonicalJson = JSON.stringify(cleanData);
  const sha256 = await computeSha256Hex(canonicalJson);
  return {
    format: FULL_BACKUP_FORMAT,
    exportedAt: new Date().toISOString(),
    campanhaNome: cleanData.campanha.nome,
    paroquiaNome: cleanData.campanha.paroquiaNome,
    counts: computeBackupCounts(cleanData),
    sha256,
    data: cleanData,
  };
}

export function triggerDownloadJsonFile(filename: string, jsonText: string): void {
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function exportFullSystemBackupJson(
  snapshot: AppStateSnapshot,
): Promise<{ filename: string; counts: FullBackupCounts; sha256: string; exportedAt: string }> {
  const envelope = await buildFullSystemBackupEnvelope(snapshot);
  const filename = `Backup_Integral_Santuario_Bonfim_${todayISO()}.json`;
  triggerDownloadJsonFile(filename, JSON.stringify(envelope, null, 2));
  try {
    window.localStorage.setItem(LAST_BACKUP_KEY, envelope.exportedAt);
  } catch {
    // Ignora falha de quota em modo privado
  }
  return {
    filename,
    counts: envelope.counts,
    sha256: envelope.sha256,
    exportedAt: envelope.exportedAt,
  };
}

export function getLastFullBackupAt(): string | null {
  try {
    return window.localStorage.getItem(LAST_BACKUP_KEY);
  } catch {
    return null;
  }
}

export async function parseFullSystemBackupJson(
  rawText: string,
): Promise<ParsedFullBackup> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('O arquivo selecionado não é um JSON válido.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Estrutura de backup inválida.');
  }

  const envelope = parsed as Partial<FullBackupEnvelope>;
  if (envelope.format !== FULL_BACKUP_FORMAT) {
    throw new Error(
      `Formato incompatível. Selecione um arquivo gerado por este sistema (${FULL_BACKUP_FORMAT}).`,
    );
  }

  if (!envelope.data || typeof envelope.data !== 'object') {
    throw new Error('Arquivo de backup sem o bloco de dados "data".');
  }

  const d = envelope.data as Partial<AppStateSnapshot>;
  const requiredArrays: Array<keyof AppStateSnapshot> = [
    'carnes',
    'lancamentos',
    'extras',
    'excedentes',
    'conciliacoes',
    'despesas',
    'sugestoes',
    'auditLogs',
  ];

  if (!d.campanha || typeof d.campanha !== 'object') {
    throw new Error('Backup inválido: configurações da campanha ausentes.');
  }

  for (const key of requiredArrays) {
    if (!Array.isArray(d[key])) {
      throw new Error(`Backup inválido: coleção obrigatória "${String(key)}" ausente ou corrompida.`);
    }
  }

  if (typeof envelope.sha256 !== 'string' || !envelope.sha256.trim()) {
    throw new Error('Backup inválido: assinatura de integridade SHA-256 ausente.');
  }

  const cleanData = sanitizeSnapshotForBackup(d as AppStateSnapshot);
  const recomputedHash = await computeSha256Hex(JSON.stringify(cleanData));
  if (recomputedHash !== envelope.sha256) {
    throw new Error(
      'Falha na verificação de integridade (SHA-256 divergente). O arquivo pode estar alterado ou corrompido.',
    );
  }

  const counts = computeBackupCounts(cleanData);
  return {
    envelope: {
      format: FULL_BACKUP_FORMAT,
      exportedAt: String(envelope.exportedAt ?? ''),
      campanhaNome: String(envelope.campanhaNome ?? cleanData.campanha.nome),
      paroquiaNome: String(envelope.paroquiaNome ?? cleanData.campanha.paroquiaNome),
      counts,
      sha256: envelope.sha256,
      data: cleanData,
    },
    counts,
    snapshot: cleanData,
  };
}

export interface CloudEmergencyMirror {
  savedAt: string;
  counts: FullBackupCounts;
  snapshot: AppStateSnapshot;
}

export function saveCloudEmergencyMirror(snapshot: AppStateSnapshot): void {
  try {
    const cleanData = sanitizeSnapshotForBackup(snapshot);
    const mirror: CloudEmergencyMirror = {
      savedAt: new Date().toISOString(),
      counts: computeBackupCounts(cleanData),
      snapshot: cleanData,
    };
    window.localStorage.setItem(MIRROR_STORAGE_KEY, JSON.stringify(mirror));
  } catch {
    // Ignora limite de quota do localStorage sem interromper o uso do sistema
  }
}

export function loadCloudEmergencyMirror(): CloudEmergencyMirror | null {
  try {
    const raw = window.localStorage.getItem(MIRROR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CloudEmergencyMirror>;
    if (!parsed?.snapshot || !parsed.savedAt || !parsed.counts) return null;
    return parsed as CloudEmergencyMirror;
  } catch {
    return null;
  }
}

export function isSupabasePausedOrUnreachableError(message?: string | null): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('err_name_not_resolved') ||
    lower.includes('project is paused') ||
    lower.includes('paused') ||
    lower.includes('inactive') ||
    lower.includes('540') ||
    lower.includes('503') ||
    lower.includes('unreachable') ||
    lower.includes('timeout')
  );
}
