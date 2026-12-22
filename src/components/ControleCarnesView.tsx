import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Edit3,
  Layers,
  MessageCircle,
  Plus,
  Printer,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  Campanha,
  CarneComputado,
  ConciliacaoPix,
  ExcedentePix,
  FAIXAS_SUGERIDAS,
  LancamentoCarne,
  ResumoGeralComputado,
  StatusCategoria,
} from '../types/domain';
import {
  buildWhatsAppUrl,
  formatCurrency,
  formatDateBR,
} from '../utils/formatters';
import type {
  CreateExcedenteInput,
  UpdateExcedenteInput,
} from '../services/repository';
import { StatusBadge } from './StatusBadge';
import { LancamentosView } from './LancamentosView';
import { ExcedenteView } from './ExcedenteView';
import { PageHeader } from './PageHeader';

interface ControleCarnesViewProps {
  campanha: Campanha;
  carnes: CarneComputado[];
  lancamentos: LancamentoCarne[];
  excedentes?: ExcedentePix[];
  conciliacoes?: ConciliacaoPix[];
  resumo?: ResumoGeralComputado;
  statusFilter: StatusCategoria | 'todos';
  activeSubTab?: 'carnes' | 'lancamentos' | 'excedente';
  onSubTabChange?: (tab: 'carnes' | 'lancamentos' | 'excedente') => void;
  onStatusFilterChange: (f: StatusCategoria | 'todos') => void;
  onOpenBaixa: (carneId: string, parcela?: number) => void;
  onOpenNovoLancamento?: () => void;
  onToggleLancConferido?: (id: string, conferido: boolean) => Promise<void>;
  onEditLancamento?: (id: string) => void;
  onDeleteLancamento?: (id: string) => Promise<void>;
  onAddCarnes?: (quantidade: number) => Promise<void>;
  onReconcilePix?: (payload: {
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
  onCreateExcedente?: (input: CreateExcedenteInput) => Promise<void>;
  onUpdateExcedente?: (id: string, input: UpdateExcedenteInput) => Promise<void>;
  onDeleteExcedente?: (id: string) => Promise<void>;
  onNotify?: (msg: string, tone?: 'success' | 'warning' | 'error') => void;
  onNavigateContribuintes?: () => void;
  readOnly?: boolean;
}

const FILTER_TABS: Array<{ id: StatusCategoria | 'todos'; label: string }> = [
  { id: 'todos', label: 'Todos' },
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
  excedentes = [],
  conciliacoes = [],
  resumo,
  statusFilter,
  activeSubTab,
  onSubTabChange,
  onStatusFilterChange,
  onOpenBaixa,
  onOpenNovoLancamento,
  onToggleLancConferido,
  onEditLancamento,
  onDeleteLancamento,
  onAddCarnes,
  onReconcilePix,
  onCreateExcedente,
  onUpdateExcedente,
  onDeleteExcedente,
  onNotify,
  onNavigateContribuintes,
  readOnly = false,
}: ControleCarnesViewProps) {
  const [localSubTab, setLocalSubTab] = useState<'carnes' | 'lancamentos' | 'excedente'>('carnes');
  const currentSubTab = activeSubTab ?? localSubTab;
  const setSubTab = (tab: 'carnes' | 'lancamentos' | 'excedente') => {
    setLocalSubTab(tab);
    onSubTabChange?.(tab);
  };

  const [search, setSearch] = useState('');
  const [faixaFilter, setFaixaFilter] = useState<string>('todas');
  const [selectedCarneId, setSelectedCarneId] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState<number>(50);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [showAddCarnesModal, setShowAddCarnesModal] = useState(false);
  const [addQtdDraft, setAddQtdDraft] = useState('10');
  const [addingCarnes, setAddingCarnes] = useState(false);
  const [addCarnesError, setAddCarnesError] = useState('');

  useEffect(() => {
    setCurrentPage(1);
  }, [search, faixaFilter, statusFilter, pageSize]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showAddCarnesModal && !addingCarnes) {
          setShowAddCarnesModal(false);
        } else if (selectedCarneId) {
          setSelectedCarneId(null);
        }
        return;
      }
      if (e.key === '/' && currentSubTab === 'carnes' && !selectedCarneId && !showAddCarnesModal) {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
          e.preventDefault();
          searchInputRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showAddCarnesModal, addingCarnes, selectedCarneId, currentSubTab]);

  const handlePrintFicha = () => {
    const cleanup = () => {
      document.body.classList.remove('printing-ficha');
    };
    document.body.classList.add('printing-ficha');
    window.addEventListener('afterprint', cleanup, { once: true });
    window.setTimeout(cleanup, 2500);
    window.print();
  };

  const selectedCarne = useMemo(
    () => carnes.find((c) => c.id === selectedCarneId) ?? null,
    [carnes, selectedCarneId],
  );

  const openDrawer = (c: CarneComputado) => {
    setSelectedCarneId(c.id);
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

  const lancByParcelaMap = useMemo(() => {
    const map = new Map<number, LancamentoCarne>();
    for (const l of carneLancamentos) {
      map.set(l.numeroParcela, l);
    }
    return map;
  }, [carneLancamentos]);

  const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(filteredCarnes.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedCarnes = useMemo(() => {
    if (pageSize === 0) return filteredCarnes;
    const start = (safePage - 1) * pageSize;
    return filteredCarnes.slice(start, start + pageSize);
  }, [filteredCarnes, pageSize, safePage]);

  const entreguesCount = useMemo(
    () => carnes.filter((c) => c.contribuinteNome.trim() && c.statusCategoria !== 'devolvido').length,
    [carnes],
  );
  const totalParcelas = campanha.totalParcelas || 12;

  const maxCarneNumero = useMemo(
    () => carnes.reduce((m, c) => Math.max(m, c.numero), 0),
    [carnes],
  );

  const parsedAddQtd = Math.trunc(Number(addQtdDraft));
  const isValidAddQtd = Number.isFinite(parsedAddQtd) && parsedAddQtd >= 1 && parsedAddQtd <= 200;

  const formatNum = (n: number) => String(n).padStart(3, '0');

  const handleConfirmAddCarnes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddCarnes || readOnly) return;
    if (!isValidAddQtd) {
      setAddCarnesError('Informe uma quantidade inteira entre 1 e 200 novos carnês.');
      return;
    }
    setAddingCarnes(true);
    setAddCarnesError('');
    try {
      await onAddCarnes(parsedAddQtd);
      setShowAddCarnesModal(false);
    } catch (err) {
      setAddCarnesError(err instanceof Error ? err.message : 'Erro ao adicionar novos carnês.');
    } finally {
      setAddingCarnes(false);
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
      <PageHeader
        eyebrow="Operação da Tesouraria"
        title={
          currentSubTab === 'carnes'
            ? 'Controle dos Carnês'
            : currentSubTab === 'lancamentos'
              ? 'Lançamentos de Parcelas'
              : 'Excedente & Conciliação Pix'
        }
        badge={
          <span className="rounded-full border border-[#eadfd3] bg-[#faf6f0] px-2.5 py-0.5 text-[11px] font-semibold text-[#742010] tabular-nums">
            {currentSubTab === 'carnes'
              ? `${entreguesCount}/${carnes.length} entregues`
              : currentSubTab === 'lancamentos'
                ? `${lancamentos.length} registros`
                : `${excedentes.length} ajustes`}
          </span>
        }
        subtitle={
          currentSubTab === 'lancamentos'
            ? 'Diário completo de parcelas recebidas e conciliação Pix vs. Dinheiro'
            : currentSubTab === 'excedente'
              ? 'Envie o extrato PDF da conta Pix (TheosPix) para conciliar automaticamente com precisão de centavos'
              : readOnly
                ? `Modo visualização: toque em um carnê para consultar ficha e histórico (${carnes.length} carnês no lote)`
                : 'Clique em uma parcela em aberto para dar baixa ou abra a ficha para imprimir e conferir'
        }
        actions={
          <>
            <div className="inline-flex flex-wrap rounded-lg border border-[#d6c5b3] bg-[#faf6f0] p-0.5">
              <button
                type="button"
                onClick={() => setSubTab('carnes')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  currentSubTab === 'carnes'
                    ? 'bg-[#9e321c] text-white shadow-xs'
                    : 'text-[#6b4c43] hover:text-[#742010]'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Carnês ({carnes.length})
              </button>
              <button
                type="button"
                onClick={() => setSubTab('lancamentos')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  currentSubTab === 'lancamentos'
                    ? 'bg-[#9e321c] text-white shadow-xs'
                    : 'text-[#6b4c43] hover:text-[#742010]'
                }`}
              >
                <ClipboardList className="h-3.5 w-3.5" />
                Lançamentos ({lancamentos.length})
              </button>
              <button
                type="button"
                onClick={() => setSubTab('excedente')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  currentSubTab === 'excedente'
                    ? 'bg-[#9e321c] text-white shadow-xs'
                    : 'text-[#6b4c43] hover:text-[#742010]'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Excedente ({excedentes.length})
              </button>
            </div>

            {!readOnly && currentSubTab === 'carnes' && onAddCarnes && (
              <button
                type="button"
                onClick={() => {
                  setAddCarnesError('');
                  setAddQtdDraft('10');
                  setShowAddCarnesModal(true);
                }}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#d6942a] bg-[#fdf6dc] px-3.5 py-2 text-xs font-semibold text-[#742010] hover:bg-[#f2cb16]/35"
              >
                <Layers className="h-4 w-4" />
                + Adicionar carnês
              </button>
            )}

            {!readOnly && currentSubTab === 'lancamentos' && onOpenNovoLancamento && (
              <button
                type="button"
                onClick={onOpenNovoLancamento}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#9e321c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#742010]"
              >
                <Plus className="h-4 w-4" />
                Novo lançamento
              </button>
            )}
          </>
        }
      />

      {currentSubTab === 'excedente' && resumo ? (
        <ExcedenteView
          excedentes={excedentes}
          conciliacoes={conciliacoes}
          resumo={resumo}
          readOnly={readOnly}
          onReconcilePix={
            onReconcilePix ??
            (async () => {
              throw new Error('Conciliação indisponível.');
            })
          }
          onCreateExcedente={onCreateExcedente}
          onUpdateExcedente={onUpdateExcedente}
          onDeleteExcedente={onDeleteExcedente}
          onNotify={onNotify}
        />
      ) : currentSubTab === 'lancamentos' ? (
        <LancamentosView
          lancamentos={lancamentos}
          carnes={carnes}
          readOnly={readOnly}
          embedded
          onOpenBaixa={() => onOpenNovoLancamento?.()}
          onToggleConferido={
            onToggleLancConferido ?? (async () => undefined)
          }
          onEdit={onEditLancamento}
          onDelete={onDeleteLancamento ?? (async () => undefined)}
        />
      ) : (
        <>

      {/* Filtros e Busca */}
      <div className="space-y-3 rounded-xl border border-[#eadfd3] bg-white p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8a6d63]" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por Nº do carnê (ex: 015), nome ou telefone… (atalho: /)"
              className="min-h-[42px] w-full rounded-lg border border-[#d6c5b3] py-2 pl-9 pr-3 text-sm focus:border-[#9e321c] focus:outline-none"
            />
          </div>
          <select
            value={faixaFilter}
            onChange={(e) => setFaixaFilter(e.target.value)}
            aria-label="Filtrar por faixa de valor"
            className="rounded-lg border border-[#d6c5b3] bg-white px-3 py-2 text-sm text-[#4a2b24] focus:border-[#9e321c] focus:outline-none"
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

        <div className="flex flex-wrap items-center justify-between gap-2">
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
                  className={`min-h-[36px] rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-[#9e321c] text-white'
                      : 'bg-[#f5efe6] text-[#4a2b24] hover:bg-[#efe6da]'
                  }`}
                >
                  {tab.label} <span className="tabular-nums opacity-75">({count})</span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-[#6b4c43]">
            <span>Exibir:</span>
            <select
              value={String(pageSize)}
              onChange={(e) => setPageSize(Number(e.target.value))}
              aria-label="Quantidade de carnês por página"
              className="rounded-lg border border-[#d6c5b3] bg-white px-2 py-1 text-xs font-semibold text-[#4a2b24] focus:border-[#9e321c] focus:outline-none"
            >
              <option value="25">25</option>
              <option value="50">50</option>
              <option value="0">Todos ({filteredCarnes.length})</option>
            </select>
          </div>
        </div>
      </div>

      {/* Cartões Responsivos para Celular e Tablet (<1024px) */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
        {filteredCarnes.length === 0 ? (
          <div className="col-span-full rounded-xl border border-[#eadfd3] bg-white px-4 py-8 text-center text-sm text-[#6b4c43]">
            Nenhum carnê encontrado para este filtro.
          </div>
        ) : (
          paginatedCarnes.map((c) => {
            const waUrl = buildWhatsAppLinkForCarne(c);
            const pctPago = totalParcelas > 0 ? Math.min(100, (c.parcelasPagas / totalParcelas) * 100) : 0;
            return (
              <div
                key={`card-${c.id}`}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[#eadfd3] bg-white p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openDrawer(c)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums rounded-md bg-[#faf6f0] px-2 py-0.5 text-xs font-bold text-[#9e321c] border border-[#eadfd3]">
                        Carnê {c.numeroFormatado}
                      </span>
                      {c.valorSugerido !== null && (
                        <span className="tabular-nums text-xs font-medium text-[#6b4c43]">
                          {formatCurrency(c.valorSugerido)}/mês
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 truncate text-sm font-semibold text-[#2b1410]">
                      {c.contribuinteNome || (
                        <span className="font-normal italic text-[#8a6d63]">Não entregue</span>
                      )}
                    </div>
                    {c.telefone && (
                      <div className="text-xs text-[#6b4c43]">{c.telefone}</div>
                    )}
                  </button>
                  <StatusBadge label={c.statusCalculado} categoria={c.statusCategoria} />
                </div>

                {/* Progresso visual de quitação */}
                <div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#efe6da]">
                    <div
                      className={`h-full rounded-full ${
                        c.statusCategoria === 'quitado'
                          ? 'bg-emerald-600'
                          : c.statusCategoria === 'atrasado'
                            ? 'bg-rose-600'
                            : 'bg-[#9e321c]'
                      }`}
                      style={{ width: `${pctPago}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-lg bg-[#faf6f0] p-2.5 text-xs">
                  <div>
                    <div className="text-[11px] text-[#6b4c43]">Arrecadado</div>
                    <div className="tabular-nums font-bold text-[#9e321c]">
                      {formatCurrency(c.totalPago)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#6b4c43]">Prev. 12x</div>
                    <div className="tabular-nums font-medium text-[#4a2b24]">
                      {formatCurrency(c.previsao12x)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#6b4c43]">Últ. Pagto</div>
                    <div className="tabular-nums font-medium text-[#4a2b24]">
                      {c.ultimoPagamento ? formatDateBR(c.ultimoPagamento) : '—'}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#6b4c43]">
                    <span>Parcelas ({c.parcelasPagas}/12 pagas)</span>
                    {!readOnly && <span>Toque para baixar</span>}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                    {c.parcelasValores.map((val, idx) => {
                      const pNum = idx + 1;
                      const paid = val > 0;
                      return (
                        <button
                          key={pNum}
                          type="button"
                          onClick={() => (readOnly ? openDrawer(c) : onOpenBaixa(c.id, pNum))}
                          title={
                            paid
                              ? `Parcela ${pNum}: ${formatCurrency(val)}`
                              : `Parcela ${pNum} em aberto`
                          }
                          className={`tabular-nums flex min-h-[42px] items-center justify-center rounded-md text-xs font-semibold transition ${
                            paid
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'border border-[#eadfd3] bg-[#faf6f0] text-[#6b4c43] hover:border-[#9e321c] hover:text-[#9e321c]'
                          }`}
                        >
                          {String(pNum).padStart(2, '0')}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#f2eae0] pt-2.5">
                  <button
                    type="button"
                    onClick={() => openDrawer(c)}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-[#d6c5b3] bg-white px-3 py-2 text-xs font-medium text-[#4a2b24] hover:bg-[#faf6f0]"
                  >
                    Ver ficha
                  </button>
                  <div className="flex items-center gap-1.5">
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                      </a>
                    )}
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => onOpenBaixa(c.id)}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-[#b54128] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#8b2d19]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Baixa
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Tabela Desktop dos Carnês (>=1024px) */}
      <div className="hidden overflow-hidden rounded-xl border border-[#eadfd3] bg-white lg:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#eadfd3] bg-[#faf6f0] text-xs font-semibold text-[#6b4c43]">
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
            <tbody className="divide-y divide-[#f2eae0]">
              {filteredCarnes.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-sm text-[#6b4c43]">
                    Nenhum carnê encontrado para este filtro.
                  </td>
                </tr>
              ) : (
                paginatedCarnes.map((c) => (
                  <tr key={c.id} className="group hover:bg-[#faf6f0]/80">
                    <td className="sticky left-0 z-10 bg-white px-3 py-2.5 font-semibold text-[#9e321c] tabular-nums group-hover:bg-[#faf6f0]">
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
                        <div className="font-medium text-[#2b1410]">
                          {c.contribuinteNome || (
                            <span className="italic text-[#8a6d63]">Não entregue</span>
                          )}
                        </div>
                        {c.telefone && (
                          <div className="text-xs text-[#6b4c43]">{c.telefone}</div>
                        )}
                      </button>
                    </td>
                    <td className="tabular-nums px-3 py-2.5 text-right text-[#4a2b24]">
                      {c.valorSugerido !== null ? formatCurrency(c.valorSugerido) : '—'}
                    </td>
                    <td className="tabular-nums px-3 py-2.5 text-right">
                      <div className="font-semibold text-[#9e321c]">
                        {formatCurrency(c.totalPago)}
                      </div>
                      <div className="text-[11px] text-[#8a6d63]">
                        de {formatCurrency(c.previsao12x)}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge label={c.statusCalculado} categoria={c.statusCategoria} />
                    </td>
                    <td className="tabular-nums px-3 py-2.5 text-xs text-[#6b4c43]">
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
                              onClick={() => (readOnly ? openDrawer(c) : onOpenBaixa(c.id, pNum))}
                              title={
                                paid
                                  ? `Parcela ${pNum}: ${formatCurrency(val)} (clique para detalhes)`
                                  : readOnly
                                    ? `Parcela ${pNum} em aberto`
                                    : `Dar baixa na Parcela ${pNum} do Carnê ${c.numeroFormatado}`
                              }
                              className={`tabular-nums flex h-6 items-center justify-center rounded text-[11px] font-semibold transition ${
                                paid
                                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                  : 'border border-[#eadfd3] bg-[#faf6f0] text-[#6b4c43] hover:border-[#9e321c] hover:text-[#9e321c]'
                              }`}
                            >
                              {pNum}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {readOnly ? (
                        <button
                          type="button"
                          onClick={() => openDrawer(c)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#d6c5b3] bg-white px-2 py-1 text-xs font-medium text-[#4a2b24] hover:bg-[#faf6f0]"
                        >
                          Ver ficha
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOpenBaixa(c.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#b54128] px-2 py-1 text-xs font-medium text-white hover:bg-[#8b2d19]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Baixa
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Paginação */}
      {pageSize > 0 && filteredCarnes.length > pageSize && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#eadfd3] bg-white px-4 py-3 text-xs text-[#6b4c43]">
          <span className="tabular-nums">
            Mostrando{' '}
            <strong className="text-[#2b1410]">
              {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filteredCarnes.length)}
            </strong>{' '}
            de <strong className="text-[#2b1410]">{filteredCarnes.length}</strong> carnês
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#d6c5b3] bg-white px-3 py-1.5 font-semibold text-[#4a2b24] hover:bg-[#faf6f0] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Anterior
            </button>
            <span className="tabular-nums px-2 font-semibold text-[#742010]">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#d6c5b3] bg-white px-3 py-1.5 font-semibold text-[#4a2b24] hover:bg-[#faf6f0] disabled:opacity-40"
            >
              Próxima
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Drawer Lateral de Edição e Ficha do Carnê */}
      {selectedCarne && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#2b1410]/45 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedCarneId(null)}
        >
          <div
            className="anim-drawer-in overscroll-contain flex h-dvh w-full max-w-lg flex-col bg-white pb-[env(safe-area-inset-bottom,0px)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#eadfd3] px-5 py-4">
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
                className="rounded-lg p-1.5 text-[#6b4c43] hover:bg-[#f5efe6]"
                aria-label="Fechar painel"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
              {/* Ações Rápidas */}
              <div className="flex flex-wrap gap-2">
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => onOpenBaixa(selectedCarne.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#9e321c] px-3 py-2 text-xs font-semibold text-white hover:bg-[#742010]"
                  >
                    <Plus className="h-4 w-4" />
                    Registrar pagamento
                  </button>
                )}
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
                  onClick={handlePrintFicha}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#d6c5b3] px-3 py-2 text-xs font-medium text-[#4a2b24] hover:bg-[#faf6f0]"
                >
                  <Printer className="h-4 w-4" />
                  Imprimir ficha
                </button>
              </div>

              {/* Consulta rápida dos dados cadastrais (fonte única na aba Contribuintes) */}
              <div className="space-y-3 rounded-xl border border-[#eadfd3] bg-[#faf6f0] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#9e321c]">
                    Dados do Contribuinte
                  </h3>
                  {!readOnly && onNavigateContribuintes && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCarneId(null);
                        onNavigateContribuintes();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6c5b3] bg-white px-2.5 py-1 text-xs font-semibold text-[#742010] hover:bg-[#fdf6dc]"
                    >
                      <Users className="h-3.5 w-3.5" />
                      Gerenciar em Contribuintes
                    </button>
                  )}
                </div>

                <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-[11px] text-[#6b4c43]">Contribuinte</dt>
                    <dd className="font-semibold text-[#2b1410]">
                      {selectedCarne.contribuinteNome || 'Carnê disponível (sem contribuinte)'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#6b4c43]">Telefone / WhatsApp</dt>
                    <dd className="font-medium text-[#2b1410]">
                      {selectedCarne.telefone || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#6b4c43]">Valor sugerido mensal</dt>
                    <dd className="tabular-nums font-medium text-[#2b1410]">
                      {selectedCarne.valorSugerido !== null
                        ? formatCurrency(selectedCarne.valorSugerido)
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#6b4c43]">Data da entrega</dt>
                    <dd className="tabular-nums font-medium text-[#2b1410]">
                      {selectedCarne.dataEntrega ? formatDateBR(selectedCarne.dataEntrega) : '—'}
                    </dd>
                  </div>
                  {selectedCarne.statusManual && (
                    <div className="sm:col-span-2">
                      <dt className="text-[11px] text-[#6b4c43]">Status manual</dt>
                      <dd className="font-semibold text-amber-800">
                        {selectedCarne.statusManual}
                      </dd>
                    </div>
                  )}
                  {selectedCarne.observacoes && (
                    <div className="sm:col-span-2">
                      <dt className="text-[11px] text-[#6b4c43]">Observações</dt>
                      <dd className="text-[#2b1410]">{selectedCarne.observacoes}</dd>
                    </div>
                  )}
                </dl>
              </div>

              {/* Resumo das 12 Parcelas e Histórico */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#9e321c]">
                    Parcelas ({selectedCarne.parcelasPagas}/12)
                  </h3>
                  <span className="tabular-nums text-sm font-bold text-[#9e321c]">
                    Total pago: {formatCurrency(selectedCarne.totalPago)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                  {selectedCarne.parcelasValores.map((val, idx) => {
                    const pNum = idx + 1;
                    const paid = val > 0;
                    const lanc = lancByParcelaMap.get(pNum);
                    const isLateCard = !paid && selectedCarne.statusCategoria === 'atrasado';
                    return (
                      <button
                        key={pNum}
                        type="button"
                        disabled={readOnly}
                        onClick={() => onOpenBaixa(selectedCarne.id, pNum)}
                        className={`flex min-h-[68px] flex-col justify-between rounded-xl border p-2.5 text-left text-xs transition disabled:cursor-default ${
                          paid
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                            : isLateCard
                              ? 'border-dashed border-rose-300 bg-rose-50/50 text-rose-900 hover:border-rose-500'
                              : 'border-dashed border-[#d6c5b3] bg-[#faf6f0]/70 text-[#6b4c43] hover:border-[#9e321c]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold tabular-nums">
                            {String(pNum).padStart(2, '0')}
                          </span>
                          {paid ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                          ) : (
                            <span className="text-[11px] font-medium opacity-75">
                              {isLateCard ? 'Atenção' : 'Aberta'}
                            </span>
                          )}
                        </div>
                        <div className="mt-1">
                          <div className="tabular-nums text-xs font-bold">
                            {paid ? formatCurrency(val) : '—'}
                          </div>
                          {paid && lanc?.dataPagamento && (
                            <div className="tabular-nums text-[11px] text-emerald-800">
                              {formatDateBR(lanc.dataPagamento)} · {lanc.formaRepasse}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2">
                  <h4 className="mb-2 text-xs font-semibold text-[#6b4c43]">
                    Histórico de pagamentos deste carnê
                  </h4>
                  {carneLancamentos.length === 0 ? (
                    <p className="text-xs text-[#6b4c43]">
                      Nenhum lançamento registrado ainda.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#f2eae0] rounded-lg border border-[#eadfd3]">
                      {carneLancamentos.map((l) => (
                        <div
                          key={l.id}
                          className="flex items-center justify-between px-3 py-2 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-[#2b1410]">
                              Parcela {String(l.numeroParcela).padStart(2, '0')}
                            </span>{' '}
                            · {formatDateBR(l.dataPagamento)} · {l.formaRepasse}
                            {l.comprovantePixId && (
                              <div className="text-[11px] text-[#6b4c43]">
                                Pix: {l.comprovantePixId}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="tabular-nums font-semibold text-emerald-800">
                              {formatCurrency(l.valorPago)}
                            </span>
                            {!readOnly && onEditLancamento && (
                              <button
                                type="button"
                                onClick={() => onEditLancamento(l.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-[#d6c5b3] bg-white px-2 py-1 text-[11px] font-semibold text-[#742010] hover:bg-[#fdf6dc]"
                                title="Alterar valor desta parcela"
                              >
                                <Edit3 className="h-3 w-3" />
                                Alterar
                              </button>
                            )}
                          </div>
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
      {/* Ficha exclusiva de impressão A4 (isolada via body.printing-ficha) */}
      {selectedCarne &&
        typeof document !== 'undefined' &&
        createPortal(
          <div id="printable-carne-ficha" className="bg-white p-8 text-[#2b1410]">
            <div className="border-b-2 border-[#9e321c] pb-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <img
                    src="/logo-santuario.png"
                    alt="Brasão Santuário Senhor do Bonfim"
                    width={56}
                    height={64}
                    className="h-16 w-14 object-contain"
                  />
                  <div>
                    <div className="text-xs font-bold tracking-wider text-[#9e321c] uppercase">
                      {campanha.paroquiaNome}
                    </div>
                    <h1 className="font-display text-2xl font-bold text-[#742010]">
                      Ficha de Controle do Carnê Nº {selectedCarne.numeroFormatado}
                    </h1>
                    <p className="text-xs text-[#6b4c43]">
                      {campanha.nome} {campanha.subtituloLocal ? `· ${campanha.subtituloLocal}` : ''}
                    </p>
                  </div>
                </div>
                <div className="text-right text-xs text-[#6b4c43]">
                  <div>Emissão</div>
                  <div className="tabular-nums font-semibold text-[#2b1410]">
                    {new Date().toLocaleString('pt-BR')}
                  </div>
                  <div className="mt-1 font-semibold text-[#9e321c]">
                    {selectedCarne.statusCalculado}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-4 rounded-xl border border-[#d6c5b3] bg-[#faf6f0] p-4 text-sm">
              <div>
                <div className="text-[11px] font-semibold text-[#6b4c43] uppercase">Contribuinte</div>
                <div className="mt-0.5 font-bold text-[#2b1410]">
                  {selectedCarne.contribuinteNome || 'Carnê disponível (sem contribuinte)'}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-[#6b4c43] uppercase">Telefone / WhatsApp</div>
                <div className="mt-0.5 font-medium">{selectedCarne.telefone || '—'}</div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-[#6b4c43] uppercase">Valor sugerido mensal</div>
                <div className="tabular-nums mt-0.5 font-semibold">
                  {selectedCarne.valorSugerido !== null
                    ? formatCurrency(selectedCarne.valorSugerido)
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-[#6b4c43] uppercase">Data de entrega</div>
                <div className="tabular-nums mt-0.5 font-medium">
                  {selectedCarne.dataEntrega ? formatDateBR(selectedCarne.dataEntrega) : '—'}
                </div>
              </div>
            </div>

            <h2 className="mt-6 mb-2 text-sm font-bold text-[#742010] uppercase tracking-wide">
              Extrato das {totalParcelas} Parcelas
            </h2>
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-y border-[#d6c5b3] bg-[#f5efe6] text-[#4a2b24]">
                  <th className="px-3 py-2">Parcela</th>
                  <th className="px-3 py-2">Situação</th>
                  <th className="px-3 py-2">Data Pagto</th>
                  <th className="px-3 py-2">Repasse</th>
                  <th className="px-3 py-2">Comprovante / Pix ID</th>
                  <th className="px-3 py-2 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eadfd3]">
                {selectedCarne.parcelasValores.map((val, idx) => {
                  const pNum = idx + 1;
                  const lanc = lancByParcelaMap.get(pNum);
                  const paid = val > 0;
                  return (
                    <tr key={pNum}>
                      <td className="tabular-nums px-3 py-2 font-semibold">
                        Parcela {String(pNum).padStart(2, '0')}
                      </td>
                      <td className="px-3 py-2 font-medium">
                        {paid ? 'Pago' : 'Em aberto'}
                      </td>
                      <td className="tabular-nums px-3 py-2">
                        {lanc?.dataPagamento ? formatDateBR(lanc.dataPagamento) : '—'}
                      </td>
                      <td className="px-3 py-2">{lanc?.formaRepasse || '—'}</td>
                      <td className="px-3 py-2 text-[#6b4c43]">
                        {lanc?.comprovantePixId || '—'}
                      </td>
                      <td className="tabular-nums px-3 py-2 text-right font-semibold">
                        {paid ? formatCurrency(val) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="mt-5 flex items-center justify-between rounded-xl border-2 border-[#9e321c] bg-[#fdf6dc] px-5 py-3 text-sm">
              <div>
                <div className="text-xs text-[#6b4c43]">
                  Parcelas pagas: <strong>{selectedCarne.parcelasPagas}/{totalParcelas}</strong>
                </div>
                <div className="tabular-nums text-xs text-[#6b4c43]">
                  Previsão {totalParcelas}x: {formatCurrency(selectedCarne.previsao12x)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs font-semibold text-[#742010] uppercase">Total arrecadado</div>
                <div className="tabular-nums text-xl font-bold text-[#9e321c]">
                  {formatCurrency(selectedCarne.totalPago)}
                </div>
              </div>
            </div>

            {selectedCarne.observacoes && (
              <div className="mt-4 text-xs text-[#6b4c43]">
                <strong>Observações:</strong> {selectedCarne.observacoes}
              </div>
            )}

            <div className="mt-10 grid grid-cols-2 gap-8 pt-6 text-center text-xs text-[#6b4c43]">
              <div className="border-t border-[#bda895] pt-2">Assinatura da Tesouraria</div>
              <div className="border-t border-[#bda895] pt-2">Assinatura do Contribuinte</div>
            </div>
          </div>,
          document.body,
        )}

      {/* Modal de Adição de Novos Carnês */}
      {showAddCarnesModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#2b1410]/50 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!addingCarnes) setShowAddCarnesModal(false);
          }}
        >
          <div
            className="anim-sheet-up sm:anim-modal-in w-full max-w-md rounded-t-2xl sm:rounded-2xl border border-[#eadfd3] bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#f2eae0] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#9e321c]">
                  Adicionar novos carnês ao lote
                </h2>
                <p className="mt-0.5 text-xs text-[#6b4c43]">
                  Expande a numeração atual ({carnes.length} carnês) sem alterar os registros existentes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !addingCarnes && setShowAddCarnesModal(false)}
                className="rounded-lg p-1.5 text-[#6b4c43] hover:bg-[#f5efe6]"
                aria-label="Fechar modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmAddCarnes} className="mt-4 space-y-4">
              {addCarnesError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {addCarnesError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#4a2b24]">
                  Atalhos de quantidade
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[10, 20, 50, 100].map((qtd) => (
                    <button
                      key={qtd}
                      type="button"
                      onClick={() => {
                        setAddQtdDraft(String(qtd));
                        setAddCarnesError('');
                      }}
                      className={`rounded-lg border py-2 text-xs font-bold transition ${
                        parsedAddQtd === qtd
                          ? 'border-[#9e321c] bg-[#9e321c] text-white'
                          : 'border-[#eadfd3] bg-[#faf6f0] text-[#742010] hover:border-[#d6942a]'
                      }`}
                    >
                      +{qtd}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#4a2b24]">
                  Ou informe a quantidade desejada (1 a 200)
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  step={1}
                  value={addQtdDraft}
                  onChange={(e) => {
                    setAddQtdDraft(e.target.value);
                    setAddCarnesError('');
                  }}
                  className="tabular-nums w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                  required
                />
              </div>

              <div className="rounded-xl border border-[#d6942a]/40 bg-[#faf6f0] p-3 text-xs text-[#742010]">
                {isValidAddQtd ? (
                  <div className="space-y-1">
                    <div>
                      Faixa atual:{' '}
                      <strong>
                        001 a {formatNum(maxCarneNumero)}
                      </strong>{' '}
                      ({carnes.length} carnês)
                    </div>
                    <div>
                      Novos carnês a criar:{' '}
                      <strong>
                        {formatNum(maxCarneNumero + 1)} a {formatNum(maxCarneNumero + parsedAddQtd)}
                      </strong>{' '}
                      (+{parsedAddQtd})
                    </div>
                    <div className="pt-0.5 text-[11px] font-semibold text-[#9e321c]">
                      Total após expansão: {carnes.length + parsedAddQtd} carnês disponíveis no controle
                    </div>
                  </div>
                ) : (
                  <span>Informe um número válido entre 1 e 200 para visualizar a nova numeração.</span>
                )}
              </div>

              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={addingCarnes}
                  onClick={() => setShowAddCarnesModal(false)}
                  className="min-h-[44px] sm:min-h-[38px] rounded-lg border border-[#d6c5b3] px-4 py-2 text-sm font-medium text-[#4a2b24] hover:bg-[#faf6f0]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={addingCarnes || !isValidAddQtd}
                  className="min-h-[44px] sm:min-h-[38px] rounded-lg bg-[#9e321c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
                >
                  {addingCarnes
                    ? 'Adicionando…'
                    : `Adicionar +${isValidAddQtd ? parsedAddQtd : ''} carnês`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
