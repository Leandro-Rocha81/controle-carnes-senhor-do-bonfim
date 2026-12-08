import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Upload, X } from 'lucide-react';
import { CarneComputado, FormaRepasse, LancamentoCarne } from '../types/domain';
import { CreateLancamentoInput } from '../services/repository';
import { formatCarneNumber, formatCurrency, todayISO } from '../utils/formatters';

interface LancamentoModalProps {
  open: boolean;
  carnes: CarneComputado[];
  existingLancamentos: LancamentoCarne[];
  initialCarneId?: string;
  initialParcela?: number;
  isSupabaseMode: boolean;
  onClose: () => void;
  onSubmit: (input: CreateLancamentoInput) => Promise<void>;
}

export function LancamentoModal({
  open,
  carnes,
  existingLancamentos,
  initialCarneId,
  initialParcela,
  isSupabaseMode,
  onClose,
  onSubmit,
}: LancamentoModalProps) {
  const [selectedCarneId, setSelectedCarneId] = useState<string>('');
  const [selectedParcelas, setSelectedParcelas] = useState<number[]>([]);
  const [dataPagamento, setDataPagamento] = useState<string>(todayISO());
  const [valorPorParcela, setValorPorParcela] = useState<string>('');
  const [formaRepasse, setFormaRepasse] = useState<FormaRepasse>('Pix');
  const [comprovantePixId, setComprovantePixId] = useState<string>('');
  const [recebidoPor, setRecebidoPor] = useState<string>('');
  const [conferidoTesouraria, setConferidoTesouraria] = useState<boolean>(true);
  const [observacoes, setObservacoes] = useState<string>('');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const selectedCarne = useMemo(
    () => carnes.find((c) => c.id === selectedCarneId) ?? null,
    [carnes, selectedCarneId],
  );

  useEffect(() => {
    if (!open) return;
    const defaultCarne =
      carnes.find((c) => c.id === initialCarneId) ??
      carnes.find((c) => c.contribuinteNome.trim() !== '' && c.parcelasPagas < 12) ??
      carnes[0];

    if (defaultCarne) {
      setSelectedCarneId(defaultCarne.id);
      if (initialParcela && initialParcela >= 1 && initialParcela <= 12) {
        setSelectedParcelas([initialParcela]);
      } else {
        const firstOpen = defaultCarne.parcelasValores.findIndex((v) => v <= 0);
        setSelectedParcelas(firstOpen >= 0 ? [firstOpen + 1] : []);
      }
      setValorPorParcela(
        defaultCarne.valorSugerido && defaultCarne.valorSugerido > 0
          ? String(defaultCarne.valorSugerido)
          : '',
      );
    }
    setDataPagamento(todayISO());
    setFormaRepasse('Pix');
    setComprovantePixId('');
    setRecebidoPor('');
    setConferidoTesouraria(true);
    setObservacoes('');
    setFile(null);
    setError('');
  }, [open, initialCarneId, initialParcela, carnes]);

  const handleCarneChange = (carneId: string) => {
    setSelectedCarneId(carneId);
    const found = carnes.find((c) => c.id === carneId);
    if (found) {
      const firstOpen = found.parcelasValores.findIndex((v) => v <= 0);
      setSelectedParcelas(firstOpen >= 0 ? [firstOpen + 1] : []);
      setValorPorParcela(
        found.valorSugerido && found.valorSugerido > 0 ? String(found.valorSugerido) : '',
      );
    }
  };

  const toggleParcela = (num: number) => {
    setSelectedParcelas((prev) =>
      prev.includes(num) ? prev.filter((p) => p !== num) : [...prev, num].sort((a, b) => a - b),
    );
  };

  const duplicatePixWarning = useMemo(() => {
    const cleaned = comprovantePixId.trim().toLowerCase();
    if (!cleaned || formaRepasse !== 'Pix') return false;
    return existingLancamentos.some(
      (l) => l.comprovantePixId.trim().toLowerCase() === cleaned,
    );
  }, [comprovantePixId, formaRepasse, existingLancamentos]);

  if (!open) return null;

  const parsedValor = Number(valorPorParcela.replace(',', '.'));
  const totalCalculado =
    Number.isFinite(parsedValor) && parsedValor > 0
      ? parsedValor * selectedParcelas.length
      : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedCarne) {
      setError('Selecione um carnê válido.');
      return;
    }
    if (selectedParcelas.length === 0) {
      setError('Selecione ao menos uma parcela (01 a 12).');
      return;
    }
    if (!Number.isFinite(parsedValor) || parsedValor <= 0) {
      setError('Informe um valor válido por parcela maior que zero.');
      return;
    }
    try {
      setSubmitting(true);
      await onSubmit({
        carneId: selectedCarne.id,
        numeroCarne: selectedCarne.numero,
        parcelas: selectedParcelas,
        dataPagamento,
        valorPorParcela: parsedValor,
        formaRepasse,
        comprovantePixId,
        comprovanteFile: file,
        recebidoPor: recebidoPor || (formaRepasse === 'Pix' ? 'Conta Santuário' : 'Tesouraria'),
        conferidoTesouraria: formaRepasse === 'Pix' ? true : conferidoTesouraria,
        observacoes,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar pagamento.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-[#9e321c]">
              Registrar baixa de parcela
            </h2>
            <p className="text-xs text-slate-500">
              Permite lançar uma ou múltiplas parcelas do mesmo pagamento
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Carnê (001 a {String(carnes.length || 100).padStart(3, '0')})
            </label>
            <select
              value={selectedCarneId}
              onChange={(e) => handleCarneChange(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
            >
              {carnes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numeroFormatado} — {c.contribuinteNome || 'Disponível (sem nome)'}{' '}
                  {c.valorSugerido ? `(${formatCurrency(c.valorSugerido)})` : ''}
                </option>
              ))}
            </select>
            {selectedCarne && !selectedCarne.contribuinteNome.trim() && (
              <p className="mt-1 text-xs text-amber-700">
                Atenção: este carnê ainda não possui nome de contribuinte cadastrado.
              </p>
            )}
          </div>

          {selectedCarne && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-sm font-medium text-slate-700">
                  Parcelas para dar baixa
                </label>
                <span className="text-xs text-slate-500">
                  {selectedParcelas.length} selecionada(s)
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {Array.from({ length: 12 }, (_, idx) => {
                  const pNum = idx + 1;
                  const alreadyPaid = (selectedCarne.parcelasValores[idx] ?? 0) > 0;
                  const checked = selectedParcelas.includes(pNum);
                  return (
                    <button
                      key={pNum}
                      type="button"
                      onClick={() => toggleParcela(pNum)}
                      className={`flex flex-col items-center justify-center rounded-lg border py-2 text-xs font-semibold transition ${
                        checked
                          ? 'border-[#9e321c] bg-[#9e321c] text-white'
                          : alreadyPaid
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:border-emerald-400'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      <span>{String(pNum).padStart(2, '0')}</span>
                      <span className="mt-0.5 text-[10px] font-normal">
                        {checked ? 'Baixar' : alreadyPaid ? 'Pago' : 'Aberta'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Data do pagamento
              </label>
              <input
                type="date"
                required
                value={dataPagamento}
                onChange={(e) => setDataPagamento(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Valor por parcela (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="Ex: 50.00"
                value={valorPorParcela}
                onChange={(e) => setValorPorParcela(e.target.value)}
                className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Forma de repasse
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['Pix', 'Dinheiro'] as FormaRepasse[]).map((forma) => (
                  <button
                    key={forma}
                    type="button"
                    onClick={() => {
                      setFormaRepasse(forma);
                      setConferidoTesouraria(forma === 'Pix');
                    }}
                    className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                      formaRepasse === forma
                        ? 'border-[#b54128] bg-[#b54128] text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {forma}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Recebido por
              </label>
              <input
                type="text"
                placeholder={
                  formaRepasse === 'Pix' ? 'Conta Santuário' : 'Nome do agente / Tesouraria'
                }
                value={recebidoPor}
                onChange={(e) => setRecebidoPor(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>
          </div>

          {formaRepasse === 'Pix' ? (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Chave / ID do comprovante Pix
                </label>
                <input
                  type="text"
                  placeholder="Ex: E182361202026..."
                  value={comprovantePixId}
                  onChange={(e) => setComprovantePixId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                />
                {duplicatePixWarning && (
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-amber-700">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Este ID de comprovante Pix já aparece em outro lançamento. Confira antes de confirmar.
                  </p>
                )}
              </div>

              {isSupabaseMode && (
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Anexar comprovante (opcional)
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-600 hover:border-slate-400">
                    <Upload className="h-4 w-4 text-slate-500" />
                    <span>{file ? file.name : 'Selecionar imagem ou PDF do comprovante'}</span>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      className="hidden"
                      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>
              )}
            </div>
          ) : (
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={conferidoTesouraria}
                onChange={(e) => setConferidoTesouraria(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#9e321c]"
              />
              <span>Dinheiro já conferido e entregue no caixa da Tesouraria</span>
            </label>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Observações
            </label>
            <input
              type="text"
              placeholder="Anotação opcional"
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1 rounded-lg bg-[#faf6f0] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-sm text-slate-600">
              Total deste lançamento ({selectedParcelas.length} parcela{selectedParcelas.length === 1 ? '' : 's'})
            </span>
            <span className="tabular-nums text-lg font-bold text-[#9e321c]">
              {formatCurrency(totalCalculado)}
            </span>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || selectedParcelas.length === 0}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#9e321c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              {submitting ? 'Salvando...' : `Confirmar baixa (${formatCarneNumber(selectedCarne?.numero ?? 0)})`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

