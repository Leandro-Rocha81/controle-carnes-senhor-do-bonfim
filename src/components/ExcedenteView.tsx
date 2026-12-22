import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  FileUp,
  History,
  Landmark,
  Loader2,
  Scale,
} from 'lucide-react';
import {
  ConciliacaoPix,
  ExcedentePix,
  ResumoGeralComputado,
} from '../types/domain';
import { formatCurrency, formatDateBR } from '../utils/formatters';
import {
  ParsedPixPdfResult,
  fromCents,
  parsePixStatementPdf,
  reconcilePixBalanceCents,
  toCents,
} from '../utils/pixPdfParser';

interface ExcedenteViewProps {
  excedentes: ExcedentePix[];
  conciliacoes: ConciliacaoPix[];
  resumo: ResumoGeralComputado;
  readOnly?: boolean;
  onReconcilePix: (payload: {
    arquivoNome: string;
    periodoExtrato: string;
    valorExtrato: number;
    sistemaPixAtual: number;
    observacoes?: string;
  }) => Promise<{
    tipoAjuste: 'entrada' | 'saida' | 'conciliado';
    diferenca: number;
    valorExtrato: number;
  }>;
  onNotify?: (msg: string, tone?: 'success' | 'warning' | 'error') => void;
}

export function ExcedenteView({
  excedentes,
  conciliacoes,
  resumo,
  readOnly = false,
  onReconcilePix,
  onNotify,
}: ExcedenteViewProps) {
  const [parsing, setParsing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const [obs, setObs] = useState('');
  const [preview, setPreview] = useState<ParsedPixPdfResult | null>(null);

  const decision = useMemo(() => {
    if (!preview) return null;
    return reconcilePixBalanceCents(
      toCents(resumo.saldoContaPix),
      preview.valorExtratoCents,
    );
  }, [preview, resumo.saldoContaPix]);

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setError('');
    setPreview(null);
    if (!file) return;

    setParsing(true);
    try {
      const parsed = await parsePixStatementPdf(file);
      setPreview(parsed);
      onNotify?.(
        `Extrato "${file.name}" lido com sucesso (Total no período: ${formatCurrency(parsed.valorExtrato)}). Confira antes de conciliar.`,
        'success',
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Erro ao processar o arquivo PDF enviado.';
      setError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setParsing(false);
    }
  };

  const handleConfirm = async () => {
    if (!preview || !decision || readOnly) return;
    setConfirming(true);
    setError('');
    try {
      const result = await onReconcilePix({
        arquivoNome: preview.arquivoNome,
        periodoExtrato: preview.periodoExtrato,
        valorExtrato: preview.valorExtrato,
        sistemaPixAtual: resumo.saldoContaPix,
        observacoes: obs.trim(),
      });
      if (result.tipoAjuste === 'conciliado') {
        onNotify?.(
          `Saldo já conciliado em ${formatCurrency(result.valorExtrato)}. Nenhum ajuste duplicado foi gerado.`,
          'success',
        );
      } else if (result.tipoAjuste === 'entrada') {
        onNotify?.(
          `Conciliação concluída! Adicionado +${formatCurrency(Math.abs(result.diferenca))} em Excedente. Saldo Pix agora: ${formatCurrency(result.valorExtrato)}.`,
          'success',
        );
      } else {
        onNotify?.(
          `Conciliação concluída! Ajuste de saída de -${formatCurrency(Math.abs(result.diferenca))} registrado. Saldo Pix agora: ${formatCurrency(result.valorExtrato)}.`,
          'warning',
        );
      }
      setPreview(null);
      setObs('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao gravar conciliação Pix.';
      setError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setConfirming(false);
    }
  };

  const lastConc = conciliacoes[0] ?? null;

  return (
    <div className="space-y-5">
      {/* KPIs do Saldo Pix e Excedente */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#eadfd3] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#6b4c43]">
            <span>Saldo Atual Conta Pix</span>
            <Landmark className="h-4 w-4 text-[#9e321c]" />
          </div>
          <div className="tabular-nums mt-1.5 text-2xl font-bold text-[#742010]">
            {formatCurrency(resumo.saldoContaPix)}
          </div>
          <p className="mt-1 text-[11px] text-[#6b4c43] tabular-nums">
            Carnês {formatCurrency(resumo.carnesPix)} + Extra {formatCurrency(resumo.extraPix)} +
            Ajustes {formatCurrency(resumo.excedenteLiquido)}
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-emerald-900">
            <span>Entradas de Excedente</span>
            <ArrowUpCircle className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="tabular-nums mt-1.5 text-2xl font-bold text-emerald-900">
            {formatCurrency(resumo.excedenteEntradas)}
          </div>
          <p className="mt-1 text-[11px] text-emerald-800">
            Diferenças positivas vindas do extrato bancário
          </p>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-rose-900">
            <span>Saídas / Correções</span>
            <ArrowDownCircle className="h-4 w-4 text-rose-700" />
          </div>
          <div className="tabular-nums mt-1.5 text-2xl font-bold text-rose-900">
            {formatCurrency(resumo.excedenteSaidas)}
          </div>
          <p className="mt-1 text-[11px] text-rose-800">
            Reduções aplicadas para igualar ao extrato real
          </p>
        </div>

        <div className="rounded-xl border border-[#eadfd3] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#6b4c43]">
            <span>Última Conciliação PDF</span>
            <Scale className="h-4 w-4 text-[#d6942a]" />
          </div>
          <div className="tabular-nums mt-1.5 text-lg font-bold text-[#2b1410]">
            {lastConc ? formatCurrency(lastConc.valorExtrato) : 'Pendente'}
          </div>
          <p className="mt-1 text-[11px] text-[#6b4c43]">
            {lastConc
              ? `${new Date(lastConc.dataConciliacao).toLocaleString('pt-BR')}`
              : 'Envie o extrato PDF TheosPix abaixo'}
          </p>
        </div>
      </section>

      {/* Área de Upload e Conciliação Automática */}
      {!readOnly && (
        <section className="rounded-2xl border border-[#eadfd3] bg-white p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#742010]">
              Conciliação Automática via Extrato PDF da Conta Pix
            </h2>
            <p className="mt-0.5 text-xs text-[#6b4c43]">
              Envie o relatório <strong>Recebimentos Pastorais (TheosPix / Conta Pay Flagship)</strong> em PDF.
              O sistema lê automaticamente o campo <strong>Total no período</strong> da última página e ajusta o saldo Pix com precisão de centavos.
            </p>
          </div>

          <label className="flex min-h-[112px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#d6c5b3] bg-[#faf6f0] px-4 py-6 text-center transition hover:border-[#9e321c]">
            {parsing ? (
              <Loader2 className="h-7 w-7 animate-spin text-[#9e321c]" />
            ) : (
              <FileUp className="h-7 w-7 text-[#9e321c]" />
            )}
            <span className="mt-2 text-sm font-semibold text-[#742010]">
              {parsing
                ? 'Lendo última página do extrato PDF…'
                : 'Clique para enviar o extrato bancário Pix (.pdf)'}
            </span>
            <span className="mt-1 text-[11px] text-[#6b4c43]">
              Validação de autenticidade (%PDF-) · Limite seguro de 15 MB
            </span>
            <input
              type="file"
              accept=".pdf,application/pdf"
              disabled={parsing || confirming}
              className="hidden"
              onChange={(e) => void handleFilePick(e)}
            />
          </label>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
              <span>{error}</span>
            </div>
          )}

          {preview && decision && (
            <div className="anim-fade-in space-y-4 rounded-xl border border-[#d6942a] bg-[#fdf6dc]/75 p-4 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-[#742010]">
                    Extrato validado: {preview.arquivoNome}
                  </div>
                  <div className="mt-0.5 text-[#6b4c43]">
                    {preview.totalPaginas} página(s)
                    {preview.periodoExtrato ? ` · Período: ${preview.periodoExtrato}` : ''}
                  </div>
                </div>
                <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-[#742010] border border-[#d6942a]">
                  Trecho: {preview.trechoUltimaPagina}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-[#eadfd3] bg-white p-3">
                  <div className="text-[11px] text-[#6b4c43]">Saldo Pix atual (sistema)</div>
                  <div className="tabular-nums mt-0.5 text-lg font-bold text-[#2b1410]">
                    {formatCurrency(fromCents(decision.sistemaPixCents))}
                  </div>
                </div>
                <div className="rounded-lg border border-[#eadfd3] bg-white p-3">
                  <div className="text-[11px] text-[#6b4c43]">Total no período (PDF)</div>
                  <div className="tabular-nums mt-0.5 text-lg font-bold text-[#9e321c]">
                    {formatCurrency(fromCents(decision.extratoTotalCents))}
                  </div>
                </div>
                <div className="rounded-lg border border-[#eadfd3] bg-white p-3">
                  <div className="text-[11px] text-[#6b4c43]">Ação automática</div>
                  <div
                    className={`tabular-nums mt-0.5 text-lg font-bold ${
                      decision.tipoAjuste === 'conciliado'
                        ? 'text-emerald-800'
                        : decision.tipoAjuste === 'entrada'
                          ? 'text-emerald-700'
                          : 'text-rose-700'
                    }`}
                  >
                    {decision.tipoAjuste === 'conciliado'
                      ? 'Já conciliado'
                      : decision.tipoAjuste === 'entrada'
                        ? `+${formatCurrency(fromCents(decision.valorAjusteAbsCents))}`
                        : `-${formatCurrency(fromCents(decision.valorAjusteAbsCents))}`}
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#742010]">
                  Observação complementar (opcional)
                </label>
                <input
                  type="text"
                  value={obs}
                  onChange={(e) => setObs(e.target.value)}
                  placeholder="Ex.: Fechamento mensal conferido com a tesouraria"
                  className="min-h-[42px] w-full rounded-lg border border-[#d6c5b3] bg-white px-3 py-2 text-xs focus:border-[#9e321c] focus:outline-none"
                />
              </div>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={confirming}
                  onClick={() => {
                    setPreview(null);
                    setObs('');
                  }}
                  className="min-h-[42px] rounded-lg border border-[#d6c5b3] bg-white px-4 py-2 font-semibold text-[#4a2b24] hover:bg-[#faf6f0]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={confirming}
                  onClick={() => void handleConfirm()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-[#9e321c] px-4 py-2 font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {confirming
                    ? 'Conciliando…'
                    : decision.tipoAjuste === 'conciliado'
                      ? 'Registrar conferência (sem duplicar)'
                      : 'Aplicar conciliação automática'}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Listagem de Ajustes de Excedente */}
      <section className="rounded-2xl border border-[#eadfd3] bg-white p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#742010]">
          Lançamentos de Excedente e Ajustes ({excedentes.length})
        </h3>
        {excedentes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#d6c5b3] bg-[#faf6f0] p-6 text-center text-xs text-[#6b4c43]">
            Nenhum ajuste de excedente registrado ainda.
          </p>
        ) : (
          <div className="divide-y divide-[#f2eae0] text-xs">
            {excedentes.map((ex) => (
              <div
                key={ex.id}
                className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="tabular-nums font-bold text-[#742010]">
                      EXC-{String(ex.codigoSequencial).padStart(3, '0')}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        ex.tipoAjuste === 'entrada'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-rose-50 text-rose-800 border border-rose-200'
                      }`}
                    >
                      {ex.tipoAjuste === 'entrada' ? 'Entrada (+)' : 'Saída / Correção (-)'}
                    </span>
                    <span className="tabular-nums text-[#6b4c43]">
                      {formatDateBR(ex.dataAjuste)}
                    </span>
                  </div>
                  <p className="mt-1 font-medium text-[#2b1410]">{ex.motivo}</p>
                  {ex.observacoes && (
                    <p className="mt-0.5 text-[11px] text-[#6b4c43]">{ex.observacoes}</p>
                  )}
                  <p className="mt-0.5 text-[11px] text-[#8a6d63]">
                    Responsável: {ex.actorEmail || 'Tesouraria'}
                  </p>
                </div>
                <div
                  className={`tabular-nums shrink-0 text-base font-bold ${
                    ex.tipoAjuste === 'entrada' ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {ex.tipoAjuste === 'entrada' ? '+' : '-'}
                  {formatCurrency(ex.valor)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Histórico de Conciliações PDF */}
      <section className="rounded-2xl border border-[#eadfd3] bg-white p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#742010]">
          <History className="h-4 w-4 text-[#9e321c]" />
          Histórico de Conciliações Bancárias ({conciliacoes.length})
        </div>
        {conciliacoes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#d6c5b3] bg-[#faf6f0] p-6 text-center text-xs text-[#6b4c43]">
            Nenhuma conciliação PDF realizada ainda.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#eadfd3] bg-[#faf6f0] text-[#6b4c43]">
                  <th className="px-3 py-2 font-semibold">Data / Hora</th>
                  <th className="px-3 py-2 font-semibold">Arquivo</th>
                  <th className="px-3 py-2 text-right font-semibold">Sistema Antes</th>
                  <th className="px-3 py-2 text-right font-semibold">Extrato PDF</th>
                  <th className="px-3 py-2 text-right font-semibold">Diferença</th>
                  <th className="px-3 py-2 font-semibold">Resultado</th>
                  <th className="px-3 py-2 font-semibold">Usuário</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2eae0] tabular-nums">
                {conciliacoes.map((c) => (
                  <tr key={c.id} className="hover:bg-[#faf6f0]">
                    <td className="px-3 py-2 whitespace-nowrap">
                      {new Date(c.dataConciliacao).toLocaleString('pt-BR')}
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-medium text-[#2b1410]">{c.arquivoNome}</div>
                      {c.periodoExtrato && (
                        <div className="text-[11px] text-[#6b4c43]">{c.periodoExtrato}</div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {formatCurrency(c.valorAnteriorSistema)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-[#742010]">
                      {formatCurrency(c.valorExtrato)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {c.diferenca > 0 ? '+' : ''}
                      {formatCurrency(c.diferenca)}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          c.tipoAjuste === 'conciliado'
                            ? 'bg-emerald-50 text-emerald-800'
                            : c.tipoAjuste === 'entrada'
                              ? 'bg-teal-50 text-teal-800'
                              : 'bg-rose-50 text-rose-800'
                        }`}
                      >
                        {c.tipoAjuste === 'conciliado'
                          ? 'Conciliado'
                          : c.tipoAjuste === 'entrada'
                            ? 'Ajuste +'
                            : 'Ajuste -'}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-[#6b4c43]">{c.usuarioEmail || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
