import React, { useState } from 'react';
import {
  AlertTriangle,
  Database,
  Download,
  FileSpreadsheet,
  History,
  RefreshCw,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {
  AppStateSnapshot,
  CarneComputado,
  ResumoGeralComputado,
} from '../types/domain';
import type { ImportedExcelPayload } from '../services/repository';
import { formatCurrency } from '../utils/formatters';
import { ConfirmDialog } from './ConfirmDialog';
import { PageHeader } from './PageHeader';

interface AdministracaoViewProps {
  snapshot: AppStateSnapshot;
  carnesComputados: CarneComputado[];
  resumo: ResumoGeralComputado;
  isSupabaseMode: boolean;
  onImportExcel: (payload: ImportedExcelPayload, mode: 'merge' | 'replace') => Promise<void>;
  onLoadDemo: () => void;
  onResetLocal: () => void;
  onNotify?: (msg: string, tone?: 'success' | 'warning' | 'error') => void;
}

export function AdministracaoView({
  snapshot,
  carnesComputados,
  resumo,
  isSupabaseMode,
  onImportExcel,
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

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Backup e Auditoria"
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
        subtitle="Importação e exportação fiéis ao modelo oficial v4, status da conexão em nuvem e histórico de auditoria"
      />

      {/* Bloco 1: Importar / Exportar Planilha Excel */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#eadfd3] bg-white p-5">
          <div className="flex items-center gap-2 text-base font-semibold text-[#9e321c]">
            <FileSpreadsheet className="h-5 w-5 text-emerald-700" />
            Importar planilha Excel (.xlsx)
          </div>
          <p className="mt-1 text-xs text-[#6b4c43]">
            Aceita exclusivamente o layout oficial v4 (4 abas:{' '}
            <code>1_Resumo_Geral</code>, <code>2_Controle_Carnes</code>,{' '}
            <code>3_Lancamentos_Carnes</code> e <code>4_Extra_Carne</code>). Planilhas com estrutura diferente serão recusadas automaticamente.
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
              Exportar backup e prestação de contas
            </div>
            <p className="mt-1 text-xs text-[#6b4c43]">
              Gera uma planilha <code>.xlsx</code> seguindo fielmente o layout, cores, fórmulas dinâmicas, listas suspensas e gráficos do modelo oficial v4.
            </p>
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExportOfficial()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#b54128] px-4 py-2 text-sm font-semibold text-white hover:bg-[#8b2d19] disabled:opacity-50"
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
                Todas as alterações estão sendo gravadas em tempo real no banco PostgreSQL do Supabase com autenticação e RLS ativos.
              </p>
            ) : (
              <div className="mt-2 space-y-2 text-xs text-[#6b4c43]">
                <p>
                  Enquanto as chaves <code>VITE_SUPABASE_URL</code> e{' '}
                  <code>VITE_SUPABASE_ANON_KEY</code> não estiverem no arquivo{' '}
                  <code>.env.local</code>, os dados ficam salvos localmente neste navegador.
                  Consulte o guia <code>SUPABASE_SETUP.md</code> e o script{' '}
                  <code>supabase/migrations/001_initial_schema.sql</code> para ativar o banco na nuvem.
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

      {/* Bloco 2: Histórico de Auditoria */}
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
    </div>
  );
}

