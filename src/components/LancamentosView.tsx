import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { CarneComputado, LancamentoCarne } from '../types/domain';
import { getComprovanteSignedUrl } from '../services/repository';
import {
  formatCarneNumber,
  formatCurrency,
  formatDateBR,
  formatSeqId,
} from '../utils/formatters';
import { ConfirmDialog } from './ConfirmDialog';

interface LancamentosViewProps {
  lancamentos: LancamentoCarne[];
  carnes: CarneComputado[];
  readOnly?: boolean;
  embedded?: boolean;
  onOpenBaixa: () => void;
  onToggleConferido: (id: string, conferido: boolean) => Promise<void>;
  onEdit?: (id: string) => void;
  onDelete: (id: string) => Promise<void>;
}

export function LancamentosView({
  lancamentos,
  carnes,
  readOnly = false,
  embedded = false,
  onOpenBaixa,
  onToggleConferido,
  onEdit,
  onDelete,
}: LancamentosViewProps) {
  const [search, setSearch] = useState('');
  const [formaFilter, setFormaFilter] = useState<'todas' | 'Pix' | 'Dinheiro'>('todas');
  const [conferenciaFilter, setConferenciaFilter] = useState<'todos' | 'pendentes'>('todos');
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<LancamentoCarne | null>(null);
  const [deleting, setDeleting] = useState(false);

  const carneById = useMemo(
    () => new Map(carnes.map((c) => [c.id, c])),
    [carnes],
  );

  const totals = useMemo(() => {
    let total = 0;
    let pix = 0;
    let dinheiro = 0;
    let pendenteDinheiro = 0;
    for (const l of lancamentos) {
      total += l.valorPago;
      if (l.formaRepasse === 'Pix') pix += l.valorPago;
      else {
        dinheiro += l.valorPago;
        if (!l.conferidoTesouraria) pendenteDinheiro += l.valorPago;
      }
    }
    return { total, pix, dinheiro, pendenteDinheiro };
  }, [lancamentos]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return lancamentos.filter((l) => {
      if (formaFilter !== 'todas' && l.formaRepasse !== formaFilter) return false;
      if (conferenciaFilter === 'pendentes' && l.conferidoTesouraria) return false;
      if (!q) return true;
      const carne = carneById.get(l.carneId);
      const nome = carne?.contribuinteNome.toLowerCase() ?? '';
      return (
        formatSeqId(l.codigoSequencial).includes(q) ||
        formatCarneNumber(l.numeroCarne).includes(q) ||
        nome.includes(q) ||
        l.comprovantePixId.toLowerCase().includes(q) ||
        l.recebidoPor.toLowerCase().includes(q)
      );
    });
  }, [lancamentos, formaFilter, conferenciaFilter, search, carneById]);

  const handleOpenAttachment = async (path: string) => {
    const url = await getComprovanteSignedUrl(path);
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteItem) return;
    setDeleting(true);
    try {
      await onDelete(confirmDeleteItem.id);
      setConfirmDeleteItem(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {!embedded && (
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-xl font-bold text-[#9e321c]">
              Diário de Lançamentos dos Carnês
            </h1>
            <p className="text-xs text-slate-500">
              Pagamentos de parcelas (01 a 12) vinculados aos carnês da campanha
            </p>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={onOpenBaixa}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#9e321c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#742010]"
            >
              <Plus className="h-4 w-4" />
              Novo lançamento
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#eadfd3] bg-white p-3.5">
          <div className="text-xs text-slate-500">Total Carnês</div>
          <div className="tabular-nums mt-1 text-lg font-bold text-[#9e321c]">
            {formatCurrency(totals.total)}
          </div>
        </div>
        <div className="rounded-xl border border-[#eadfd3] bg-white p-3.5">
          <div className="text-xs text-slate-500">Total Pix (Carnês)</div>
          <div className="tabular-nums mt-1 text-lg font-bold text-[#b54128]">
            {formatCurrency(totals.pix)}
          </div>
        </div>
        <div className="rounded-xl border border-[#eadfd3] bg-white p-3.5">
          <div className="text-xs text-slate-500">Total Dinheiro (Carnês)</div>
          <div className="tabular-nums mt-1 text-lg font-bold text-emerald-800">
            {formatCurrency(totals.dinheiro)}
          </div>
        </div>
        <div className="rounded-xl border border-[#eadfd3] bg-white p-3.5">
          <div className="text-xs text-slate-500">Dinheiro a conferir</div>
          <div className="tabular-nums mt-1 text-lg font-bold text-amber-700">
            {formatCurrency(totals.pendenteDinheiro)}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-[#eadfd3] bg-white p-4 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por carnê, contribuinte, comprovante Pix ou recebedor..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-[#9e321c] focus:outline-none"
          />
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:items-center">
          <select
            value={formaFilter}
            onChange={(e) => setFormaFilter(e.target.value as 'todas' | 'Pix' | 'Dinheiro')}
            aria-label="Filtrar por forma de repasse"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="todas">Pix e Dinheiro</option>
            <option value="Pix">Somente Pix</option>
            <option value="Dinheiro">Somente Dinheiro</option>
          </select>
          <select
            value={conferenciaFilter}
            onChange={(e) => setConferenciaFilter(e.target.value as 'todos' | 'pendentes')}
            aria-label="Filtrar por status de conferência"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="todos">Todos os status de caixa</option>
            <option value="pendentes">Pendentes de conferência</option>
          </select>
        </div>
      </div>

      {/* Cartões Responsivos para Celular e Tablet (<1024px) */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
        {filtered.length === 0 ? (
          <div className="col-span-full rounded-xl border border-[#eadfd3] bg-white px-4 py-8 text-center text-sm text-slate-500">
            Nenhum lançamento encontrado.
          </div>
        ) : (
          filtered.map((l) => {
            const carne = carneById.get(l.carneId);
            return (
              <div
                key={`card-${l.id}`}
                className="flex flex-col justify-between gap-2.5 rounded-xl border border-[#eadfd3] bg-white p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="tabular-nums font-semibold text-slate-500">
                        {formatSeqId(l.codigoSequencial)}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="tabular-nums font-bold text-[#9e321c]">
                        Carnê {formatCarneNumber(l.numeroCarne)}
                      </span>
                      <span className="tabular-nums rounded bg-[#faf6f0] px-1.5 py-0.5 text-[11px] font-medium text-[#742010]">
                        Parc. {String(l.numeroParcela).padStart(2, '0')}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-sm font-semibold text-slate-800">
                      {carne?.contribuinteNome || (
                        <span className="font-normal italic text-slate-400">Sem nome</span>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="tabular-nums text-base font-bold text-[#9e321c]">
                      {formatCurrency(l.valorPago)}
                    </div>
                    <div className="tabular-nums text-[11px] text-slate-500">
                      {formatDateBR(l.dataPagamento)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span
                    className={`inline-flex rounded-md px-2 py-0.5 font-medium ${
                      l.formaRepasse === 'Pix'
                        ? 'bg-teal-50 text-teal-800'
                        : 'bg-emerald-50 text-emerald-800'
                    }`}
                  >
                    {l.formaRepasse}
                  </span>
                  <span>Por: {l.recebidoPor || '—'}</span>
                  {l.comprovantePixId && (
                    <span className="text-[11px] text-slate-400">
                      ID: {l.comprovantePixId}
                    </span>
                  )}
                  {l.comprovantePath && (
                    <button
                      type="button"
                      onClick={() => handleOpenAttachment(l.comprovantePath)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#b54128] hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Ver anexo
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() =>
                      onToggleConferido(l.id, !l.conferidoTesouraria)
                    }
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium disabled:opacity-80 ${
                      l.conferidoTesouraria
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                    }`}
                  >
                    {l.conferidoTesouraria ? (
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
                    <div className="flex items-center gap-1.5">
                      {onEdit && (
                        <button
                          type="button"
                          onClick={() => onEdit(l.id)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[#d6c5b3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#742010] hover:bg-[#fdf6dc]"
                          title="Alterar valor da parcela"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Editar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteItem(l)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                        title="Estornar lançamento"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Estornar
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Tabela Desktop (>=1024px) */}
      <div className="hidden overflow-hidden rounded-xl border border-[#eadfd3] bg-white lg:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-[#faf6f0] text-xs font-semibold text-slate-600">
                <th className="px-3 py-2.5">ID</th>
                <th className="px-3 py-2.5">Data</th>
                <th className="px-3 py-2.5">Carnê</th>
                <th className="px-3 py-2.5">Contribuinte</th>
                <th className="px-3 py-2.5 text-center">Parc.</th>
                <th className="px-3 py-2.5 text-right">Valor</th>
                <th className="px-3 py-2.5">Repasse</th>
                <th className="px-3 py-2.5">Recebido por / Pix</th>
                <th className="px-3 py-2.5">Caixa</th>
                {!readOnly && <th className="px-3 py-2.5 text-right">Ações</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-sm text-slate-500">
                    Nenhum lançamento encontrado.
                  </td>
                </tr>
              ) : (
                filtered.map((l) => {
                  const carne = carneById.get(l.carneId);
                  return (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="tabular-nums px-3 py-2.5 font-medium text-slate-500">
                        {formatSeqId(l.codigoSequencial)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-slate-700">
                        {formatDateBR(l.dataPagamento)}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 font-semibold text-[#9e321c]">
                        {formatCarneNumber(l.numeroCarne)}
                      </td>
                      <td className="px-3 py-2.5 text-slate-800">
                        {carne?.contribuinteNome || (
                          <span className="italic text-slate-400">Sem nome</span>
                        )}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-center font-medium">
                        {String(l.numeroParcela).padStart(2, '0')}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 text-right font-semibold text-[#9e321c]">
                        {formatCurrency(l.valorPago)}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${
                            l.formaRepasse === 'Pix'
                              ? 'bg-teal-50 text-teal-800'
                              : 'bg-emerald-50 text-emerald-800'
                          }`}
                        >
                          {l.formaRepasse}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">
                        <div>{l.recebidoPor || '—'}</div>
                        {l.comprovantePixId && (
                          <div className="text-[11px] text-slate-400">
                            ID: {l.comprovantePixId}
                          </div>
                        )}
                        {l.comprovantePath && (
                          <button
                            type="button"
                            onClick={() => handleOpenAttachment(l.comprovantePath)}
                            className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#b54128] hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Ver anexo
                          </button>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          disabled={readOnly}
                          onClick={() =>
                            onToggleConferido(l.id, !l.conferidoTesouraria)
                          }
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium disabled:opacity-80 ${
                            l.conferidoTesouraria
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                          }`}
                        >
                          {l.conferidoTesouraria ? (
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
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {onEdit && (
                              <button
                                type="button"
                                onClick={() => onEdit(l.id)}
                                className="rounded-md p-1.5 text-slate-500 hover:bg-[#fdf6dc] hover:text-[#742010]"
                                title="Alterar valor da parcela"
                                aria-label="Alterar valor da parcela"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteItem(l)}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                              title="Estornar lançamento"
                              aria-label="Estornar lançamento"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteItem !== null}
        title="Estornar lançamento de parcela?"
        description={
          confirmDeleteItem
            ? `Tem certeza que deseja estornar a Parcela ${String(confirmDeleteItem.numeroParcela).padStart(2, '0')} do Carnê ${formatCarneNumber(confirmDeleteItem.numeroCarne)} no valor de ${formatCurrency(confirmDeleteItem.valorPago)}?`
            : ''
        }
        confirmLabel="Sim, estornar"
        tone="danger"
        loading={deleting}
        onCancel={() => setConfirmDeleteItem(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

