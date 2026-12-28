import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileJson2,
  FileSpreadsheet,
  History,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  AppStateSnapshot,
  CarneComputado,
  OrigemHeartbeat,
  ResumoGeralComputado,
  SistemaHeartbeat,
} from '../types/domain';
import {
  ImportedExcelPayload,
  fetchRecentHeartbeats,
  triggerManualKeepalivePing,
} from '../services/repository';
import { formatCurrency } from '../utils/formatters';
import {
  ParsedFullBackup,
  exportFullSystemBackupJson,
  getLastFullBackupAt,
  parseFullSystemBackupJson,
} from '../utils/fullBackupIO';
import { ConfirmDialog } from './ConfirmDialog';
import { PageHeader } from './PageHeader';

interface AdministracaoViewProps {
  snapshot: AppStateSnapshot;
  carnesComputados: CarneComputado[];
  resumo: ResumoGeralComputado;
  isSupabaseMode: boolean;
  onImportExcel: (payload: ImportedExcelPayload, mode: 'merge' | 'replace') => Promise<void>;
  onRestoreFullBackup?: (importedSnapshot: AppStateSnapshot) => Promise<void>;
  onLoadDemo: () => void;
  onResetLocal: () => void;
  onNotify?: (msg: string, tone?: 'success' | 'warning' | 'error') => void;
}

const ORIGEM_LABEL: Record<OrigemHeartbeat, string> = {
  vercel_schedule: 'Vercel Schedule (2×/dia)',
  github_actions: 'GitHub Actions (48h)',
  health_api: 'API /api/health',
  painel_admin: 'Teste manual (Admin)',
  cron: 'Rotina agendada',
};

