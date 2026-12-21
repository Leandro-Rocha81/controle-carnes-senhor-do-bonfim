import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Edit3,
  Lock,
  Upload,
  X,
} from 'lucide-react';
import { CarneComputado, FormaRepasse, LancamentoCarne } from '../types/domain';
import { CreateLancamentoInput, UpdateLancamentoInput } from '../services/repository';
import {
  formatCarneNumber,
  formatCurrency,
  formatDateBR,
  todayISO,
} from '../utils/formatters';

interface LancamentoModalProps {
  open: boolean;
  carnes: CarneComputado[];
  existingLancamentos: LancamentoCarne[];
  initialCarneId?: string;
  initialParcela?: number;
  initialEditLancamentoId?: string;
  isSupabaseMode: boolean;
  onClose: () => void;
  onSubmit: (input: CreateLancamentoInput) => Promise<void>;
  onUpdateLancamento: (
    lancamentoId: string,
    patch: UpdateLancamentoInput,
  ) => Promise<void>;
}

export function LancamentoModal({
  open,
  carnes,
  existingLancamentos,
  initialCarneId,
  initialParcela,
  initialEditLancamentoId,
  isSupabaseMode,
  onClose,
  onSubmit,
  onUpdateLancamento,
}: LancamentoModalProps) {
  const [selectedCarneId, setSelectedCarneId] = useState<string>('');
  const [selectedParcelas, setSelectedParcelas] = useState<number[]>([]);
  const [conflictParcela, setConflictParcela] = useState<number | null>(null);
  const [editingLancamentoId, setEditingLancamentoId] = useState<string | null>(null);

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

  const valorInputRef = useRef<HTMLInputElement | null>(null);
  const initializedKeyRef = useRef<string>('');

  const selectedCarne = useMemo(
    () => carnes.find((c) => c.id === selectedCarneId) ?? null,
    [carnes, selectedCarneId],
  );

  // Mapa parcela -> lançamento existente para o carnê selecionado
  const existingByParcela = useMemo(() => {
    const map = new Map<number, LancamentoCarne>();
    if (!selectedCarneId) return map;
    for (const l of existingLancamentos) {
      if (l.carneId === selectedCarneId && !map.has(l.numeroParcela)) {
        map.set(l.numeroParcela, l);
      }
    }
    return map;
  }, [existingLancamentos, selectedCarneId]);

  const editingLancamento = useMemo(
    () =>
      editingLancamentoId
        ? existingLancamentos.find((l) => l.id === editingLancamentoId) ?? null
        : null,
    [existingLancamentos, editingLancamentoId],
  );

  const firstOpenParcela = useMemo(() => {
    if (!selectedCarne) return null;
    for (let p = 1; p <= 12; p++) {
      const paid =
        existingByParcela.has(p) || (selectedCarne.parcelasValores[p - 1] ?? 0) > 0;
      if (!paid) return p;
    }
    return null;
  }, [selectedCarne, existingByParcela]);

  const populateFormFromLancamento = (lanc: LancamentoCarne) => {
    setEditingLancamentoId(lanc.id);
    setConflictParcela(null);
    setSelectedParcelas([]);
    setDataPagamento(lanc.dataPagamento || todayISO());
    setValorPorParcela(String(lanc.valorPago));
    setFormaRepasse(lanc.formaRepasse);
    setComprovantePixId(lanc.comprovantePixId || '');
    setRecebidoPor(lanc.recebidoPor || '');
    setConferidoTesouraria(lanc.conferidoTesouraria);
    setObservacoes(lanc.observacoes || '');
    setFile(null);
    setError('');
  };

  useEffect(() => {
    if (!open) {
      initializedKeyRef.current = '';
      return;
    }
    const initKey = `${initialCarneId ?? ''}|${initialParcela ?? ''}|${initialEditLancamentoId ?? ''}`;
    if (initializedKeyRef.current === initKey) return;
    initializedKeyRef.current = initKey;

    if (initialEditLancamentoId) {
      const targetLanc = existingLancamentos.find((l) => l.id === initialEditLancamentoId);
      if (targetLanc) {
        setSelectedCarneId(targetLanc.carneId);
        populateFormFromLancamento(targetLanc);
        return;
      }
    }

    const defaultCarne =
      carnes.find((c) => c.id === initialCarneId) ??
      carnes.find((c) => c.contribuinteNome.trim() !== '' && c.parcelasPagas < 12) ??
      carnes[0];

    setEditingLancamentoId(null);
    setConflictParcela(null);

    if (defaultCarne) {
      setSelectedCarneId(defaultCarne.id);
      if (initialParcela && initialParcela >= 1 && initialParcela <= 12) {
        const hasLanc =
          (defaultCarne.parcelasValores[initialParcela - 1] ?? 0) > 0 ||
          existingLancamentos.some(
            (l) => l.carneId === defaultCarne.id && l.numeroParcela === initialParcela,
          );
        if (hasLanc) {
          // Impede pré-selecionar uma parcela já paga e exibe o aviso com opções
          setSelectedParcelas([]);
          setConflictParcela(initialParcela);
        } else {
          setSelectedParcelas([initialParcela]);
        }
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
  }, [open, initialCarneId, initialParcela, initialEditLancamentoId, carnes, existingLancamentos]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  const handleCarneChange = (carneId: string) => {
    setSelectedCarneId(carneId);
    setEditingLancamentoId(null);
    setConflictParcela(null);
    setError('');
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
    if (editingLancamentoId) return;
    const alreadyPaid =
      existingByParcela.has(num) || ((selectedCarne?.parcelasValores[num - 1] ?? 0) > 0);
    if (alreadyPaid) {
      // Nunca permite acumular mais de um pagamento na mesma parcela
      setSelectedParcelas((prev) => prev.filter((p) => p !== num));
      setConflictParcela(num);
      setError('');
      return;
    }
    setConflictParcela(null);
    setError('');
    setSelectedParcelas((prev) =>
      prev.includes(num) ? prev.filter((p) => p !== num) : [...prev, num].sort((a, b) => a - b),
    );
  };

  const handleStartEditConflict = () => {
    if (conflictParcela === null) return;
    const existing = existingByParcela.get(conflictParcela);
    if (!existing) {
      setError(
        `Não foi possível localizar o registro original da Parcela ${String(conflictParcela).padStart(2, '0')} para edição direta.`,
      );
      return;
    }
    populateFormFromLancamento(existing);
    setTimeout(() => {
      valorInputRef.current?.focus();
      valorInputRef.current?.select();
    }, 30);
  };

  const handleSelectOtherOpenParcela = () => {
    if (firstOpenParcela === null) return;
    setEditingLancamentoId(null);
    setConflictParcela(null);
    setSelectedParcelas([firstOpenParcela]);
    setValorPorParcela(
      selectedCarne?.valorSugerido && selectedCarne.valorSugerido > 0
        ? String(selectedCarne.valorSugerido)
        : '',
    );
    setError('');
  };

  const handleCancelEditMode = () => {
    setEditingLancamentoId(null);
    setConflictParcela(null);
    setError('');
    if (firstOpenParcela !== null) {
      setSelectedParcelas([firstOpenParcela]);
    } else {
      setSelectedParcelas([]);
    }
    setValorPorParcela(
      selectedCarne?.valorSugerido && selectedCarne.valorSugerido > 0
        ? String(selectedCarne.valorSugerido)
        : '',
    );
    setDataPagamento(todayISO());
    setFormaRepasse('Pix');
    setComprovantePixId('');
    setRecebidoPor('');
    setConferidoTesouraria(true);
    setObservacoes('');
  };

  const duplicatePixWarning = useMemo(() => {
    const cleaned = comprovantePixId.trim().toLowerCase();
    if (!cleaned || formaRepasse !== 'Pix') return false;
    return existingLancamentos.some(
      (l) =>
        l.id !== editingLancamentoId &&
        l.comprovantePixId.trim().toLowerCase() === cleaned,
    );
  }, [comprovantePixId, formaRepasse, existingLancamentos, editingLancamentoId]);

  if (!open) return null;

  const parsedValor = Number(valorPorParcela.replace(',', '.'));
  const totalCalculado =
    editingLancamento
      ? Number.isFinite(parsedValor) && parsedValor > 0
        ? parsedValor
        : 0
      : Number.isFinite(parsedValor) && parsedValor > 0
        ? parsedValor * selectedParcelas.length
        : 0;

  const conflictLanc =
    conflictParcela !== null ? existingByParcela.get(conflictParcela) ?? null : null;
  const conflictValor =
    conflictLanc?.valorPago ??
    (conflictParcela !== null && selectedCarne
      ? selectedCarne.parcelasValores[conflictParcela - 1] ?? 0
      : 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedCarne) {
      setError('Selecione um carnê válido.');
      return;
    }
    if (!Number.isFinite(parsedValor) || parsedValor <= 0) {
      setError('Informe um valor válido por parcela maior que zero.');
      return;
    }

    if (editingLancamento) {
      try {
        setSubmitting(true);
        await onUpdateLancamento(editingLancamento.id, {
          dataPagamento,
          valorPago: parsedValor,
          formaRepasse,
          comprovantePixId,
          recebidoPor:
            recebidoPor || (formaRepasse === 'Pix' ? 'Conta Santuário' : 'Tesouraria'),
          conferidoTesouraria: formaRepasse === 'Pix' ? true : conferidoTesouraria,
          observacoes,
        });
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao atualizar valor da parcela.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Proteção extra antes do envio caso alguma parcela já tenha valor lançado
    const conflictingSelected = selectedParcelas.find(
      (p) => existingByParcela.has(p) || (selectedCarne.parcelasValores[p - 1] ?? 0) > 0,
    );
    if (conflictingSelected !== undefined) {
      setSelectedParcelas((prev) => prev.filter((p) => p !== conflictingSelected));
      setConflictParcela(conflictingSelected);
      return;
    }

    if (selectedParcelas.length === 0) {
      setError('Selecione ao menos uma parcela em aberto (01 a 12).');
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
        recebidoPor:
          recebidoPor || (formaRepasse === 'Pix' ? 'Conta Santuário' : 'Tesouraria'),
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
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1a0b08]/55 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lancamento-modal-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="overscroll-contain max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-[#eadfd3] bg-white pb-[env(safe-area-inset-bottom,0px)] shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1.5 w-full bg-[#f2cb16]" />

        <div className="flex items-start justify-between gap-3 border-b border-[#eadfd3] px-5 py-4">
          <div className="min-w-0">
            <h2
              id="lancamento-modal-title"
              className="text-lg font-bold text-[#9e321c]"
            >
              {editingLancamento
                ? `Alterar lançamento — Parcela ${String(editingLancamento.numeroParcela).padStart(2, '0')}`
                : 'Registrar baixa de parcela'}
            </h2>
            <p className="mt-0.5 text-xs text-[#6b4c43]">
              {editingLancamento
                ? `Editando pagamento já registrado no Carnê ${formatCarneNumber(selectedCarne?.numero ?? editingLancamento.numeroCarne)}`
                : 'Cada parcela aceita apenas 1 valor lançado — você pode marcar várias parcelas em aberto ou editar uma já paga'}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#6b4c43] hover:bg-[#f5efe6] disabled:opacity-50"
            aria-label="Fechar janela"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 sm:text-sm"
            >
              {error}
            </div>
          )}

          {/* Aviso claro e dinâmico quando tentam lançar outro valor em parcela já paga */}
          {conflictParcela !== null && !editingLancamento && (
            <div
              role="status"
              aria-live="polite"
              className="space-y-3 rounded-xl border border-amber-300 bg-[#fdf6dc] p-4 text-xs text-[#742010]"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#9e321c]" />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-bold text-[#9e321c]">
                    A Parcela {String(conflictParcela).padStart(2, '0')} já possui um valor lançado
                    ({formatCurrency(conflictValor)})
                  </p>
                  <p className="leading-relaxed text-[#5c1b0e]">
                    Não é possível lançar mais de um valor para uma mesma parcela. Se você desejar,
                    pode <strong>alterar o valor</strong> já registrado nesta parcela ou{' '}
                    <strong>lançar o pagamento em outra parcela em aberto</strong>.
                  </p>
                  {conflictLanc && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-[#d6942a]/35 bg-white/80 px-2.5 py-1.5 text-[11px] text-[#6b4c43]">
                      <span>
                        Data: <strong className="text-[#2b1410]">{formatDateBR(conflictLanc.dataPagamento)}</strong>
                      </span>
                      <span>
                        Forma: <strong className="text-[#2b1410]">{conflictLanc.formaRepasse}</strong>
                      </span>
                      {conflictLanc.recebidoPor && (
                        <span>
                          Recebido por: <strong className="text-[#2b1410]">{conflictLanc.recebidoPor}</strong>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {conflictLanc && (
                  <button
                    type="button"
                    onClick={handleStartEditConflict}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#9e321c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#742010]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Alterar valor da Parcela {String(conflictParcela).padStart(2, '0')}
                  </button>
                )}
                {firstOpenParcela !== null && (
                  <button
                    type="button"
                    onClick={handleSelectOtherOpenParcela}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#d6942a] bg-white px-3.5 py-2 text-xs font-semibold text-[#742010] hover:bg-amber-50"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                    Lançar na Parcela {String(firstOpenParcela).padStart(2, '0')} (em aberto)
                  </button>
                )}
              </div>
            </div>
          )}

          {editingLancamento && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6942a]/50 bg-[#fdf6dc] px-3.5 py-2.5 text-xs text-[#742010]">
              <div>
                <strong>Modo edição:</strong> alterando{' '}
                <strong>Parcela {String(editingLancamento.numeroParcela).padStart(2, '0')}</strong>{' '}
                (valor anterior:{' '}
                <strong className="tabular-nums">
                  {formatCurrency(editingLancamento.valorPago)}
                </strong>
                )
              </div>
              <button
                type="button"
                onClick={handleCancelEditMode}
                className="font-semibold text-[#9e321c] underline-offset-2 hover:underline"
              >
                Voltar para novo lançamento
              </button>
            </div>
          )}

          <div>
            <label
              htmlFor="lancamento-carne-select"
              className="mb-1 block text-sm font-medium text-[#4a2b24]"
            >
              Carnê (001 a {String(carnes.length || 100).padStart(3, '0')})
            </label>
            <select
              id="lancamento-carne-select"
              disabled={Boolean(editingLancamento)}
              value={selectedCarneId}
              onChange={(e) => handleCarneChange(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-[#d6c5b3] bg-white px-3 py-2 text-base focus:border-[#9e321c] focus:outline-none disabled:bg-[#f5efe6] disabled:text-[#6b4c43] sm:text-sm"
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

          {selectedCarne && !editingLancamento && (
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="text-sm font-medium text-[#4a2b24]">
                  Parcelas para dar baixa
                </label>
                <span className="tabular-nums text-xs text-[#6b4c43]">
                  {selectedParcelas.length} selecionada(s)
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {Array.from({ length: 12 }, (_, idx) => {
                  const pNum = idx + 1;
                  const lanc = existingByParcela.get(pNum);
                  const val = lanc?.valorPago ?? (selectedCarne.parcelasValores[idx] ?? 0);
                  const alreadyPaid = val > 0;
                  const checked = selectedParcelas.includes(pNum);
                  const isConflict = conflictParcela === pNum;

                  return (
                    <button
                      key={pNum}
                      type="button"
                      onClick={() => toggleParcela(pNum)}
                      title={
                        alreadyPaid
                          ? `Parcela ${pNum} já paga (${formatCurrency(val)}). Clique para alterar o valor.`
                          : `Selecionar Parcela ${pNum}`
                      }
                      className={`flex min-h-[48px] flex-col items-center justify-center rounded-lg border py-1.5 px-1 text-xs font-semibold transition ${
                        checked
                          ? 'border-[#9e321c] bg-[#9e321c] text-white shadow-xs'
                          : isConflict
                            ? 'border-amber-500 bg-amber-100 text-[#742010] ring-2 ring-amber-300'
                            : alreadyPaid
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:border-amber-400 hover:bg-emerald-100'
                              : 'border-[#eadfd3] bg-[#faf6f0] text-[#4a2b24] hover:border-[#9e321c]'
                      }`}
                    >
                      <span className="tabular-nums flex items-center gap-1">
                        {alreadyPaid && <Lock className="h-2.5 w-2.5 opacity-75" />}
                        {String(pNum).padStart(2, '0')}
                      </span>
                      <span className="tabular-nums mt-0.5 text-[11px] font-medium">
                        {checked ? 'Baixar' : alreadyPaid ? formatCurrency(val) : 'Aberta'}
                      </span>
                    </button>
                  );
                })}
              </div>
              {firstOpenParcela === null && (
                <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
                  Todas as 12 parcelas deste carnê já estão pagas. Toque em qualquer parcela acima
                  se precisar alterar o valor de um lançamento existente.
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="lancamento-data"
                className="mb-1 block text-sm font-medium text-[#4a2b24]"
              >
                Data do pagamento
              </label>
              <input
                id="lancamento-data"
                type="date"
                required
                value={dataPagamento}
                onChange={(e) => setDataPagamento(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-base focus:border-[#9e321c] focus:outline-none sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="lancamento-valor"
                className="mb-1 block text-sm font-medium text-[#4a2b24]"
              >
                {editingLancamento ? 'Novo valor da parcela (R$)' : 'Valor por parcela (R$)'}
              </label>
              <input
                ref={valorInputRef}
                id="lancamento-valor"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                required
                placeholder="Ex: 50.00"
                value={valorPorParcela}
                onChange={(e) => setValorPorParcela(e.target.value)}
                className="tabular-nums min-h-[44px] w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-base focus:border-[#9e321c] focus:outline-none sm:text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <span className="mb-1 block text-sm font-medium text-[#4a2b24]">
                Forma de repasse
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(['Pix', 'Dinheiro'] as FormaRepasse[]).map((forma) => (
                  <button
                    key={forma}
                    type="button"
                    onClick={() => {
                      setFormaRepasse(forma);
                      setConferidoTesouraria(forma === 'Pix');
                    }}
                    className={`min-h-[44px] rounded-lg border px-3 py-2 text-sm font-medium transition ${
                      formaRepasse === forma
                        ? 'border-[#b54128] bg-[#b54128] text-white'
                        : 'border-[#d6c5b3] bg-white text-[#4a2b24] hover:bg-[#faf6f0]'
                    }`}
                  >
                    {forma}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="lancamento-recebido"
                className="mb-1 block text-sm font-medium text-[#4a2b24]"
              >
                Recebido por
              </label>
              <input
                id="lancamento-recebido"
                type="text"
                placeholder={
                  formaRepasse === 'Pix' ? 'Conta Santuário' : 'Nome do agente / Tesouraria'
                }
                value={recebidoPor}
                onChange={(e) => setRecebidoPor(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-base focus:border-[#9e321c] focus:outline-none sm:text-sm"
              />
            </div>
          </div>

          {formaRepasse === 'Pix' ? (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="lancamento-pix-id"
                  className="mb-1 block text-sm font-medium text-[#4a2b24]"
                >
                  Chave / ID do comprovante Pix
                </label>
                <input
                  id="lancamento-pix-id"
                  type="text"
                  spellCheck={false}
                  placeholder="Ex: E182361202026…"
                  value={comprovantePixId}
                  onChange={(e) => setComprovantePixId(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-base focus:border-[#9e321c] focus:outline-none sm:text-sm"
                />
                {duplicatePixWarning && (
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-amber-700">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Este ID de comprovante Pix já aparece em outro lançamento. Confira antes de
                    confirmar.
                  </p>
                )}
              </div>

              {isSupabaseMode && !editingLancamento && (
                <div>
                  <span className="mb-1 block text-sm font-medium text-[#4a2b24]">
                    Anexar comprovante (opcional)
                  </span>
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#d6c5b3] bg-[#faf6f0] px-3 py-2 text-xs text-[#6b4c43] hover:border-[#bda895]">
                    <Upload className="h-4 w-4 text-[#6b4c43]" />
                    <span className="truncate">
                      {file ? file.name : 'Selecionar imagem ou PDF do comprovante'}
                    </span>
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
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-lg border border-[#eadfd3] bg-[#faf6f0] px-3 py-2.5 text-sm text-[#4a2b24]">
              <input
                type="checkbox"
                checked={conferidoTesouraria}
                onChange={(e) => setConferidoTesouraria(e.target.checked)}
                className="h-4 w-4 rounded border-[#d6c5b3] text-[#9e321c]"
              />
              <span>Dinheiro já conferido e entregue no caixa da Tesouraria</span>
            </label>
          )}

          <div>
            <label
              htmlFor="lancamento-obs"
              className="mb-1 block text-sm font-medium text-[#4a2b24]"
            >
              Observações
            </label>
            <input
              id="lancamento-obs"
              type="text"
              placeholder="Anotação opcional"
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-base focus:border-[#9e321c] focus:outline-none sm:text-sm"
            />
          </div>

          <div className="flex flex-col gap-1 rounded-lg bg-[#faf6f0] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-sm text-[#6b4c43]">
              {editingLancamento
                ? `Valor atualizado (Parcela ${String(editingLancamento.numeroParcela).padStart(2, '0')})`
                : `Total deste lançamento (${selectedParcelas.length} parcela${selectedParcelas.length === 1 ? '' : 's'})`}
            </span>
            <span className="tabular-nums text-lg font-bold text-[#9e321c]">
              {formatCurrency(totalCalculado)}
            </span>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-end">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="min-h-[44px] rounded-lg border border-[#d6c5b3] px-4 py-2 text-sm font-medium text-[#4a2b24] hover:bg-[#faf6f0] disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={
                submitting || (!editingLancamento && selectedParcelas.length === 0)
              }
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[#9e321c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              {submitting
                ? 'Salvando…'
                : editingLancamento
                  ? `Salvar alteração (Parc. ${String(editingLancamento.numeroParcela).padStart(2, '0')})`
                  : `Confirmar baixa (${formatCarneNumber(selectedCarne?.numero ?? 0)})`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
