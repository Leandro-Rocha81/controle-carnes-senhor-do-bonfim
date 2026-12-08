import React, { useState } from 'react';
import {
  Check,
  Database,
  Download,
  FileSpreadsheet,
  History,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AppStateSnapshot,
  CATEGORIAS_DESPESA,
  Campanha,
  CarneComputado,
  CategoriaDespesa,
  FORMAS_PAGAMENTO_DESPESA,
  FormaPagamentoDespesa,
  ResumoGeralComputado,
} from '../types/domain';
import { CreateDespesaInput, ImportedExcelPayload } from '../services/repository';
import { exportWorkbook, parseWorkbookImport } from '../utils/excelIO';
import { formatCurrency, formatDateBR, todayISO } from '../utils/formatters';

interface AdministracaoViewProps {
  snapshot: AppStateSnapshot;
  carnesComputados: CarneComputado[];
  resumo: ResumoGeralComputado;
  isSupabaseMode: boolean;
  onUpdateConfig: (patch: Partial<Campanha>) => Promise<void>;
  onCreateDespesa: (input: CreateDespesaInput) => Promise<void>;
  onDeleteDespesa: (id: string) => Promise<void>;
  onImportExcel: (payload: ImportedExcelPayload, mode: 'merge' | 'replace') => Promise<void>;
  onLoadDemo: () => void;
  onResetLocal: () => void;
}

