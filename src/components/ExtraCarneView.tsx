import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Clock, Plus, Trash2 } from 'lucide-react';
import {
  CANAIS_EXTRA,
  CATEGORIAS_DESPESA,
  CanalExtra,
  CategoriaDespesa,
  DespesaObra,
  FORMAS_PAGAMENTO_DESPESA,
  FormaPagamentoDespesa,
  FormaRepasse,
  IngressoExtra,
} from '../types/domain';
import { CreateDespesaInput, CreateExtraInput } from '../services/repository';
import { formatCurrency, formatDateBR, formatExtraId, todayISO } from '../utils/formatters';
import { ConfirmDialog } from './ConfirmDialog';

interface ExtraCarneViewProps {
  extras: IngressoExtra[];
  despesas?: DespesaObra[];
  isSupabaseMode: boolean;
  readOnly?: boolean;
  onCreateExtra: (input: CreateExtraInput) => Promise<void>;
  onToggleConferido: (id: string, conferido: boolean) => Promise<void>;
  onDeleteExtra: (id: string) => Promise<void>;
  onCreateDespesa?: (input: CreateDespesaInput) => Promise<void>;
  onDeleteDespesa?: (id: string) => Promise<void>;
}

export function ExtraCarneView({
  extras,
  despesas = [],
  isSupabaseMode,
  readOnly = false,
  onCreateExtra,
  onToggleConferido,
  onDeleteExtra,
  onCreateDespesa,
  onDeleteDespesa,
}: ExtraCarneViewProps) {
  const [subTab, setSubTab] = useState<'extras' | 'despesas'>('extras');
  const [canalFilter, setCanalFilter] = useState<'todos' | CanalExtra>('todos');
  const [dataEntrada, setDataEntrada] = useState(todayISO());
  const [origemCanal, setOrigemCanal] = useState<CanalExtra>('Caixinha da Igreja');
  const [doadorDescricao, setDoadorDescricao] = useState('');
  const [valor, setValor] = useState('');
  const [formaRepasse, setFormaRepasse] = useState<FormaRepasse>('Dinheiro');
  const [recebidoPor, setRecebidoPor] = useState('');
  const [comprovantePixId, setComprovantePixId] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Despesas da obra (acessível ao operador também)
  const [despData, setDespData] = useState(todayISO());
  const [despCat, setDespCat] = useState<CategoriaDespesa>('Energia Solar');
  const [despDesc, setDespDesc] = useState('');
  const [despForn, setDespForn] = useState('');
  const [despValor, setDespValor] = useState('');
  const [despForma, setDespForma] = useState<FormaPagamentoDespesa>('Pix');
  const [confirmTarget, setConfirmTarget] = useState<
    | { kind: 'despesa'; item: DespesaObra }
    | { kind: 'extra'; item: IngressoExtra }
    | null
  >(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const handleConfirmDelete = async () => {
    if (!confirmTarget) return;
    setConfirmLoading(true);
    try {
      if (confirmTarget.kind === 'despesa' && onDeleteDespesa) {
        await onDeleteDespesa(confirmTarget.item.id);
      } else if (confirmTarget.kind === 'extra') {
        await onDeleteExtra(confirmTarget.item.id);
      }
      setConfirmTarget(null);
    } finally {
      setConfirmLoading(false);
    }
  };
  const [despObs, setDespObs] = useState('');

  const handleSubmitDespesa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateDespesa || readOnly) return;
    setError('');
    const val = Number(despValor.replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0 || !despDesc.trim()) {
      setError('Informe descrição e valor válido para a despesa.');
      return;
    }
    try {
      setSubmitting(true);
      await onCreateDespesa({
        dataDespesa: despData,
        categoria: despCat,
        descricao: despDesc.trim(),
        fornecedor: despForn.trim(),
        valor: val,
        formaPagamento: despForma,
        observacoes: despObs.trim(),
      });
      setDespDesc('');
      setDespForn('');
      setDespValor('');
      setDespObs('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao lançar despesa.');
    } finally {
      setSubmitting(false);
    }
  };

  const totals = useMemo(() => {
    let total = 0;
    let pix = 0;
    let dinheiro = 0;
    for (const e of extras) {
      total += e.valor;
      if (e.formaRepasse === 'Pix') pix += e.valor;
      else dinheiro += e.valor;
    }
    return { total, pix, dinheiro };
  }, [extras]);

  const filtered = useMemo(() => {
    return extras.filter((e) =>
      canalFilter === 'todos' ? true : e.origemCanal === canalFilter,
    );
  }, [extras, canalFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsedValor = Number(valor.replace(',', '.'));
    if (!Number.isFinite(parsedValor) || parsedValor <= 0) {
      setError('Informe um valor válido maior que zero.');
      return;
    }
    try {
      setSubmitting(true);
      await onCreateExtra({
        dataEntrada,
        origemCanal,
        doadorDescricao,
        valor: parsedValor,
        formaRepasse,
        recebidoPor:
          recebidoPor.trim() ||
          (formaRepasse === 'Pix' ? 'Conta Santuário' : 'Tesouraria'),
        comprovantePixId,
        comprovanteFile: file,
        conferidoTesouraria: formaRepasse === 'Pix',
        observacoes,
      });
      setDoadorDescricao('');
      setValor('');
      setComprovantePixId('');
      setObservacoes('');
      setFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar entrada.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#9e321c]">
            {subTab === 'extras' ? 'Ingressos Extra-Carnê' : 'Despesas da Obra'}
          </h1>
          <p className="text-xs text-slate-500">
            {subTab === 'extras'
              ? 'Entradas fora dos carnês: caixinha, doações ao padre, QR Code, eventos e ofertas avulsas'
              : 'Pagamentos realizados para Energia Solar, Refrigeração e materiais da obra'}
          </p>
        </div>

        {onCreateDespesa && (
          <div className="flex w-full rounded-lg border border-[#d6c5b3] bg-white p-1 text-xs sm:inline-flex sm:w-auto">
            <button
              type="button"
              onClick={() => {
                setError('');
                setSubTab('extras');
              }}
              className={`flex-1 rounded-md px-3 py-1.5 text-center font-semibold sm:flex-initial ${
                subTab === 'extras'
                  ? 'bg-[#9e321c] text-white'
                  : 'text-[#6b4c43] hover:bg-[#faf6f0]'
              }`}
            >
              Entradas Extra ({extras.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setError('');
                setSubTab('despesas');
              }}
              className={`flex-1 rounded-md px-3 py-1.5 text-center font-semibold sm:flex-initial ${
                subTab === 'despesas'
                  ? 'bg-[#9e321c] text-white'
                  : 'text-[#6b4c43] hover:bg-[#faf6f0]'
              }`}
            >
              Despesas da Obra ({despesas.length})
            </button>
          </div>
        )}
      </div>

      {subTab === 'despesas' && onCreateDespesa ? (
        <div className="space-y-5">
          {!readOnly && (
            <form
              onSubmit={handleSubmitDespesa}
              className="space-y-4 rounded-xl border border-[#eadfd3] bg-white p-5"
            >
              <h2 className="text-sm font-semibold text-[#742010]">
                Lançar Pagamento / Despesa da Obra
              </h2>
              {error && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
                <input
                  type="date"
                  required
                  value={despData}
                  onChange={(e) => setDespData(e.target.value)}
                  className="rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm"
                />
                <select
                  value={despCat}
                  onChange={(e) => setDespCat(e.target.value as CategoriaDespesa)}
                  className="rounded-lg border border-[#d6c5b3] bg-white px-3 py-2 text-sm"
                >
                  {CATEGORIAS_DESPESA.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Descrição da despesa"
                  value={despDesc}
                  onChange={(e) => setDespDesc(e.target.value)}
                  className="rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm sm:col-span-2"
                />
                <input
                  type="text"
                  placeholder="Fornecedor"
                  value={despForn}
                  onChange={(e) => setDespForn(e.target.value)}
                  className="rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  required
                  placeholder="Valor (R$)"
                  value={despValor}
                  onChange={(e) => setDespValor(e.target.value)}
                  className="rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm"
                />
                <select
                  value={despForma}
                  onChange={(e) => setDespForma(e.target.value as FormaPagamentoDespesa)}
                  className="rounded-lg border border-[#d6c5b3] bg-white px-3 py-2 text-sm"
                >
                  {FORMAS_PAGAMENTO_DESPESA.map((fp) => (
                    <option key={fp} value={fp}>
                      {fp}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Observações / NF"
                  value={despObs}
                  onChange={(e) => setDespObs(e.target.value)}
                  className="rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm sm:col-span-2 lg:col-span-4"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#9e321c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#742010] disabled:opacity-50 sm:col-span-2 lg:col-span-1"
                >
                  <Plus className="h-4 w-4" />
                  Registrar Despesa
                </button>
              </div>
            </form>
          )}

          {/* Cartões Responsivos Despesas (<1024px) */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
            {despesas.length === 0 ? (
              <div className="col-span-full rounded-xl border border-[#eadfd3] bg-white px-4 py-8 text-center text-xs text-[#6b4c43]">
                Nenhuma despesa lançada até o momento.
              </div>
            ) : (
              despesas.map((d) => (
                <div
                  key={`card-desp-${d.id}`}
                  className="flex flex-col justify-between gap-2.5 rounded-xl border border-[#eadfd3] bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[#742010]">
                        {d.categoria} · {formatDateBR(d.dataDespesa)}
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-[#2b1410]">
                        {d.descricao}
                      </div>
                      {d.fornecedor && (
                        <div className="text-xs text-[#6b4c43]">{d.fornecedor}</div>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="tabular-nums text-sm font-bold text-rose-700">
                        {formatCurrency(d.valor)}
                      </div>
                      <div className="text-[11px] text-slate-500">{d.formaPagamento}</div>
                    </div>
                  </div>
                  {!readOnly && onDeleteDespesa && (
                    <div className="flex justify-end border-t border-slate-100 pt-2">
                      <button
                        type="button"
                        onClick={() => setConfirmTarget({ kind: 'despesa', item: d })}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remover
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="hidden overflow-hidden rounded-xl border border-[#eadfd3] bg-white lg:block">
            {/* Cartões Responsivos Entradas Extra (<1024px) */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
          {filtered.length === 0 ? (
            <div className="col-span-full rounded-xl border border-slate-100 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
              Nenhum ingresso extra-carnê registrado neste filtro.
            </div>
          ) : (
            filtered.map((e) => (
              <div
                key={`card-extra-${e.id}`}
                className="flex flex-col justify-between gap-2.5 rounded-xl border border-[#eadfd3] bg-[#faf6f0]/50 p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="tabular-nums font-bold text-[#b54128]">
                        {formatExtraId(e.codigoSequencial)}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="tabular-nums text-slate-500">
                        {formatDateBR(e.dataEntrada)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-800">
                      {e.origemCanal}
                    </div>
                    <div className="text-xs text-slate-600">
                      {e.doadorDescricao || 'Sem descrição adicional'}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="tabular-nums text-base font-bold text-[#9e321c]">
                      {formatCurrency(e.valor)}
                    </div>
                    <span
                      className={`mt-1 inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ${
                        e.formaRepasse === 'Pix'
                          ? 'bg-teal-50 text-teal-800'
                          : 'bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      {e.formaRepasse}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[#eadfd3] pt-2 text-xs">
                  <span className="truncate text-slate-600">
                    Por: {e.recebidoPor || '—'}
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() =>
                        onToggleConferido(e.id, !e.conferidoTesouraria)
                      }
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium disabled:opacity-80 ${
                        e.conferidoTesouraria
                          ? 'bg-emerald-50 text-emerald-800'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {e.conferidoTesouraria ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Conferido
                        </>
                      ) : (
                        <>
                          <Clock className="h-3.5 w-3.5" />
                          {readOnly ? 'A conferir' : 'Conferir'}
                        </>
                      )}
                    </button>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => setConfirmTarget({ kind: 'extra', item: e })}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                        title="Excluir ingresso"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden overflow-x-auto lg:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#eadfd3] bg-[#faf6f0] text-[#6b4c43]">
                    <th className="px-3 py-2.5 font-semibold">Data</th>
                    <th className="px-3 py-2.5 font-semibold">Categoria</th>
                    <th className="px-3 py-2.5 font-semibold">Descrição / Fornecedor</th>
                    <th className="px-3 py-2.5 font-semibold">Forma</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Valor</th>
                    {!readOnly && onDeleteDespesa && <th className="px-3 py-2.5" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1e7dc]">
                  {despesas.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[#6b4c43]">
                        Nenhuma despesa lançada até o momento.
                      </td>
                    </tr>
                  ) : (
                    despesas.map((d) => (
                      <tr key={d.id} className="hover:bg-[#faf6f0]/70">
                        <td className="px-3 py-2.5 tabular-nums">{formatDateBR(d.dataDespesa)}</td>
                        <td className="px-3 py-2.5 font-medium text-[#742010]">{d.categoria}</td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-[#2b1410]">{d.descricao}</div>
                          {d.fornecedor && (
                            <div className="text-[11px] text-[#6b4c43]">{d.fornecedor}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">{d.formaPagamento}</td>
                        <td className="px-3 py-2.5 text-right font-bold text-rose-700 tabular-nums">
                          {formatCurrency(d.valor)}
                        </td>
                        {!readOnly && onDeleteDespesa && (
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setConfirmTarget({ kind: 'despesa', item: d })}
                              className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[#eadfd3] bg-white p-3.5">
          <div className="text-xs text-slate-500">Total Extra-Carnê</div>
          <div className="tabular-nums mt-1 text-lg font-bold text-[#b54128]">
            {formatCurrency(totals.total)}
          </div>
        </div>
        <div className="rounded-xl border border-[#eadfd3] bg-white p-3.5">
          <div className="text-xs text-slate-500">Extra-Carnê (Pix)</div>
          <div className="tabular-nums mt-1 text-lg font-bold text-[#9e321c]">
            {formatCurrency(totals.pix)}
          </div>
        </div>
        <div className="rounded-xl border border-[#eadfd3] bg-white p-3.5">
          <div className="text-xs text-slate-500">Extra-Carnê (Espécie)</div>
          <div className="tabular-nums mt-1 text-lg font-bold text-emerald-800">
            {formatCurrency(totals.dinheiro)}
          </div>
        </div>
      </div>

      {/* Formulário de Nova Entrada Extra-Carnê */}
      {!readOnly && (
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-[#eadfd3] bg-white p-4 sm:p-5"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-[#9e321c]">
          <Plus className="h-4 w-4 text-[#b54128]" />
          Registrar ingresso extra-carnê
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Data da entrada
            </label>
            <input
              type="date"
              required
              value={dataEntrada}
              onChange={(e) => setDataEntrada(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Origem / Canal
            </label>
            <select
              value={origemCanal}
              onChange={(e) => setOrigemCanal(e.target.value as CanalExtra)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {CANAIS_EXTRA.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Valor (R$)
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="0,00"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Forma de repasse
            </label>
            <select
              value={formaRepasse}
              onChange={(e) => setFormaRepasse(e.target.value as FormaRepasse)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="Dinheiro">Dinheiro</option>
              <option value="Pix">Pix</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Doador / Descrição (opcional)
            </label>
            <input
              type="text"
              placeholder="Ex: Coleta missa das 19h"
              value={doadorDescricao}
              onChange={(e) => setDoadorDescricao(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Recebido por
            </label>
            <input
              type="text"
              placeholder="Ex: Pe. João / Tesouraria"
              value={recebidoPor}
              onChange={(e) => setRecebidoPor(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              {formaRepasse === 'Pix' ? 'ID Comprovante Pix / Obs.' : 'Observações'}
            </label>
            <input
              type="text"
              placeholder="Opcional"
              value={formaRepasse === 'Pix' ? comprovantePixId : observacoes}
              onChange={(e) =>
                formaRepasse === 'Pix'
                  ? setComprovantePixId(e.target.value)
                  : setObservacoes(e.target.value)
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {isSupabaseMode && formaRepasse === 'Pix' && (
          <div>
            <input
              type="file"
              accept="image/*,.pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="w-full max-w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-[#faf6f0] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#742010]"
            />
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#b54128] px-4 py-2 text-sm font-semibold text-white hover:bg-[#8b2d19] disabled:opacity-50 sm:w-auto"
          >
            <Check className="h-4 w-4" />
            {submitting ? 'Registrando...' : 'Adicionar ingresso'}
          </button>
        </div>
      </form>
      )}

      {/* Filtro e Lista */}
      <div className="space-y-3 rounded-xl border border-[#eadfd3] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCanalFilter('todos')}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                canalFilter === 'todos'
                  ? 'bg-[#b54128] text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              Todos os canais ({extras.length})
            </button>
            {CANAIS_EXTRA.map((canal) => (
              <button
                key={canal}
                type="button"
                onClick={() => setCanalFilter(canal)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                  canalFilter === canal
                    ? 'bg-[#b54128] text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {canal}
              </button>
            ))}
          </div>
        </div>

        {/* Cartões Responsivos Entradas Extra (<1024px) */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
          {filtered.length === 0 ? (
            <div className="col-span-full rounded-xl border border-slate-100 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
              Nenhum ingresso extra-carnê registrado neste filtro.
            </div>
          ) : (
            filtered.map((e) => (
              <div
                key={`card-extra-${e.id}`}
                className="flex flex-col justify-between gap-2.5 rounded-xl border border-[#eadfd3] bg-[#faf6f0]/50 p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="tabular-nums font-bold text-[#b54128]">
                        {formatExtraId(e.codigoSequencial)}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="tabular-nums text-slate-500">
                        {formatDateBR(e.dataEntrada)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-800">
                      {e.origemCanal}
                    </div>
                    <div className="text-xs text-slate-600">
                      {e.doadorDescricao || 'Sem descrição adicional'}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="tabular-nums text-base font-bold text-[#9e321c]">
                      {formatCurrency(e.valor)}
                    </div>
                    <span
                      className={`mt-1 inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ${
                        e.formaRepasse === 'Pix'
                          ? 'bg-teal-50 text-teal-800'
                          : 'bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      {e.formaRepasse}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[#eadfd3] pt-2 text-xs">
                  <span className="truncate text-slate-600">
                    Por: {e.recebidoPor || '—'}
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() =>
                        onToggleConferido(e.id, !e.conferidoTesouraria)
                      }
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium disabled:opacity-80 ${
                        e.conferidoTesouraria
                          ? 'bg-emerald-50 text-emerald-800'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {e.conferidoTesouraria ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Conferido
                        </>
                      ) : (
                        <>
                          <Clock className="h-3.5 w-3.5" />
                          {readOnly ? 'A conferir' : 'Conferir'}
                        </>
                      )}
                    </button>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => setConfirmTarget({ kind: 'extra', item: e })}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                        title="Excluir ingresso"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-[#faf6f0] text-xs font-semibold text-slate-600">
                <th className="px-3 py-2.5">ID</th>
                <th className="px-3 py-2.5">Data</th>
                <th className="px-3 py-2.5">Origem / Canal</th>
                <th className="px-3 py-2.5">Doador / Descrição</th>
                <th className="px-3 py-2.5 text-right">Valor</th>
                <th className="px-3 py-2.5">Repasse</th>
                <th className="px-3 py-2.5">Recebido por</th>
                <th className="px-3 py-2.5">Caixa</th>
                {!readOnly && <th className="px-3 py-2.5 text-right">Ações</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-sm text-slate-500">
                    Nenhum ingresso extra-carnê registrado neste filtro.
                  </td>
                </tr>
              ) : (
                filtered.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="tabular-nums px-3 py-2.5 font-semibold text-[#b54128]">
                      {formatExtraId(e.codigoSequencial)}
                    </td>
                    <td className="tabular-nums px-3 py-2.5 text-slate-700">
                      {formatDateBR(e.dataEntrada)}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-800">
                      {e.origemCanal}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {e.doadorDescricao || '—'}
                    </td>
                    <td className="tabular-nums px-3 py-2.5 text-right font-semibold text-[#9e321c]">
                      {formatCurrency(e.valor)}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${
                          e.formaRepasse === 'Pix'
                            ? 'bg-teal-50 text-teal-800'
                            : 'bg-emerald-50 text-emerald-800'
                        }`}
                      >
                        {e.formaRepasse}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">
                      {e.recebidoPor || '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() =>
                          onToggleConferido(e.id, !e.conferidoTesouraria)
                        }
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium disabled:opacity-80 ${
                          e.conferidoTesouraria
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {e.conferidoTesouraria ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Conferido
                          </>
                        ) : (
                          <>
                            <Clock className="h-3.5 w-3.5" />
                            {readOnly ? 'A conferir' : 'Conferir'}
                          </>
                        )}
                      </button>
                    </td>
                    {!readOnly && (
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setConfirmTarget({ kind: 'extra', item: e })}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                          title="Excluir ingresso"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
              </tbody>
            </table>
          </div>
        </div>
      </>
      )}

      <ConfirmDialog
        open={confirmTarget !== null}
        title={
          confirmTarget?.kind === 'despesa'
            ? 'Remover despesa da obra?'
            : 'Remover ingresso extra-carnê?'
        }
        description={
          confirmTarget?.kind === 'despesa'
            ? `Tem certeza que deseja excluir a despesa "${confirmTarget.item.descricao}" no valor de ${formatCurrency(confirmTarget.item.valor)}?`
            : confirmTarget?.kind === 'extra'
              ? `Tem certeza que deseja excluir o registro ${formatExtraId(confirmTarget.item.codigoSequencial)} (${confirmTarget.item.origemCanal}) de ${formatCurrency(confirmTarget.item.valor)}?`
              : ''
        }
        confirmLabel="Sim, remover"
        tone="danger"
        loading={confirmLoading}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

