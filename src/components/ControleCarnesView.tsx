import React, { useMemo, useState } from 'react';
import {
  Check,
  MessageCircle,
  Plus,
  Printer,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import {
  Campanha,
  Carne,
  CarneComputado,
  FAIXAS_SUGERIDAS,
  LancamentoCarne,
  StatusCategoria,
} from '../types/domain';
import {
  buildWhatsAppUrl,
  formatCurrency,
  formatDateBR,
  todayISO,
} from '../utils/formatters';
import { StatusBadge } from './StatusBadge';

interface ControleCarnesViewProps {
  campanha: Campanha;
  carnes: CarneComputado[];
  lancamentos: LancamentoCarne[];
  statusFilter: StatusCategoria | 'todos';
  onStatusFilterChange: (f: StatusCategoria | 'todos') => void;
  onSaveCarne: (carneId: string, patch: Partial<Carne>) => Promise<void>;
  onOpenBaixa: (carneId: string, parcela?: number) => void;
}

const FILTER_TABS: Array<{ id: StatusCategoria | 'todos'; label: string }> = [
  { id: 'todos', label: 'Todos (100)' },
  { id: 'disponivel', label: 'Disponíveis' },
  { id: 'sem_pagto', label: 'Sem pagto' },
  { id: 'atrasado', label: 'Atrasados' },
  { id: 'parcial', label: 'Parciais' },
  { id: 'faltando_1', label: 'Faltando 1' },
  { id: 'quitado', label: 'Quitados' },
  { id: 'devolvido', label: 'Devolvidos' },
];

export function ControleCarnesView({
  campanha,
  carnes,
  lancamentos,
  statusFilter,
  onStatusFilterChange,
  onSaveCarne,
  onOpenBaixa,
}: ControleCarnesViewProps) {
  const [search, setSearch] = useState('');
  const [faixaFilter, setFaixaFilter] = useState<string>('todas');
  const [selectedCarneId, setSelectedCarneId] = useState<string | null>(null);

  // Estado do formulário lateral
  const [nomeDraft, setNomeDraft] = useState('');
  const [telDraft, setTelDraft] = useState('');
  const [valorDraft, setValorDraft] = useState('');
  const [entregaDraft, setEntregaDraft] = useState('');
  const [manualDraft, setManualDraft] = useState('');
  const [obsDraft, setObsDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const selectedCarne = useMemo(
    () => carnes.find((c) => c.id === selectedCarneId) ?? null,
    [carnes, selectedCarneId],
  );

  const openDrawer = (c: CarneComputado) => {
    setSelectedCarneId(c.id);
    setNomeDraft(c.contribuinteNome);
    setTelDraft(c.telefone);
    setValorDraft(c.valorSugerido !== null ? String(c.valorSugerido) : '');
    setEntregaDraft(c.dataEntrega || '');
    setManualDraft(c.statusManual);
    setObsDraft(c.observacoes);
    setSavedNotice(false);
  };

  const filteredCarnes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return carnes.filter((c) => {
      if (statusFilter !== 'todos' && c.statusCategoria !== statusFilter) {
        return false;
      }
      if (faixaFilter !== 'todas') {
        if (faixaFilter === 'outros') {
          if (
            c.valorSugerido === null ||
            FAIXAS_SUGERIDAS.includes(c.valorSugerido as 30 | 50 | 100 | 150)
          ) {
            return false;
          }
        } else if (faixaFilter === 'sem_valor') {
          if (c.valorSugerido !== null) return false;
        } else {
          if (c.valorSugerido !== Number(faixaFilter)) return false;
        }
      }
      if (!q) return true;
      return (
        c.numeroFormatado.includes(q) ||
        String(c.numero) === q ||
        c.contribuinteNome.toLowerCase().includes(q) ||
        c.telefone.toLowerCase().includes(q)
      );
    });
  }, [carnes, statusFilter, faixaFilter, search]);

  const carneLancamentos = useMemo(() => {
    if (!selectedCarne) return [];
    return lancamentos
      .filter((l) => l.carneId === selectedCarne.id)
      .sort((a, b) => a.numeroParcela - b.numeroParcela || a.dataPagamento.localeCompare(b.dataPagamento));
  }, [lancamentos, selectedCarne]);

  const handleSaveDrawer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCarne) return;
    setSaving(true);
    setSavedNotice(false);
    try {
      const parsedVal = valorDraft.trim() ? Number(valorDraft.replace(',', '.')) : null;
      await onSaveCarne(selectedCarne.id, {
        contribuinteNome: nomeDraft,
        telefone: telDraft,
        valorSugerido: parsedVal !== null && Number.isFinite(parsedVal) ? parsedVal : null,
        dataEntrega: entregaDraft || (nomeDraft.trim() ? todayISO() : ''),
        statusManual: manualDraft,
        observacoes: obsDraft,
      });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  const buildWhatsAppLinkForCarne = (c: CarneComputado): string | null => {
    const firstName = c.contribuinteNome.trim().split(/\s+/)[0] || 'irmão(ã)';
    if (c.statusCategoria === 'atrasado' || c.statusCategoria === 'sem_pagto') {
      const msg = `Paz e bem, ${firstName}! Passando para lembrar com carinho do Carnê Nº ${c.numeroFormatado} da campanha ${campanha.nome} (${campanha.paroquiaNome}). Você já contribuiu com ${c.parcelasPagas}/12 parcela(s). Caso já tenha feito o Pix, por favor nos envie o comprovante. Deus abençoe!`;
      return buildWhatsAppUrl(c.telefone, msg);
    }
    const msg = `Paz e bem, ${firstName}! Confirmamos o registro de ${c.parcelasPagas}/12 parcela(s) do seu Carnê Nº ${c.numeroFormatado} (${formatCurrency(c.totalPago)} arrecadados) para a campanha ${campanha.nome}. Muito obrigado pela sua generosidade!`;
    return buildWhatsAppUrl(c.telefone, msg);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-[#9e321c]">
            Controle dos {campanha.qtdCarnes} Carnês
          </h1>
          <p className="text-xs text-slate-500">
            Clique em um contribuinte para editar cadastro ou clique direto em uma parcela em aberto para dar baixa
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            const firstAvailable = carnes.find((c) => c.statusCategoria === 'disponivel');
            if (firstAvailable) openDrawer(firstAvailable);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#9e321c] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#742010]"
        >
          <UserPlus className="h-4 w-4" />
          Entregar próximo carnê livre
        </button>
      </div>

      {/* Filtros e Busca */}
      <div className="space-y-3 rounded-xl border border-[#eadfd3] bg-white p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por Nº do carnê (ex: 015), nome do contribuinte ou telefone..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-[#9e321c] focus:outline-none"
            />
          </div>
          <select
            value={faixaFilter}
            onChange={(e) => setFaixaFilter(e.target.value)}
            aria-label="Filtrar por faixa de valor"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#9e321c] focus:outline-none"
          >
            <option value="todas">Todas as faixas</option>
            {FAIXAS_SUGERIDAS.map((v) => (
              <option key={v} value={String(v)}>
                Faixa R$ {v},00
              </option>
            ))}
            <option value="outros">Outros valores</option>
            <option value="sem_valor">Sem valor definido</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {FILTER_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            const count =
              tab.id === 'todos'
                ? carnes.length
                : carnes.filter((c) => c.statusCategoria === tab.id).length;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onStatusFilterChange(tab.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-[#9e321c] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label} <span className="opacity-75">({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tabela principal dos 100 Carnês */}
      <div className="overflow-hidden rounded-xl border border-[#eadfd3] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-[#faf6f0] text-xs font-semibold text-slate-600">
                <th className="sticky left-0 z-10 bg-[#faf6f0] px-3 py-2.5">Nº</th>
                <th className="min-w-[180px] px-3 py-2.5">Contribuinte</th>
                <th className="px-3 py-2.5 text-right">Mensal</th>
                <th className="px-3 py-2.5 text-right">Pago / Prev. 12x</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Últ. Pagto</th>
                <th className="min-w-[260px] px-3 py-2.5">Parcelas (01 a 12)</th>
                <th className="px-3 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCarnes.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-sm text-slate-500">
                    Nenhum carnê encontrado para este filtro.
                  </td>
                </tr>
              ) : (
                filteredCarnes.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/80">
                    <td className="sticky left-0 z-10 bg-white px-3 py-2.5 font-semibold text-[#9e321c] tabular-nums">
                      <button
                        type="button"
                        onClick={() => openDrawer(c)}
                        className="hover:underline"
                      >
                        {c.numeroFormatado}
                      </button>
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => openDrawer(c)}
                        className="text-left"
                      >
                        <div className="font-medium text-slate-800">
                          {c.contribuinteNome || (
                            <span className="italic text-slate-400">Não entregue</span>
                          )}
                        </div>
                        {c.telefone && (
                          <div className="text-xs text-slate-500">{c.telefone}</div>
                        )}
                      </button>
                    </td>
                    <td className="tabular-nums px-3 py-2.5 text-right text-slate-700">
                      {c.valorSugerido !== null ? formatCurrency(c.valorSugerido) : '—'}
                    </td>
                    <td className="tabular-nums px-3 py-2.5 text-right">
                      <div className="font-semibold text-[#9e321c]">
                        {formatCurrency(c.totalPago)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        de {formatCurrency(c.previsao12x)}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge label={c.statusCalculado} categoria={c.statusCategoria} />
                    </td>
                    <td className="tabular-nums px-3 py-2.5 text-xs text-slate-600">
                      {c.ultimoPagamento ? formatDateBR(c.ultimoPagamento) : '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="grid grid-cols-12 gap-1">
                        {c.parcelasValores.map((val, idx) => {
                          const pNum = idx + 1;
                          const paid = val > 0;
                          return (
                            <button
                              key={pNum}
                              type="button"
                              onClick={() => onOpenBaixa(c.id, pNum)}
                              title={
                                paid
                                  ? `Parcela ${pNum}: ${formatCurrency(val)} (clique para lançar ajuste)`
                                  : `Dar baixa na Parcela ${pNum} do Carnê ${c.numeroFormatado}`
                              }
                              className={`tabular-nums flex h-6 items-center justify-center rounded text-[10px] font-semibold transition ${
                                paid
                                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                  : 'border border-slate-200 bg-slate-50 text-slate-500 hover:border-[#9e321c] hover:text-[#9e321c]'
                              }`}
                            >
                              {pNum}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenBaixa(c.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-[#b54128] px-2 py-1 text-xs font-medium text-white hover:bg-[#8b2d19]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Baixa
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Drawer Lateral de Edição e Ficha do Carnê */}
      {selectedCarne && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
          <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-lg font-bold text-[#9e321c]">
                  Carnê Nº {selectedCarne.numeroFormatado}
                </h2>
                <div className="mt-1">
                  <StatusBadge
                    label={selectedCarne.statusCalculado}
                    categoria={selectedCarne.statusCategoria}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCarneId(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Fechar painel"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Ações Rápidas */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onOpenBaixa(selectedCarne.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#9e321c] px-3 py-2 text-xs font-semibold text-white hover:bg-[#742010]"
                >
                  <Plus className="h-4 w-4" />
                  Registrar pagamento
                </button>
                {(() => {
                  const waUrl = buildWhatsAppLinkForCarne(selectedCarne);
                  if (!waUrl) return null;
                  return (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      <MessageCircle className="h-4 w-4" />
                      {selectedCarne.statusCategoria === 'atrasado' ||
                      selectedCarne.statusCategoria === 'sem_pagto'
                        ? 'Lembrete no WhatsApp'
                        : 'Recibo no WhatsApp'}
                    </a>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-4 w-4" />
                  Imprimir ficha
                </button>
              </div>

              {/* Formulário de Cadastro */}
              <form onSubmit={handleSaveDrawer} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-sm font-semibold text-[#9e321c]">
                  Dados do contribuinte
                </h3>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Nome do contribuinte
                  </label>
                  <input
                    type="text"
                    value={nomeDraft}
                    onChange={(e) => setNomeDraft(e.target.value)}
                    placeholder="Deixe vazio se o carnê estiver disponível"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Telefone / WhatsApp
                    </label>
                    <input
                      type="text"
                      value={telDraft}
                      onChange={(e) => setTelDraft(e.target.value)}
                      placeholder="(75) 99999-9999"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Data da entrega
                    </label>
                    <input
                      type="date"
                      value={entregaDraft}
                      onChange={(e) => setEntregaDraft(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Valor sugerido mensal (R$)
                  </label>
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {FAIXAS_SUGERIDAS.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setValorDraft(String(v))}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                          Number(valorDraft) === v
                            ? 'border-[#9e321c] bg-[#9e321c] text-white'
                            : 'border-slate-300 bg-white text-slate-700'
                        }`}
                      >
                        R$ {v}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={valorDraft}
                    onChange={(e) => setValorDraft(e.target.value)}
                    placeholder="Outro valor mensal"
                    className="tabular-nums w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Status manual / Devolução (opcional)
                  </label>
                  <select
                    value={manualDraft}
                    onChange={(e) => setManualDraft(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Automático (recomendado)</option>
                    <option value="Devolvido">Devolvido</option>
                    <option value="Desistência">Desistência</option>
                    <option value="Cancelado">Cancelado</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Observações
                  </label>
                  <textarea
                    rows={2}
                    value={obsDraft}
                    onChange={(e) => setObsDraft(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  {savedNotice ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                      <Check className="h-4 w-4" />
                      Salvo com sucesso
                    </span>
                  ) : (
                    <span />
                  )}
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-[#9e321c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
                  >
                    {saving ? 'Salvando...' : 'Salvar ficha'}
                  </button>
                </div>
              </form>

              {/* Resumo das 12 Parcelas e Histórico */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#9e321c]">
                    Parcelas ({selectedCarne.parcelasPagas}/12)
                  </h3>
                  <span className="tabular-nums text-sm font-bold text-[#9e321c]">
                    Total pago: {formatCurrency(selectedCarne.totalPago)}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {selectedCarne.parcelasValores.map((val, idx) => {
                    const pNum = idx + 1;
                    const paid = val > 0;
                    return (
                      <button
                        key={pNum}
                        type="button"
                        onClick={() => onOpenBaixa(selectedCarne.id, pNum)}
                        className={`rounded-lg border p-2 text-left text-xs transition ${
                          paid
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-[#9e321c]'
                        }`}
                      >
                        <div className="font-semibold">Parc. {String(pNum).padStart(2, '0')}</div>
                        <div className="tabular-nums mt-0.5 text-[11px]">
                          {paid ? formatCurrency(val) : 'Em aberto'}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2">
                  <h4 className="mb-2 text-xs font-semibold text-slate-600">
                    Histórico de pagamentos deste carnê
                  </h4>
                  {carneLancamentos.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Nenhum lançamento registrado ainda.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {carneLancamentos.map((l) => (
                        <div
                          key={l.id}
                          className="flex items-center justify-between px-3 py-2 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-slate-800">
                              Parcela {String(l.numeroParcela).padStart(2, '0')}
                            </span>{' '}
                            · {formatDateBR(l.dataPagamento)} · {l.formaRepasse}
                            {l.comprovantePixId && (
                              <div className="text-[11px] text-slate-500">
                                Pix: {l.comprovantePixId}
                              </div>
                            )}
                          </div>
                          <span className="tabular-nums font-semibold text-emerald-800">
                            {formatCurrency(l.valorPago)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