export function AdministracaoView({
  snapshot,
  carnesComputados,
  resumo,
  isSupabaseMode,
  onUpdateConfig,
  onCreateDespesa,
  onDeleteDespesa,
  onImportExcel,
  onLoadDemo,
  onResetLocal,
}: AdministracaoViewProps) {
  const { campanha, despesas, auditLogs } = snapshot;

  // Config form
  const [nomeCamp, setNomeCamp] = useState(campanha.nome);
  const [paroquia, setParoquia] = useState(campanha.paroquiaNome);
  const [metaVal, setMetaVal] = useState(String(campanha.metaValor));
  const [diasAtraso, setDiasAtraso] = useState(String(campanha.diasAlertaAtraso));
  const [chavePix, setChavePix] = useState(campanha.chavePixOficial);
  const [painelPublico, setPainelPublico] = useState(campanha.painelPublicoAtivo);
  const [savingConfig, setSavingConfig] = useState(false);
  const [configSaved, setConfigSaved] = useState(false);

  // Despesa form
  const [dataDesp, setDataDesp] = useState(todayISO());
  const [categoriaDesp, setCategoriaDesp] = useState<CategoriaDespesa>('Energia Solar');
  const [descDesp, setDescDesp] = useState('');
  const [fornecedorDesp, setFornecedorDesp] = useState('');
  const [valorDesp, setValorDesp] = useState('');
  const [formaDesp, setFormaDesp] = useState<FormaPagamentoDespesa>('Pix');
  const [obsDesp, setObsDesp] = useState('');
  const [savingDesp, setSavingDesp] = useState(false);

  // Import XLSX preview
  const [importPreview, setImportPreview] = useState<ImportedExcelPayload | null>(null);
  const [importFileName, setImportFileName] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState('');
  const [importErr, setImportErr] = useState('');

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setConfigSaved(false);
    try {
      await onUpdateConfig({
        nome: nomeCamp.trim() || campanha.nome,
        paroquiaNome: paroquia.trim() || campanha.paroquiaNome,
        metaValor: Number(metaVal) > 0 ? Number(metaVal) : campanha.metaValor,
        diasAlertaAtraso:
          Number(diasAtraso) > 0 ? Number(diasAtraso) : campanha.diasAlertaAtraso,
        chavePixOficial: chavePix.trim(),
        painelPublicoAtivo: painelPublico,
      });
      setConfigSaved(true);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleAddDespesa = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(valorDesp.replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0 || !descDesp.trim()) return;
    setSavingDesp(true);
    try {
      await onCreateDespesa({
        dataDespesa: dataDesp,
        categoria: categoriaDesp,
        descricao: descDesp,
        fornecedor: fornecedorDesp,
        valor: val,
        formaPagamento: formaDesp,
        observacoes: obsDesp,
      });
      setDescDesp('');
      setFornecedorDesp('');
      setValorDesp('');
      setObsDesp('');
    } finally {
      setSavingDesp(false);
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setImportErr('');
    setImportMsg('');
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseWorkbookImport(buf);
      setImportPreview(parsed);
      setImportFileName(file.name);
    } catch (err) {
      setImportErr(
        err instanceof Error ? err.message : 'Não foi possível ler a planilha .xlsx.',
      );
      setImportPreview(null);
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview) return;
    setImporting(true);
    setImportErr('');
    try {
      await onImportExcel(importPreview, importMode);
      setImportMsg(
        `Importação concluída: ${importPreview.carnesUpdates.length} carnês, ${importPreview.lancamentos.length} lançamentos e ${importPreview.extras.length} ingressos extra-carnê.`,
      );
      setImportPreview(null);
      setImportFileName('');
    } catch (err) {
      setImportErr(err instanceof Error ? err.message : 'Falha na importação.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#9e321c]">
          Planilha, Despesas & Supabase
        </h1>
        <p className="text-xs text-slate-500">
          Importação/exportação do Excel oficial, registro de gastos da obra, configurações e banco de dados
        </p>
      </div>

      {/* Bloco 1: Importar / Exportar Planilha Excel */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#eadfd3] bg-white p-5">
          <div className="flex items-center gap-2 text-base font-semibold text-[#9e321c]">
            <FileSpreadsheet className="h-5 w-5 text-emerald-700" />
            Importar planilha Excel (.xlsx)
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Compatível com as 4 abas da planilha padrão (`1_Resumo_Geral`, `2_Controle_Carnes`,
            `3_Lancamentos_Carnes` e `4_Extra_Carne`).
          </p>

          <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center hover:border-[#9e321c]">
            <Upload className="h-6 w-6 text-slate-500" />
            <span className="mt-2 text-sm font-medium text-slate-700">
              {importFileName || 'Clique para selecionar um arquivo .xlsx'}
            </span>
            <span className="mt-1 text-xs text-slate-400">
              Você poderá revisar as quantidades antes de gravar
            </span>
            <input
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={handleFilePick}
            />
          </label>

          {importErr && (
            <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {importErr}
            </div>
          )}
          {importMsg && (
            <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              {importMsg}
            </div>
          )}

          {importPreview && (
            <div className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
              <div className="font-semibold text-[#9e321c]">
                Pré-visualização da importação:
              </div>
              <ul className="space-y-1 text-slate-700">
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
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={importing}
                  onClick={handleConfirmImport}
                  className="rounded-md bg-[#9e321c] px-3 py-1.5 font-semibold text-white disabled:opacity-50"
                >
                  {importing ? 'Importando...' : 'Confirmar importação'}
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
            <p className="mt-1 text-xs text-slate-500">
              Gera uma planilha `.xlsx` atualizada com todas as 4 abas originais + aba de despesas da obra.
            </p>
            <button
              type="button"
              onClick={() => exportWorkbook(snapshot, carnesComputados, resumo)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#b54128] px-4 py-2 text-sm font-semibold text-white hover:bg-[#8b2d19]"
            >
              <Download className="h-4 w-4" />
              Baixar planilha Excel (.xlsx)
            </button>
          </div>

          <div className="border-t border-slate-200 pt-4">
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
              <p className="mt-2 text-xs text-slate-600">
                Todas as alterações estão sendo gravadas em tempo real no banco PostgreSQL do Supabase com autenticação e RLS ativos.
              </p>
            ) : (
              <div className="mt-2 space-y-2 text-xs text-slate-600">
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
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Carregar dados de exemplo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          'Zerar os dados locais e voltar aos 100 carnês vazios?',
                        )
                      ) {
                        onResetLocal();
                      }
                    }}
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

      {/* Bloco 2: Despesas da Obra & Configurações */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-[#eadfd3] bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#9e321c]">
                Despesas da obra (Energia Solar & Ar-Condicionado)
              </h2>
              <p className="text-xs text-slate-500">
                Total gasto: <strong className="tabular-nums">{formatCurrency(resumo.totalDespesas)}</strong> · Saldo líquido:{' '}
                <strong className="tabular-nums text-emerald-800">
                  {formatCurrency(resumo.saldoLiquido)}
                </strong>
              </p>
            </div>
          </div>

          <form onSubmit={handleAddDespesa} className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <input
              type="date"
              required
              value={dataDesp}
              onChange={(e) => setDataDesp(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <select
              value={categoriaDesp}
              onChange={(e) => setCategoriaDesp(e.target.value as CategoriaDespesa)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              {CATEGORIAS_DESPESA.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              value={formaDesp}
              onChange={(e) => setFormaDesp(e.target.value as FormaPagamentoDespesa)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              {FORMAS_PAGAMENTO_DESPESA.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Descrição da despesa (ex: 10 placas solares)"
              value={descDesp}
              onChange={(e) => setDescDesp(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:col-span-2"
            />
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="Valor (R$)"
              value={valorDesp}
              onChange={(e) => setValorDesp(e.target.value)}
              className="tabular-nums rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Fornecedor / NF (opcional)"
              value={fornecedorDesp}
              onChange={(e) => setFornecedorDesp(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:col-span-2"
            />
            <button
              type="submit"
              disabled={savingDesp}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#9e321c] px-3 py-2 text-xs font-semibold text-white hover:bg-[#742010]"
            >
              <Plus className="h-3.5 w-3.5" />
              Lançar despesa
            </button>
          </form>

          <div className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
            {despesas.length === 0 ? (
              <p className="p-4 text-center text-xs text-slate-500">
                Nenhuma despesa registrada ainda.
              </p>
            ) : (
              despesas.map((d) => (
                <div
                  key={d.id}
                  className="flex flex-col justify-between gap-2 px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:gap-3"
                >
                  <div>
                    <div className="font-semibold text-slate-800">
                      {d.descricao}{' '}
                      <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 font-normal text-slate-600">
                        {d.categoria}
                      </span>
                    </div>
                    <div className="text-slate-500">
                      {formatDateBR(d.dataDespesa)} · {d.formaPagamento}
                      {d.fornecedor ? ` · ${d.fornecedor}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums font-bold text-rose-700">
                      -{formatCurrency(d.valor)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void onDeleteDespesa(d.id)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                      title="Excluir despesa"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Configurações da Campanha */}
        <form
          onSubmit={handleSaveConfig}
          className="space-y-3 rounded-xl border border-[#eadfd3] bg-white p-5 lg:col-span-5"
        >
          <h2 className="text-base font-semibold text-[#9e321c]">
            Configurações da Campanha
          </h2>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Nome do Santuário / Instituição
            </label>
            <input
              type="text"
              value={paroquia}
              onChange={(e) => setParoquia(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Nome da Campanha
            </label>
            <input
              type="text"
              value={nomeCamp}
              onChange={(e) => setNomeCamp(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Meta (R$)
              </label>
              <input
                type="number"
                step="100"
                min="1"
                value={metaVal}
                onChange={(e) => setMetaVal(e.target.value)}
                className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Dias p/ alerta de atraso
              </label>
              <input
                type="number"
                min="1"
                value={diasAtraso}
                onChange={(e) => setDiasAtraso(e.target.value)}
                className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Chave Pix Oficial da Campanha (exibida no painel público)
            </label>
            <input
              type="text"
              value={chavePix}
              onChange={(e) => setChavePix(e.target.value)}
              placeholder="Ex: CNPJ ou e-mail Pix do Santuário"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={painelPublico}
              onChange={(e) => setPainelPublico(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            <span>Habilitar painel público de transparência (somente totais agregados)</span>
          </label>

          <div className="flex items-center justify-between pt-2">
            {configSaved ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <Check className="h-4 w-4" />
                Salvo
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={savingConfig}
              className="rounded-lg bg-[#9e321c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#742010]"
            >
              {savingConfig ? 'Salvando...' : 'Salvar configurações'}
            </button>
          </div>
        </form>
      </section>

      {/* Bloco 3: Histórico de Auditoria */}
      <section className="rounded-xl border border-[#eadfd3] bg-white p-5">
        <div className="flex items-center gap-2 text-base font-semibold text-[#9e321c]">
          <History className="h-4 w-4" />
          Registro de auditoria recente
        </div>
        <div className="mt-3 max-h-60 divide-y divide-slate-100 overflow-y-auto text-xs">
          {auditLogs.length === 0 ? (
            <p className="py-4 text-slate-500">Nenhuma atividade registrada ainda.</p>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="flex items-center justify-between py-2">
                <div>
                  <span className="font-medium text-slate-800">{log.resumo}</span>
                  {log.actorEmail && (
                    <span className="ml-2 text-slate-400">({log.actorEmail})</span>
                  )}
                </div>
                <span className="tabular-nums text-slate-400">
                  {new Date(log.createdAt).toLocaleString('pt-BR')}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