export function AdministracaoView({
  snapshot,
  carnesComputados,
  resumo,
  isSupabaseMode,
  onImportExcel,
  onRestoreFullBackup,
  onLoadDemo,
  onResetLocal,
  onNotify,
}: AdministracaoViewProps) {
  const { auditLogs } = snapshot;

  // Import XLSX preview
  const [importPreview, setImportPreview] = useState<ImportedExcelPayload | null>(null);
  const [importFileName, setImportFileName] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importMsg, setImportMsg] = useState('');
  const [importErr, setImportErr] = useState('');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // Sentinela Anti-Pausa (Custo Zero)
  const [heartbeats, setHeartbeats] = useState<SistemaHeartbeat[]>([]);
  const [loadingHeartbeats, setLoadingHeartbeats] = useState(false);
  const [pinging, setPinging] = useState(false);
  const [pingFeedback, setPingFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  // Cofre de Backup Integral (.json com SHA-256)
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() =>
    getLastFullBackupAt(),
  );
  const [exportingJson, setExportingJson] = useState(false);
  const [jsonBackupPreview, setJsonBackupPreview] = useState<ParsedFullBackup | null>(
    null,
  );
  const [jsonBackupFileName, setJsonBackupFileName] = useState('');
  const [jsonBackupErr, setJsonBackupErr] = useState('');
  const [jsonBackupMsg, setJsonBackupMsg] = useState('');
  const [confirmRestoreJsonOpen, setConfirmRestoreJsonOpen] = useState(false);
  const [restoringJson, setRestoringJson] = useState(false);

  const loadHeartbeats = useCallback(async () => {
    if (!isSupabaseMode) {
      setHeartbeats([]);
      return;
    }
    setLoadingHeartbeats(true);
    try {
      const list = await fetchRecentHeartbeats(true, 8);
      setHeartbeats(list);
    } finally {
      setLoadingHeartbeats(false);
    }
  }, [isSupabaseMode]);

  useEffect(() => {
    void loadHeartbeats();
  }, [loadHeartbeats]);

  const handleTestPing = async () => {
    setPinging(true);
    setPingFeedback(null);
    try {
      const res = await triggerManualKeepalivePing(isSupabaseMode);
      const msg =
        res.message ??
        (res.throttled
          ? 'Banco online e saudável! Ping recente já havia sido registrado.'
          : 'Sinal de vida (heartbeat) gravado no Supabase com sucesso.');
      setPingFeedback({ ok: res.ok, text: msg });
      onNotify?.(msg, res.ok ? 'success' : 'error');
      await loadHeartbeats();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Não foi possível testar o ping anti-pausa.';
      setPingFeedback({ ok: false, text: msg });
      onNotify?.(msg, 'error');
    } finally {
      setPinging(false);
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setImportErr('');
    setImportMsg('');
    if (!file) return;
    try {
      const [{ parseWorkbookImport }, buf] = await Promise.all([
        import('../utils/excelIO'),
        file.arrayBuffer(),
      ]);
      const parsed = parseWorkbookImport(buf, file.name);
      setImportPreview(parsed);
      setImportFileName(file.name);
      onNotify?.(
        `Planilha "${file.name}" validada no layout oficial. Revise o resumo abaixo antes de confirmar.`,
        'success',
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível ler a planilha .xlsx.';
      setImportErr(msg);
      setImportPreview(null);
      setImportFileName('');
      onNotify?.(msg, 'error');
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview) return;
    setImporting(true);
    setImportErr('');
    try {
      await onImportExcel(importPreview, importMode);
      const summary = `Importação concluída: ${importPreview.carnesUpdates.length} carnês, ${importPreview.lancamentos.length} lançamentos e ${importPreview.extras.length} ingressos extra-carnê.`;
      setImportMsg(summary);
      onNotify?.(summary, 'success');
      setImportPreview(null);
      setImportFileName('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha na importação.';
      setImportErr(msg);
      onNotify?.(msg, 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleExportOfficial = async () => {
    setExporting(true);
    try {
      const { exportWorkbook } = await import('../utils/excelIO');
      await exportWorkbook(snapshot, carnesComputados, resumo);
      onNotify?.('Planilha oficial (.xlsx) gerada e baixada com sucesso!', 'success');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Falha ao gerar a planilha Excel oficial.';
      onNotify?.(msg, 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleExportFullJson = async () => {
    setExportingJson(true);
    setJsonBackupErr('');
    try {
      const result = await exportFullSystemBackupJson(snapshot);
      setLastBackupAt(result.exportedAt);
      const msg = `Backup integral salvo (${result.filename}) com assinatura SHA-256 verificável.`;
      setJsonBackupMsg(msg);
      onNotify?.(msg, 'success');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar o backup integral (.json).';
      setJsonBackupErr(msg);
      onNotify?.(msg, 'error');
    } finally {
      setExportingJson(false);
    }
  };

  const handlePickFullJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setJsonBackupErr('');
    setJsonBackupMsg('');
    if (!file) return;
    try {
      const rawText = await file.text();
      const parsed = await parseFullSystemBackupJson(rawText);
      setJsonBackupPreview(parsed);
      setJsonBackupFileName(file.name);
      onNotify?.(
        `Backup "${file.name}" autenticado (SHA-256 íntegro). Revise as contagens antes de restaurar.`,
        'success',
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Falha ao validar o arquivo de backup integral.';
      setJsonBackupErr(msg);
      setJsonBackupPreview(null);
      setJsonBackupFileName('');
      onNotify?.(msg, 'error');
    }
  };

  const handleConfirmRestoreJson = async () => {
    if (!jsonBackupPreview || !onRestoreFullBackup) return;
    setRestoringJson(true);
    setJsonBackupErr('');
    try {
      await onRestoreFullBackup(jsonBackupPreview.snapshot);
      const msg = `Restauração integral concluída: ${jsonBackupPreview.counts.carnes} carnês, ${jsonBackupPreview.counts.lancamentos} lançamentos e ${jsonBackupPreview.counts.extras} extra-carnês sincronizados. Os logs históricos foram preservados.`;
      setJsonBackupMsg(msg);
      setJsonBackupPreview(null);
      setJsonBackupFileName('');
      setConfirmRestoreJsonOpen(false);
      onNotify?.(msg, 'success');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível restaurar o backup integral.';
      setJsonBackupErr(msg);
      onNotify?.(msg, 'error');
    } finally {
      setRestoringJson(false);
    }
  };

  const ultimoHeartbeat = heartbeats[0];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Backup, Saúde e Auditoria"
        title="Planilha Excel Oficial & Supabase"
        badge={
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              isSupabaseMode
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border border-amber-200 bg-[#fdf6dc] text-[#742010]'
            }`}
          >
            {isSupabaseMode ? 'Supabase Conectado' : 'Modo Local'}
          </span>
        }
        subtitle="Proteção anti-pausa custo zero, cofre de backup integral (11 tabelas), planilha oficial v4 e histórico de auditoria"
      />

      {/* Bloco 0: Sentinela Custo Zero — Proteção Anti-Pausa do Supabase Free */}
      <section className="rounded-xl border border-[#eadfd3] bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-base font-semibold text-[#9e321c]">
              <ShieldCheck className="h-5 w-5 text-emerald-700" />
              Sentinela Custo Zero — Proteção Anti-Pausa (R$ 0,00)
            </div>
            <p className="text-xs leading-relaxed text-[#6b4c43]">
              O plano gratuito do Supabase pausa projetos após 7 dias sem consultas ao banco
              (mantendo todos os dados salvos). Para evitar novas pausas sem pagar plano Pro,
              duas sentinelas gratuitas consultam o banco automaticamente.
            </p>
          </div>
          <button
            type="button"
            disabled={pinging}
            onClick={() => void handleTestPing()}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[#9e321c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
          >
            <Activity className="h-4 w-4" />
            {pinging ? 'Testando conexão…' : 'Testar Ping Anti-Pausa Agora'}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-lg border border-[#eadfd3] bg-[#faf6f0] p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#8a6d63]">
              Sentinela 1 (Vercel)
            </div>
            <div className="mt-1 text-sm font-bold text-[#2b1410]">
              Vercel Schedule · 2× ao dia
            </div>
            <div className="mt-0.5 text-[11px] text-[#6b4c43]">
              Função privada às 09:00 e 21:00 (horário da Bahia) — plano Hobby gratuito.
            </div>
          </div>

          <div className="rounded-lg border border-[#eadfd3] bg-[#faf6f0] p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#8a6d63]">
              Sentinela 2 (Redundância)
            </div>
            <div className="mt-1 text-sm font-bold text-[#2b1410]">
              GitHub Actions · A cada 48h
            </div>
            <div className="mt-0.5 text-[11px] text-[#6b4c43]">
              Consulta <code>/api/health</code> sem expor segredos no repositório público.
            </div>
          </div>

          <div className="rounded-lg border border-[#eadfd3] bg-[#faf6f0] p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#8a6d63]">
              Último sinal de vida
            </div>
            <div className="mt-1 tabular-nums text-sm font-bold text-[#2b1410]">
              {!isSupabaseMode
                ? 'Modo Local'
                : ultimoHeartbeat
                  ? new Date(ultimoHeartbeat.registradoEm).toLocaleString('pt-BR')
                  : loadingHeartbeats
                    ? 'Consultando…'
                    : 'Aguardando primeiro ping'}
            </div>
            <div className="mt-0.5 text-[11px] text-[#6b4c43]">
              {!isSupabaseMode
                ? 'Nenhum banco externo ativo.'
                : ultimoHeartbeat
                  ? ORIGEM_LABEL[ultimoHeartbeat.origem] ?? ultimoHeartbeat.origem
                  : 'Clique em "Testar Ping" acima para validar.'}
            </div>
          </div>
        </div>

        {pingFeedback && (
          <div
            role="status"
            className={`mt-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
              pingFeedback.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {pingFeedback.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{pingFeedback.text}</span>
          </div>
        )}

        {isSupabaseMode && heartbeats.length > 0 && (
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[#6b4c43]">
              <span>Histórico recente de heartbeats (últimos 30 mantidos no banco)</span>
              <button
                type="button"
                onClick={() => void loadHeartbeats()}
                className="inline-flex items-center gap-1 text-[#9e321c] hover:underline"
              >
                <RefreshCw className="h-3 w-3" />
                Atualizar
              </button>
            </div>
            <div className="max-h-36 divide-y divide-[#f2eae0] overflow-y-auto rounded-lg border border-[#eadfd3] px-3 text-xs">
              {heartbeats.map((hb) => (
                <div
                  key={hb.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <span className="font-medium text-[#2b1410]">
                    {ORIGEM_LABEL[hb.origem] ?? hb.origem}
                  </span>
                  <span className="tabular-nums text-[11px] text-[#8a6d63]">
                    {new Date(hb.registradoEm).toLocaleString('pt-BR')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Bloco 1: Cofre de Backup Integral (.json — todas as 11 tabelas) */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#eadfd3] bg-white p-5">
          <div className="flex items-center gap-2 text-base font-semibold text-[#9e321c]">
            <FileJson2 className="h-5 w-5 text-[#9e321c]" />
            Cofre de Backup Integral (.json — Todas as 11 Tabelas)
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#6b4c43]">
            Diferente da Planilha Excel v4 (focada em 4 abas financeiras para prestação de
            contas), este backup guarda <strong>100% do banco</strong> — carnês, múltiplos
            WhatsApps, lançamentos, extra-carnês, excedentes/conciliações Pix, despesas,
            sugestões e logs — com assinatura <strong>SHA-256</strong> para conferência de
            integridade.
          </p>

          <div className="mt-3 rounded-lg border border-[#eadfd3] bg-[#faf6f0] px-3.5 py-2.5 text-[11px] text-[#4a2b24]">
            Último backup integral neste dispositivo:{' '}
            <strong className="tabular-nums text-[#742010]">
              {lastBackupAt
                ? new Date(lastBackupAt).toLocaleString('pt-BR')
                : 'Ainda não realizado'}
            </strong>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={exportingJson}
              onClick={() => void handleExportFullJson()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#742010] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5c180a] disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {exportingJson ? 'Gerando cofre SHA-256…' : 'Baixar Backup Integral (.json)'}
            </button>
          </div>

          <p className="mt-2.5 text-[11px] text-[#6b4c43]">
            Dica custo zero: salve o arquivo baixado no seu OneDrive ou Google Drive pessoal.
            Nunca envie backups com dados de contribuintes para o GitHub público.
          </p>
        </div>

        <div className="rounded-xl border border-[#eadfd3] bg-white p-5">
          <div className="flex items-center gap-2 text-base font-semibold text-[#9e321c]">
            <Upload className="h-5 w-5 text-[#9e321c]" />
            Restaurar Backup Integral (.json)
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#6b4c43]">
            Carregue um arquivo <code>.json</code> gerado por este sistema. A assinatura
            SHA-256 é validada antes de restaurar e o histórico imutável de auditoria nunca
            é apagado.
          </p>

          <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#d6c5b3] bg-[#faf6f0] px-4 py-5 text-center hover:border-[#9e321c]">
            <FileJson2 className="h-6 w-6 text-[#6b4c43]" />
            <span className="mt-2 text-sm font-medium text-[#4a2b24]">
              {jsonBackupFileName || 'Clique para selecionar um backup .json'}
            </span>
            <span className="mt-1 text-[11px] text-[#8a6d63]">
              Validação automática de formato e integridade SHA-256
            </span>
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => void handlePickFullJson(e)}
            />
          </label>

          {jsonBackupErr && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs text-rose-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
              <span>{jsonBackupErr}</span>
            </div>
          )}

          {jsonBackupMsg && (
            <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              {jsonBackupMsg}
            </div>
          )}

          {jsonBackupPreview && (
            <div className="mt-3 space-y-2.5 rounded-lg border border-[#eadfd3] bg-[#faf6f0] p-3.5 text-xs">
              <div className="font-semibold text-[#742010]">
                Assinatura SHA-256 validada! Contagens do arquivo:
              </div>
              <ul className="grid grid-cols-2 gap-1 text-[#4a2b24] tabular-nums">
                <li>Carnês: <strong>{jsonBackupPreview.counts.carnes}</strong></li>
                <li>WhatsApps: <strong>{jsonBackupPreview.counts.telefones}</strong></li>
                <li>Lançamentos: <strong>{jsonBackupPreview.counts.lancamentos}</strong></li>
                <li>Extra-Carnês: <strong>{jsonBackupPreview.counts.extras}</strong></li>
                <li>Excedentes: <strong>{jsonBackupPreview.counts.excedentes}</strong></li>
                <li>Conciliações: <strong>{jsonBackupPreview.counts.conciliacoes}</strong></li>
                <li>Despesas: <strong>{jsonBackupPreview.counts.despesas}</strong></li>
                <li>Sugestões: <strong>{jsonBackupPreview.counts.sugestoes}</strong></li>
              </ul>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setJsonBackupPreview(null);
                    setJsonBackupFileName('');
                  }}
                  className="min-h-[38px] rounded-md border border-[#d6c5b3] bg-white px-3 py-1.5 font-medium text-[#742010]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!onRestoreFullBackup || restoringJson}
                  onClick={() => setConfirmRestoreJsonOpen(true)}
                  className="min-h-[38px] rounded-md bg-[#9e321c] px-3 py-1.5 font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
                >
                  {restoringJson ? 'Restaurando…' : 'Restaurar dados do cofre'}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Bloco 2: Importar / Exportar Planilha Excel */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#eadfd3] bg-white p-5">
          <div className="flex items-center gap-2 text-base font-semibold text-[#9e321c]">
            <FileSpreadsheet className="h-5 w-5 text-emerald-700" />
            Importar planilha Excel (.xlsx)
          </div>
          <p className="mt-1 text-xs text-[#6b4c43]">
            Aceita exclusivamente o layout oficial v4 (4 abas:{' '}
            <code>1_Resumo_Geral</code>, <code>2_Controle_Carnes</code>,{' '}
            <code>3_Lancamentos_Carnes</code> e <code>4_Extra_Carne</code>). Planilhas com
            estrutura diferente serão recusadas automaticamente.
          </p>

          <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#d6c5b3] bg-[#faf6f0] px-4 py-6 text-center hover:border-[#9e321c]">
            <Upload className="h-6 w-6 text-[#6b4c43]" />
            <span className="mt-2 text-sm font-medium text-[#4a2b24]">
              {importFileName || 'Clique para selecionar um arquivo .xlsx oficial'}
            </span>
            <span className="mt-1 text-xs text-[#8a6d63]">
              O sistema valida abas e colunas antes de permitir a importação
            </span>
            <input
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={handleFilePick}
            />
          </label>

          {importErr && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-3 text-xs text-rose-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
              <div>
                <div className="font-bold">Arquivo fora do layout oficial</div>
                <div className="mt-0.5 leading-relaxed">{importErr}</div>
              </div>
            </div>
          )}
          {importMsg && (
            <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              {importMsg}
            </div>
          )}

          {importPreview && (
            <div className="mt-4 space-y-3 rounded-lg border border-[#eadfd3] bg-[#faf6f0] p-4 text-xs">
              <div className="font-semibold text-[#9e321c]">
                Pré-visualização da importação:
              </div>
              <ul className="space-y-1 text-[#4a2b24]">
                {importPreview.metaValor && (
                  <li>
                    Meta detectada: <strong>{formatCurrency(importPreview.metaValor)}</strong>
                  </li>
                )}
                <li>
                  Carnês preenchidos encontrados:{' '}
                  <strong>{importPreview.carnesUpdates.length}</strong>
                </li>
                <li>
                  Lançamentos de parcelas encontrados:{' '}
                  <strong>{importPreview.lancamentos.length}</strong>
                </li>
                <li>
                  Ingressos extra-carnê encontrados:{' '}
                  <strong>{importPreview.extras.length}</strong>
                </li>
              </ul>

              <div className="flex flex-wrap gap-3 pt-1">
                <label className="flex items-center gap-1.5">
                  <input
                    type="radio"
                    name="importMode"
                    checked={importMode === 'merge'}
                    onChange={() => setImportMode('merge')}
                  />
                  Mesclar / adicionar aos dados atuais
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="radio"
                    name="importMode"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                  />
                  Substituir dados anteriores
                </label>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setImportPreview(null);
                    setImportFileName('');
                  }}
                  className="rounded-md border border-[#d6c5b3] bg-white px-3 py-1.5 font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={importing}
                  onClick={handleConfirmImport}
                  className="rounded-md bg-[#9e321c] px-3 py-1.5 font-semibold text-white disabled:opacity-50"
                >
                  {importing ? 'Importando…' : 'Confirmar importação'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Exportação & Status Supabase */}
        <div className="space-y-4 rounded-xl border border-[#eadfd3] bg-white p-5">
          <div>
            <div className="flex items-center gap-2 text-base font-semibold text-[#9e321c]">
              <Download className="h-5 w-5 text-[#b54128]" />
              Exportar backup e prestação de contas (Excel v4)
            </div>
            <p className="mt-1 text-xs text-[#6b4c43]">
              Gera uma planilha <code>.xlsx</code> seguindo fielmente o layout, cores,
              fórmulas dinâmicas, listas suspensas e gráficos do modelo oficial v4.
            </p>
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExportOfficial()}
              className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#b54128] px-4 py-2 text-sm font-semibold text-white hover:bg-[#8b2d19] disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {exporting ? 'Gerando planilha v4…' : 'Baixar planilha Excel (.xlsx)'}
            </button>
          </div>

          <div className="border-t border-[#eadfd3] pt-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#9e321c]">
                <Database className="h-4 w-4 text-[#9e321c]" />
                Conexão Supabase
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  isSupabaseMode
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                {isSupabaseMode ? 'Conectado ao Supabase' : 'Modo Local (navegador)'}
              </span>
            </div>

            {isSupabaseMode ? (
              <p className="mt-2 text-xs text-[#6b4c43]">
                Todas as alterações estão sendo gravadas em tempo real no banco PostgreSQL do
                Supabase com autenticação, RLS e sentinela anti-pausa ativos.
              </p>
            ) : (
              <div className="mt-2 space-y-2 text-xs text-[#6b4c43]">
                <p>
                  Enquanto as chaves <code>VITE_SUPABASE_URL</code> e{' '}
                  <code>VITE_SUPABASE_ANON_KEY</code> não estiverem no arquivo{' '}
                  <code>.env.local</code>, os dados ficam salvos localmente neste navegador.
                  Consulte o guia <code>SUPABASE_SETUP.md</code> e o script{' '}
                  <code>supabase/migrations/001_initial_schema.sql</code> para ativar o banco
                  na nuvem.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onLoadDemo}
                    className="inline-flex items-center gap-1 rounded-md border border-[#d6c5b3] bg-[#faf6f0] px-2.5 py-1.5 font-medium text-[#4a2b24] hover:bg-[#f5efe6]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Carregar dados de exemplo
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(true)}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 font-medium text-rose-800 hover:bg-rose-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Zerar lote local
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Bloco 3: Histórico de Auditoria */}
      <section className="rounded-xl border border-[#eadfd3] bg-white p-5">
        <div className="flex items-center gap-2 text-base font-semibold text-[#9e321c]">
          <History className="h-4 w-4" />
          Registro de auditoria recente
        </div>
        <div className="mt-3 max-h-60 divide-y divide-[#f2eae0] overflow-y-auto text-xs">
          {auditLogs.length === 0 ? (
            <p className="py-4 text-[#6b4c43]">Nenhuma atividade registrada ainda.</p>
          ) : (
            auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              >
                <div className="min-w-0">
                  <span className="font-medium text-[#2b1410]">{log.resumo}</span>
                  {log.actorEmail && (
                    <span className="mt-0.5 block break-all text-[11px] text-[#8a6d63] sm:mt-0 sm:ml-2 sm:inline sm:break-normal">
                      ({log.actorEmail})
                    </span>
                  )}
                </div>
                <span className="tabular-nums shrink-0 text-[11px] text-[#8a6d63]">
                  {new Date(log.createdAt).toLocaleString('pt-BR')}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Zerar dados locais do lote?"
        description="Esta ação apaga os registros salvos localmente neste navegador e restaura os 100 carnês vazios."
        confirmLabel="Sim, zerar lote local"
        tone="danger"
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          onResetLocal();
          setConfirmResetOpen(false);
          onNotify?.('Lote local zerado com sucesso.', 'warning');
        }}
      />

      <ConfirmDialog
        open={confirmRestoreJsonOpen}
        title="Confirmar restauração integral do cofre?"
        description={
          jsonBackupPreview
            ? `Serão restaurados ${jsonBackupPreview.counts.carnes} carnês, ${jsonBackupPreview.counts.lancamentos} lançamentos, ${jsonBackupPreview.counts.extras} extra-carnês, ${jsonBackupPreview.counts.excedentes} excedentes, ${jsonBackupPreview.counts.despesas} despesas e ${jsonBackupPreview.counts.sugestoes} sugestões. Os logs de auditoria históricos serão integralmente preservados.`
            : ''
        }
        confirmLabel="Sim, restaurar agora"
        cancelLabel="Cancelar"
        tone="warning"
        loading={restoringJson}
        onCancel={() => {
          if (!restoringJson) setConfirmRestoreJsonOpen(false);
        }}
        onConfirm={handleConfirmRestoreJson}
      />
    </div>
  );
}
