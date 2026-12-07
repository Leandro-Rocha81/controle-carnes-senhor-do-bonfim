import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Clock, Plus, Trash2 } from 'lucide-react';
import {
  CANAIS_EXTRA,
  CanalExtra,
  FormaRepasse,
  IngressoExtra,
} from '../types/domain';
import { CreateExtraInput } from '../services/repository';
import { formatCurrency, formatDateBR, formatExtraId, todayISO } from '../utils/formatters';

interface ExtraCarneViewProps {
  extras: IngressoExtra[];
  isSupabaseMode: boolean;
  onCreateExtra: (input: CreateExtraInput) => Promise<void>;
  onToggleConferido: (id: string, conferido: boolean) => Promise<void>;
  onDeleteExtra: (id: string) => Promise<void>;
}

export function ExtraCarneView({
  extras,
  isSupabaseMode,
  onCreateExtra,
  onToggleConferido,
  onDeleteExtra,
}: ExtraCarneViewProps) {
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
      <div>
        <h1 className="text-xl font-bold text-[#9e321c]">
          Ingressos Extra-Carnê
        </h1>
        <p className="text-xs text-slate-500">
          Entradas fora dos 100 carnês: caixinha, doações ao padre, QR Code, eventos e ofertas avulsas
        </p>
      </div>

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
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-[#eadfd3] bg-white p-5"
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

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
              className="text-xs text-slate-600"
            />
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#b54128] px-4 py-2 text-sm font-semibold text-white hover:bg-[#8b2d19] disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            {submitting ? 'Registrando...' : 'Adicionar ingresso'}
          </button>
        </div>
      </form>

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

        <div className="overflow-x-auto">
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
                <th className="px-3 py-2.5 text-right">Ações</th>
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
                        onClick={() =>
                          onToggleConferido(e.id, !e.conferidoTesouraria)
                        }
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ${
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
                            Conferir
                          </>
                        )}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Remover ${formatExtraId(e.codigoSequencial)} (${formatCurrency(e.valor)})?`,
                            )
                          ) {
                            void onDeleteExtra(e.id);
                          }
                        }}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                        title="Excluir ingresso"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

