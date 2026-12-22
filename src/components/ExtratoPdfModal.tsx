import { useEffect, useMemo, useState } from 'react';
import { Calendar, FileDown, Loader2, X } from 'lucide-react';
import { AppStateSnapshot } from '../types/domain';
import { formatCurrency, todayISO } from '../utils/formatters';
import { buildFinancialReportData } from '../utils/financialReportPdf';
import { fromCents } from '../utils/pixPdfParser';

interface ExtratoPdfModalProps {
  open: boolean;
  snapshot: AppStateSnapshot;
  actorEmail: string;
  onClose: () => void;
  onGenerated: (periodo: { dataInicial: string; dataFinal: string }) => Promise<void> | void;
  onNotify?: (msg: string, tone?: 'success' | 'warning' | 'error') => void;
}

function getMonthBounds(offsetMonths: number): { start: string; end: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() + offsetMonths, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + offsetMonths + 1, 0);
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { start: fmt(start), end: fmt(end) };
}

export function ExtratoPdfModal({
  open,
  snapshot,
  actorEmail,
  onClose,
  onGenerated,
  onNotify,
}: ExtratoPdfModalProps) {
  const thisMonth = getMonthBounds(0);
  const [dataInicial, setDataInicial] = useState(thisMonth.start);
  const [dataFinal, setDataFinal] = useState(thisMonth.end);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !generating) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, generating, onClose]);

  const preview = useMemo(() => {
    if (!dataInicial || !dataFinal || dataInicial > dataFinal) return null;
    return buildFinancialReportData(snapshot, dataInicial, dataFinal);
  }, [snapshot, dataInicial, dataFinal]);

  if (!open) return null;

  const applyAllPeriod = () => {
    const dates = [
      ...snapshot.lancamentos.map((l) => l.dataPagamento),
      ...snapshot.extras.map((e) => e.dataEntrada),
      ...snapshot.despesas.map((d) => d.dataDespesa),
      ...(snapshot.excedentes ?? []).map((x) => x.dataAjuste),
    ].filter(Boolean);
    dates.sort();
    setDataInicial(dates[0] ?? todayISO());
    setDataFinal(todayISO());
    setError('');
  };

  const handleGenerate = async () => {
    if (!preview) {
      setError('Informe um intervalo de datas válido.');
      return;
    }
    setGenerating(true);
    setError('');
    try {
      const { generateFinancialReportPdf } = await import('../utils/financialReportPdf');
      await generateFinancialReportPdf({
        snapshot,
        dataInicial,
        dataFinal,
        actorEmail,
      });
      await onGenerated({ dataInicial, dataFinal });
      onNotify?.('Extrato financeiro em PDF gerado e baixado com sucesso!', 'success');
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao gerar o relatório PDF.';
      setError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#2b1410]/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="extrato-pdf-title"
      onClick={() => !generating && onClose()}
    >
      <div
        className="anim-sheet-up sm:anim-modal-in w-full max-w-lg overflow-hidden rounded-t-2xl border border-[#eadfd3] bg-white pb-[env(safe-area-inset-bottom,0px)] shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1.5 w-full bg-[#f2cb16]" />
        <div className="flex items-center justify-between bg-[#9e321c] px-5 py-4 text-white">
          <div>
            <h2 id="extrato-pdf-title" className="font-display text-lg font-bold">
              Gerar Extrato Financeiro (PDF)
            </h2>
            <p className="text-xs text-amber-100">
              Relatório completo para prestação de contas e impressão
            </p>
          </div>
          <button
            type="button"
            disabled={generating}
            onClick={onClose}
            className="rounded-lg p-1.5 hover:bg-white/10"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          <div>
            <span className="mb-1.5 block font-semibold text-[#742010]">Atalhos rápidos</span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const b = getMonthBounds(0);
                  setDataInicial(b.start);
                  setDataFinal(b.end);
                  setError('');
                }}
                className="min-h-[38px] rounded-lg border border-[#d6c5b3] bg-[#faf6f0] px-3 py-1.5 font-semibold text-[#742010] hover:bg-[#fdf6dc]"
              >
                Mês atual
              </button>
              <button
                type="button"
                onClick={() => {
                  const b = getMonthBounds(-1);
                  setDataInicial(b.start);
                  setDataFinal(b.end);
                  setError('');
                }}
                className="min-h-[38px] rounded-lg border border-[#d6c5b3] bg-[#faf6f0] px-3 py-1.5 font-semibold text-[#742010] hover:bg-[#fdf6dc]"
              >
                Mês anterior
              </button>
              <button
                type="button"
                onClick={applyAllPeriod}
                className="min-h-[38px] rounded-lg border border-[#d6c5b3] bg-[#faf6f0] px-3 py-1.5 font-semibold text-[#742010] hover:bg-[#fdf6dc]"
              >
                Todo o período
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 flex items-center gap-1 font-semibold text-[#4a2b24]">
                <Calendar className="h-3.5 w-3.5 text-[#9e321c]" />
                Data inicial
              </label>
              <input
                type="date"
                value={dataInicial}
                onChange={(e) => setDataInicial(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1 font-semibold text-[#4a2b24]">
                <Calendar className="h-3.5 w-3.5 text-[#9e321c]" />
                Data final
              </label>
              <input
                type="date"
                value={dataFinal}
                onChange={(e) => setDataFinal(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">
              {error}
            </div>
          )}

          {preview && (
            <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#eadfd3] bg-[#faf6f0] p-3.5 tabular-nums">
              <div>
                <div className="text-[11px] text-[#6b4c43]">Saldo Inicial</div>
                <div className="text-sm font-bold text-[#2b1410]">
                  {formatCurrency(fromCents(preview.saldoInicialCents))}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#6b4c43]">Saldo Final</div>
                <div className="text-sm font-bold text-[#742010]">
                  {formatCurrency(fromCents(preview.saldoFinalCents))}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-emerald-800">
                  Entradas ({preview.entradas.length})
                </div>
                <div className="text-sm font-bold text-emerald-800">
                  +{formatCurrency(fromCents(preview.totalEntradasCents))}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-rose-800">
                  Saídas ({preview.saidas.length})
                </div>
                <div className="text-sm font-bold text-rose-800">
                  -{formatCurrency(fromCents(preview.totalSaidasCents))}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={generating}
              onClick={onClose}
              className="min-h-[44px] sm:min-h-[40px] rounded-lg border border-[#d6c5b3] px-4 py-2 font-semibold text-[#4a2b24] hover:bg-[#faf6f0]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={generating || !preview}
              onClick={() => void handleGenerate()}
              className="inline-flex min-h-[44px] sm:min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#9e321c] px-4 py-2 font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileDown className="h-4 w-4" />
              )}
              {generating ? 'Gerando PDF…' : 'Baixar Extrato PDF'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
