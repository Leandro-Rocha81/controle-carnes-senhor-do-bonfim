import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Campanha,
  Carne,
  CarneComputado,
  CarneTelefone,
  FAIXAS_SUGERIDAS,
} from '../types/domain';
import {
  buildWhatsAppUrl,
  formatCarneNumber,
  formatCurrency,
  formatDateBR,
  todayISO,
} from '../utils/formatters';
import { StatusBadge } from './StatusBadge';
import { PageHeader } from './PageHeader';

interface ContribuintesViewProps {
  campanha: Campanha;
  carnes: CarneComputado[];
  readOnly?: boolean;
  onSaveCarne: (carneId: string, patch: Partial<Carne>) => Promise<void>;
  onRemoveContribuinte?: (carneId: string, removeLancamentos: boolean) => Promise<void>;
  onOpenBaixa: (carneId: string) => void;
}

type FiltroSituacao =
  | 'cadastrados'
  | 'todos'
  | 'quitado'
  | 'atrasado'
  | 'sem_pagto'
  | 'devolvido';

interface DraftPhone {
  id: string;
  numero: string;
  rotulo: string;
  isPrincipal: boolean;
}

function makePhoneDraft(numero = '', rotulo = 'Principal', isPrincipal = false): DraftPhone {
  return {
    id: `draft-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    numero,
    rotulo,
    isPrincipal,
  };
}

function getAllPhones(c: CarneComputado): CarneTelefone[] {
  if (Array.isArray(c.telefones) && c.telefones.length > 0) return c.telefones;
  if (c.telefone.trim()) {
    return [
      {
        id: `legacy-${c.id}`,
        campanhaId: c.campanhaId,
        carneId: c.id,
        numero: c.telefone.trim(),
        rotulo: 'Principal',
        isWhatsapp: true,
        isPrincipal: true,
        ordem: 0,
      },
    ];
  }
  return [];
}

function isPhoneValid(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 13;
}

function TelefonesEditor({
  items,
  onChange,
}: {
  items: DraftPhone[];
  onChange: (next: DraftPhone[]) => void;
}) {
  const updateItem = (id: string, patch: Partial<DraftPhone>) => {
    onChange(items.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };
  const setPrincipal = (id: string) => {
    onChange(items.map((p) => ({ ...p, isPrincipal: p.id === id })));
  };
  const removeItem = (id: string) => {
    const rest = items.filter((p) => p.id !== id);
    if (rest.length > 0 && !rest.some((p) => p.isPrincipal)) {
      rest[0] = { ...rest[0], isPrincipal: true };
    }
    onChange(rest);
  };
  const addItem = () => {
    onChange([
      ...items,
      makePhoneDraft('', `Contato ${items.length + 1}`, items.length === 0),
    ]);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#2b1410]">
          Telefones / WhatsApp ({items.filter((i) => i.numero.trim()).length})
        </span>
        <button
          type="button"
          onClick={addItem}
          className="inline-flex items-center gap-1 rounded-md border border-[#d6942a] bg-[#fdf6dc] px-2.5 py-1 text-[11px] font-semibold text-[#742010] hover:bg-amber-100"
        >
          <Plus className="h-3 w-3" />
          Adicionar número
        </button>
      </div>

      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[#d6c5b3] bg-[#faf6f0] px-3 py-2 text-[11px] text-[#6b4c43]">
          Nenhum número adicionado. Clique em &ldquo;Adicionar número&rdquo;.
        </p>
      ) : (
        <div className="space-y-2">
          {items.map((item) => {
            const invalid = item.numero.trim().length > 0 && !isPhoneValid(item.numero);
            return (
              <div
                key={item.id}
                className="flex flex-col gap-1.5 rounded-lg border border-[#eadfd3] bg-[#faf6f0] p-2 sm:flex-row sm:items-center"
              >
                <input
                  type="text"
                  value={item.rotulo}
                  onChange={(e) => updateItem(item.id, { rotulo: e.target.value })}
                  placeholder="Rótulo (ex.: Principal)"
                  className="min-h-[38px] w-full rounded-md border border-[#d6c5b3] bg-white px-2.5 py-1.5 text-xs focus:border-[#9e321c] focus:outline-none sm:w-32"
                />
                <input
                  type="text"
                  value={item.numero}
                  onChange={(e) => updateItem(item.id, { numero: e.target.value })}
                  placeholder="(75) 99999-0000"
                  className={`tabular-nums min-h-[38px] flex-1 rounded-md border bg-white px-2.5 py-1.5 text-xs focus:outline-none ${
                    invalid
                      ? 'border-rose-400 focus:border-rose-600'
                      : 'border-[#d6c5b3] focus:border-[#9e321c]'
                  }`}
                />
                <div className="flex items-center justify-between gap-2 sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setPrincipal(item.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                      item.isPrincipal
                        ? 'bg-[#9e321c] text-white'
                        : 'border border-[#d6c5b3] bg-white text-[#6b4c43] hover:text-[#742010]'
                    }`}
                  >
                    {item.isPrincipal ? 'Principal' : 'Tornar principal'}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    className="rounded-md p-1.5 text-[#8a6d63] hover:bg-rose-50 hover:text-rose-700"
                    title="Remover número"
                    aria-label="Remover número"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                {invalid && (
                  <span className="text-[11px] text-rose-700 sm:hidden">
                    Informe DDD + número (10 ou 11 dígitos)
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ContribuintesView({
  campanha,
  carnes,
  readOnly = false,
  onSaveCarne,
  onRemoveContribuinte,
  onOpenBaixa,
}: ContribuintesViewProps) {
  const carnesDisponiveis = useMemo(
    () => carnes.filter((c) => !c.contribuinteNome.trim() && !c.statusManual.trim()),
    [carnes],
  );

  // Formulário de cadastro rápido de novo contribuinte
  const [showCreateForm, setShowCreateForm] = useState(true);
  const [selectedCarneId, setSelectedCarneId] = useState<string>(
    carnesDisponiveis[0]?.id ?? '',
  );
  const [nome, setNome] = useState('');
  const [telefonesDraft, setTelefonesDraft] = useState<DraftPhone[]>([
    makePhoneDraft('', 'Principal', true),
  ]);
  const [copiedPhoneId, setCopiedPhoneId] = useState<string | null>(null);
  const [valorMensal, setValorMensal] = useState('50');
  const [dataEntrega, setDataEntrega] = useState(todayISO());
  const [observacoes, setObservacoes] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Filtros da visão geral
  const [busca, setBusca] = useState('');
  const [filtroSituacao, setFiltroSituacao] = useState<FiltroSituacao>('cadastrados');
  const [faixaFilter, setFaixaFilter] = useState<string>('todas');

  // Edição completa em modal
  const [editing, setEditing] = useState<CarneComputado | null>(null);
  const [editNome, setEditNome] = useState('');
  const [editTelefones, setEditTelefones] = useState<DraftPhone[]>([]);
  const [editValor, setEditValor] = useState('');
  const [editEntrega, setEditEntrega] = useState('');
  const [editStatus, setEditStatus] = useState('');
  const [editObs, setEditObs] = useState('');
  const [deletingTarget, setDeletingTarget] = useState<CarneComputado | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDelete = async (removeLancamentos: boolean) => {
    if (!deletingTarget || !onRemoveContribuinte || readOnly) return;
    setDeleting(true);
    try {
      const targetNome =
        deletingTarget.contribuinteNome || `Carnê ${deletingTarget.numeroFormatado}`;
      await onRemoveContribuinte(deletingTarget.id, removeLancamentos);
      setDeletingTarget(null);
      setFeedback(
        `Contribuinte "${targetNome}" excluído e carnê ${deletingTarget.numeroFormatado} liberado.`,
      );
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => {
    if (!editing && !deletingTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deletingTarget && !deleting) {
          setDeletingTarget(null);
        } else if (editing && !saving) {
          setEditing(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editing, deletingTarget, deleting, saving]);

  useEffect(() => {
    if (!selectedCarneId || !carnesDisponiveis.some((c) => c.id === selectedCarneId)) {
      setSelectedCarneId(carnesDisponiveis[0]?.id ?? '');
    }
  }, [carnesDisponiveis, selectedCarneId]);

  const cadastrados = useMemo(
    () => carnes.filter((c) => Boolean(c.contribuinteNome.trim())),
    [carnes],
  );

  const stats = useMemo(() => {
    const ativos = cadastrados.filter((c) => !c.statusManual.trim());
    const comTelefone = cadastrados.filter((c) => Boolean(c.telefone.trim())).length;
    const comprometimentoMensal = ativos.reduce(
      (s, c) => s + (c.valorSugerido ?? 0),
      0,
    );
    const totalPrev12x = ativos.reduce((s, c) => s + c.previsao12x, 0);
    return {
      totalCadastrados: cadastrados.length,
      ativos: ativos.length,
      disponiveis: carnesDisponiveis.length,
      comTelefone,
      comprometimentoMensal,
      totalPrev12x,
    };
  }, [cadastrados, carnesDisponiveis.length]);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return carnes.filter((c) => {
      if (filtroSituacao === 'cadastrados' && !c.contribuinteNome.trim()) return false;
      if (filtroSituacao === 'quitado' && c.statusCategoria !== 'quitado') return false;
      if (filtroSituacao === 'atrasado' && c.statusCategoria !== 'atrasado') return false;
      if (filtroSituacao === 'sem_pagto' && c.statusCategoria !== 'sem_pagto') return false;
      if (filtroSituacao === 'devolvido' && c.statusCategoria !== 'devolvido') return false;

      if (faixaFilter !== 'todas') {
        if (faixaFilter === 'outros') {
          if (
            c.valorSugerido === null ||
            FAIXAS_SUGERIDAS.includes(c.valorSugerido as 30 | 50 | 100 | 150)
          ) {
            return false;
          }
        } else if (c.valorSugerido !== Number(faixaFilter)) {
          return false;
        }
      }

      if (q) {
        const allPhones = getAllPhones(c);
        const hit =
          formatCarneNumber(c.numero).includes(q) ||
          c.contribuinteNome.toLowerCase().includes(q) ||
          c.telefone.toLowerCase().includes(q) ||
          allPhones.some((p) => p.numero.toLowerCase().includes(q)) ||
          c.observacoes.toLowerCase().includes(q);
        if (!hit) return false;
      }

      return true;
    });
  }, [carnes, busca, filtroSituacao, faixaFilter]);

  const handleCopyPhone = async (id: string, numero: string) => {
    try {
      await navigator.clipboard.writeText(numero);
      setCopiedPhoneId(id);
      window.setTimeout(() => setCopiedPhoneId(null), 1800);
    } catch {
      // ignora erro de clipboard em contexto não seguro
    }
  };

  const toCarneTelefones = (carneId: string, drafts: DraftPhone[]): CarneTelefone[] => {
    const valid = drafts
      .map((d, idx) => ({
        id: d.id.startsWith('draft-') ? '' : d.id,
        campanhaId: campanha.id,
        carneId,
        numero: d.numero.trim(),
        rotulo: d.rotulo.trim() || (idx === 0 ? 'Principal' : `Contato ${idx + 1}`),
        isWhatsapp: true,
        isPrincipal: d.isPrincipal,
        ordem: idx,
      }))
      .filter((d) => Boolean(d.numero));
    if (valid.length > 0 && !valid.some((d) => d.isPrincipal)) {
      valid[0].isPrincipal = true;
    }
    return valid;
  };

  const handleCadastrar = async (e: React.FormEvent, abrirBaixaDepois = false) => {
    e.preventDefault();
    if (readOnly || !selectedCarneId || !nome.trim()) return;
    const filledPhones = telefonesDraft.filter((p) => p.numero.trim());
    if (filledPhones.some((p) => !isPhoneValid(p.numero))) {
      setFeedback('Verifique os números de WhatsApp: informe DDD + número (10 ou 11 dígitos).');
      return;
    }
    setSaving(true);
    setFeedback('');
    try {
      const parsedVal = Number(valorMensal.replace(',', '.'));
      const telefones = toCarneTelefones(selectedCarneId, telefonesDraft);
      const principal = telefones.find((t) => t.isPrincipal)?.numero ?? telefones[0]?.numero ?? '';
      await onSaveCarne(selectedCarneId, {
        contribuinteNome: nome.trim(),
        telefone: principal,
        telefones,
        valorSugerido: Number.isFinite(parsedVal) && parsedVal > 0 ? parsedVal : null,
        dataEntrega: dataEntrega || todayISO(),
        statusManual: '',
        observacoes: observacoes.trim(),
      });
      const targetId = selectedCarneId;
      const targetNome = nome.trim();
      setNome('');
      setTelefonesDraft([makePhoneDraft('', 'Principal', true)]);
      setObservacoes('');
      setFeedback(`Contribuinte "${targetNome}" cadastrado com sucesso!`);
      if (abrirBaixaDepois) {
        onOpenBaixa(targetId);
      }
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (c: CarneComputado) => {
    setEditing(c);
    setEditNome(c.contribuinteNome);
    const existing = getAllPhones(c);
    setEditTelefones(
      existing.length > 0
        ? existing.map((t) => ({
            id: t.id,
            numero: t.numero,
            rotulo: t.rotulo,
            isPrincipal: t.isPrincipal,
          }))
        : [makePhoneDraft('', 'Principal', true)],
    );
    setEditValor(c.valorSugerido !== null ? String(c.valorSugerido) : '');
    setEditEntrega(c.dataEntrega);
    setEditStatus(c.statusManual);
    setEditObs(c.observacoes);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || readOnly) return;
    const filledPhones = editTelefones.filter((p) => p.numero.trim());
    if (filledPhones.some((p) => !isPhoneValid(p.numero))) {
      setFeedback('Verifique os números de WhatsApp antes de salvar (DDD + 10 ou 11 dígitos).');
      return;
    }
    setSaving(true);
    try {
      const parsedVal = Number(editValor.replace(',', '.'));
      const telefones = toCarneTelefones(editing.id, editTelefones);
      const principal = telefones.find((t) => t.isPrincipal)?.numero ?? telefones[0]?.numero ?? '';
      await onSaveCarne(editing.id, {
        contribuinteNome: editNome.trim(),
        telefone: principal,
        telefones,
        valorSugerido:
          editValor.trim() && Number.isFinite(parsedVal) ? parsedVal : null,
        dataEntrega: editEntrega,
        statusManual: editStatus,
        observacoes: editObs.trim(),
      });
      setEditing(null);
      setFeedback(`Dados do Carnê ${editing.numeroFormatado} atualizados.`);
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Carne',
      'Contribuinte',
      'Telefone',
      'Valor Mensal',
      'Previsao 12x',
      'Total Pago',
      'Parcelas Pagas',
      'Data Entrega',
      'Status',
      'Observacoes',
    ];
    const rows = cadastrados.map((c) => [
      c.numeroFormatado,
      `"${c.contribuinteNome.replace(/"/g, '""')}"`,
      `"${c.telefone.replace(/"/g, '""')}"`,
      c.valorSugerido !== null ? c.valorSugerido.toFixed(2) : '',
      c.previsao12x.toFixed(2),
      c.totalPago.toFixed(2),
      `${c.parcelasPagas}/${campanha.totalParcelas}`,
      c.dataEntrega ? formatDateBR(c.dataEntrega) : '',
      `"${c.statusCalculado.replace(/"/g, '""')}"`,
      `"${c.observacoes.replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Contribuintes_${todayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Cadastro e Contato"
        title="Contribuintes"
        badge={
          <span className="rounded-full border border-[#eadfd3] bg-[#faf6f0] px-2.5 py-0.5 text-[11px] font-semibold text-[#742010] tabular-nums">
            {stats.totalCadastrados} / {carnes.length}
          </span>
        }
        subtitle="Cadastre novos fiéis nos carnês disponíveis, consulte contatos completos e acompanhe a situação cadastral da comunidade."
        actions={
          <>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={cadastrados.length === 0}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#d6c5b3] bg-white px-3 py-2 text-xs font-semibold text-[#742010] hover:bg-[#fdf6dc] disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              Exportar Lista (.CSV)
            </button>

            {!readOnly && (
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#9e321c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#742010]"
              >
                <UserPlus className="h-4 w-4" />
                {showCreateForm ? 'Ocultar formulário' : 'Novo Contribuinte'}
              </button>
            )}
          </>
        }
      />

      {/* Cards de resumo dos contribuintes */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#eadfd3] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#6b4c43]">
            <span>Contribuintes Cadastrados</span>
            <Users className="h-4 w-4 text-[#9e321c]" />
          </div>
          <p className="tabular-nums mt-1.5 text-2xl font-bold text-[#742010]">
            {stats.totalCadastrados}{' '}
            <span className="text-sm font-normal text-[#6b4c43]">
              / {carnes.length}
            </span>
          </p>
          <p className="mt-1 text-xs text-[#6b4c43]">
            {stats.ativos} ativos · {stats.disponiveis} carnês livres
          </p>
        </div>

        <div className="rounded-xl border border-[#eadfd3] bg-white p-4">
          <div className="text-xs font-medium text-[#6b4c43]">Comprometimento Mensal</div>
          <p className="tabular-nums mt-1.5 text-2xl font-bold text-[#9e321c]">
            {formatCurrency(stats.comprometimentoMensal)}
          </p>
          <p className="mt-1 text-xs text-[#6b4c43]">
            Previsão 12 meses: {formatCurrency(stats.totalPrev12x)}
          </p>
        </div>

        <div className="rounded-xl border border-[#eadfd3] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#6b4c43]">
            <span>Contatos com Telefone</span>
            <Phone className="h-4 w-4 text-[#d6942a]" />
          </div>
          <p className="tabular-nums mt-1.5 text-2xl font-bold text-[#742010]">
            {stats.comTelefone}{' '}
            <span className="text-sm font-normal text-[#6b4c43]">
              de {stats.totalCadastrados}
            </span>
          </p>
          <p className="mt-1 text-xs text-[#6b4c43]">
            Prontos para lembrete via WhatsApp
          </p>
        </div>

        <div className="rounded-xl border border-[#eadfd3] bg-white p-4">
          <div className="text-xs font-medium text-[#6b4c43]">Situação Geral</div>
          <p className="tabular-nums mt-1.5 text-2xl font-bold text-emerald-700">
            {carnes.filter((c) => c.statusCategoria === 'quitado').length} quitado(s)
          </p>
          <p className="mt-1 text-xs text-rose-700">
            {carnes.filter((c) => c.statusCategoria === 'atrasado').length} com parcela(s) em
            atraso
          </p>
        </div>
      </section>

      {feedback && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          {feedback}
        </div>
      )}

      {/* Formulário para Cadastrar Novo Contribuinte */}
      {!readOnly && showCreateForm && (
        <form
          onSubmit={(e) => void handleCadastrar(e, false)}
          className="rounded-xl border border-[#eadfd3] bg-white p-5 space-y-4"
        >
          <div className="flex items-center gap-2 text-base font-semibold text-[#742010]">
            <UserPlus className="h-5 w-5 text-[#9e321c]" />
            Cadastrar Novo Contribuinte no Carnê
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-3">
              <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                Carnê disponível
              </label>
              <select
                value={selectedCarneId}
                onChange={(e) => setSelectedCarneId(e.target.value)}
                disabled={carnesDisponiveis.length === 0}
                className="w-full rounded-lg border border-[#d6c5b3] bg-white px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              >
                {carnesDisponiveis.length === 0 ? (
                  <option value="">Sem carnês livres</option>
                ) : (
                  carnesDisponiveis.map((c) => (
                    <option key={c.id} value={c.id}>
                      Carnê Nº {c.numeroFormatado} (Livre)
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="md:col-span-5">
              <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                Nome completo *
              </label>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: Maria Aparecida dos Santos"
                className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>

            <div className="md:col-span-12">
              <TelefonesEditor items={telefonesDraft} onChange={setTelefonesDraft} />
            </div>

            <div className="md:col-span-4">
              <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                Valor mensal combinado (R$)
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {FAIXAS_SUGERIDAS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setValorMensal(String(v))}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                      valorMensal === String(v)
                        ? 'bg-[#9e321c] text-white'
                        : 'border border-[#d6c5b3] bg-[#faf6f0] text-[#742010]'
                    }`}
                  >
                    R$ {v}
                  </button>
                ))}
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={valorMensal}
                  onChange={(e) => setValorMensal(e.target.value)}
                  className="w-24 rounded-lg border border-[#d6c5b3] px-2.5 py-1 text-sm focus:border-[#9e321c] focus:outline-none"
                />
              </div>
            </div>

            <div className="md:col-span-3">
              <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                Data de entrega
              </label>
              <input
                type="date"
                value={dataEntrega}
                onChange={(e) => setDataEntrega(e.target.value)}
                className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>

            <div className="md:col-span-5">
              <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                Observações / Pastoral / Endereço
              </label>
              <input
                type="text"
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Ex: Pastoral do Dízimo, Rua B, melhor dia 10"
                className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button
              type="submit"
              disabled={saving || carnesDisponiveis.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#9e321c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {saving ? 'Salvando…' : 'Salvar Cadastro'}
            </button>
            <button
              type="button"
              disabled={saving || carnesDisponiveis.length === 0 || !nome.trim()}
              onClick={(e) => void handleCadastrar(e, true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6942a] bg-[#fdf6dc] px-4 py-2 text-sm font-semibold text-[#742010] hover:bg-amber-100 disabled:opacity-50"
            >
              Salvar e dar baixa na 1ª parcela
            </button>
          </div>
        </form>
      )}

      {/* Filtros + Lista Geral */}
      <section className="space-y-4 rounded-xl border border-[#eadfd3] bg-white p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#6b4c43]" />
            <input
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar contribuinte por nome, telefone, nº do carnê ou observação…"
              className="w-full rounded-lg border border-[#d6c5b3] py-2 pr-3 pl-9 text-sm focus:border-[#9e321c] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filtroSituacao}
              onChange={(e) => setFiltroSituacao(e.target.value as FiltroSituacao)}
              className="rounded-lg border border-[#d6c5b3] bg-white px-3 py-2 text-xs font-medium text-[#2b1410]"
            >
              <option value="cadastrados">Somente Cadastrados ({cadastrados.length})</option>
              <option value="todos">Todos os {carnes.length} carnês</option>
              <option value="quitado">Quitados (12/12)</option>
              <option value="atrasado">Com Atraso</option>
              <option value="sem_pagto">Sem Pagamento</option>
              <option value="devolvido">Devolvidos / Desistência</option>
            </select>

            <select
              value={faixaFilter}
              onChange={(e) => setFaixaFilter(e.target.value)}
              className="rounded-lg border border-[#d6c5b3] bg-white px-3 py-2 text-xs font-medium text-[#2b1410]"
            >
              <option value="todas">Todas as faixas</option>
              {FAIXAS_SUGERIDAS.map((v) => (
                <option key={v} value={String(v)}>
                  R$ {v}
                </option>
              ))}
              <option value="outros">Outros valores</option>
            </select>
          </div>
        </div>

        {/* Cartões Mobile e Tablet Retrato (< 1024px) */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden">
          {filtrados.length === 0 ? (
            <div className="col-span-full rounded-lg border border-[#eadfd3] px-4 py-8 text-center text-xs text-[#6b4c43]">
              Nenhum contribuinte encontrado para os filtros aplicados.
            </div>
          ) : (
            filtrados.map((c) => {
              return (
                <div
                  key={c.id}
                  className="rounded-xl border border-[#eadfd3] bg-[#faf6f0]/60 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-[#9e321c] px-2 py-0.5 font-mono text-xs font-bold text-white">
                          {c.numeroFormatado}
                        </span>
                        <span className="truncate text-sm font-bold text-[#2b1410]">
                          {c.contribuinteNome || '(Carnê livre)'}
                        </span>
                      </div>
                      {c.observacoes && (
                        <p className="mt-1 text-[11px] text-[#6b4c43]">{c.observacoes}</p>
                      )}
                    </div>
                    <StatusBadge label={c.statusCalculado} categoria={c.statusCategoria} />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-[#6b4c43]">
                    <div>
                      Mensal:{' '}
                      <strong className="tabular-nums text-[#742010]">
                        {c.valorSugerido !== null ? formatCurrency(c.valorSugerido) : '—'}
                      </strong>
                    </div>
                    <div className="text-right">
                      Pago:{' '}
                      <strong className="tabular-nums text-[#9e321c]">
                        {formatCurrency(c.totalPago)} ({c.parcelasPagas}/{campanha.totalParcelas})
                      </strong>
                    </div>
                    <div>Entrega: {c.dataEntrega ? formatDateBR(c.dataEntrega) : '—'}</div>
                    <div className="col-span-2 space-y-1 border-t border-[#efe6da] pt-2">
                      {(() => {
                        const phones = getAllPhones(c);
                        if (phones.length === 0) {
                          return <span className="text-[#8a6d63]">Sem telefone cadastrado</span>;
                        }
                        return phones.map((ph) => {
                          const url = buildWhatsAppUrl(
                            ph.numero,
                            `Paz e bem, ${c.contribuinteNome.split(' ')[0]}! Contato do Santuário Senhor do Bonfim sobre o Carnê Nº ${c.numeroFormatado}.`,
                          );
                          return (
                            <div
                              key={ph.id}
                              className="flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <span className="tabular-nums font-medium text-[#2b1410]">
                                  {ph.numero}
                                </span>
                                {phones.length > 1 && (
                                  <span className="ml-1.5 rounded bg-[#f5efe6] px-1.5 py-0.5 text-[11px] text-[#6b4c43]">
                                    {ph.rotulo}
                                  </span>
                                )}
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handleCopyPhone(ph.id, ph.numero)}
                                  className="min-h-[34px] rounded-md border border-[#d6c5b3] bg-white px-2 text-[#6b4c43]"
                                  aria-label={`Copiar ${ph.numero}`}
                                >
                                  {copiedPhoneId === ph.id ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                {url && (
                                  <a
                                    href={url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-800 border border-emerald-200"
                                    title={`WhatsApp (${ph.rotulo})`}
                                  >
                                    <MessageCircle className="h-3.5 w-3.5" />
                                    WhatsApp
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>

                  {!readOnly && (
                    <div className="flex flex-wrap gap-2 border-t border-[#eadfd3] pt-2.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(c)}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-lg border border-[#d6c5b3] bg-white px-2.5 py-2 text-xs font-medium text-[#742010]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenBaixa(c.id)}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-lg bg-[#9e321c] px-2.5 py-2 text-xs font-semibold text-white"
                      >
                        + Baixa
                      </button>
                      {onRemoveContribuinte && c.contribuinteNome.trim() && (
                        <button
                          type="button"
                          onClick={() => setDeletingTarget(c)}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-semibold text-rose-800"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Excluir
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Tabela Desktop (>= 1024px) */}
        <div className="hidden overflow-x-auto rounded-lg border border-[#eadfd3] lg:block">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#eadfd3] bg-[#faf6f0] text-[#6b4c43]">
                <th className="px-3 py-2.5 font-semibold">Carnê</th>
                <th className="px-3 py-2.5 font-semibold">Contribuinte / Observações</th>
                <th className="px-3 py-2.5 font-semibold">Telefone / WhatsApp</th>
                <th className="px-3 py-2.5 font-semibold">Mensal (12x)</th>
                <th className="px-3 py-2.5 font-semibold">Entrega</th>
                <th className="px-3 py-2.5 font-semibold">Pagamentos</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                {!readOnly && <th className="px-3 py-2.5 text-right font-semibold">Ações</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1e7dc]">
              {filtrados.length === 0 ? (
                <tr>
                  <td
                    colSpan={readOnly ? 7 : 8}
                    className="px-4 py-8 text-center text-[#6b4c43]"
                  >
                    Nenhum contribuinte encontrado para os filtros aplicados.
                  </td>
                </tr>
              ) : (
                filtrados.map((c) => {
                  return (
                    <tr key={c.id} className="hover:bg-[#faf6f0]/70">
                      <td className="px-3 py-2.5 font-mono font-bold text-[#9e321c]">
                        {c.numeroFormatado}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-[#2b1410]">
                          {c.contribuinteNome || (
                            <span className="italic text-[#6b4c43]">(Carnê livre)</span>
                          )}
                        </div>
                        {c.observacoes && (
                          <div className="mt-0.5 text-[11px] text-[#6b4c43]">
                            {c.observacoes}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {(() => {
                          const phones = getAllPhones(c);
                          if (phones.length === 0) return '—';
                          return (
                            <div className="space-y-1">
                              {phones.map((ph) => {
                                const url = buildWhatsAppUrl(
                                  ph.numero,
                                  `Paz e bem, ${c.contribuinteNome.split(' ')[0]}! Contato do Santuário Senhor do Bonfim sobre o Carnê Nº ${c.numeroFormatado}.`,
                                );
                                return (
                                  <div key={ph.id} className="flex items-center gap-1.5">
                                    <span className="tabular-nums text-[#2b1410]">
                                      {ph.numero}
                                    </span>
                                    {phones.length > 1 && (
                                      <span className="rounded bg-[#f5efe6] px-1.5 py-0.5 text-[11px] text-[#6b4c43]">
                                        {ph.rotulo}
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => void handleCopyPhone(ph.id, ph.numero)}
                                      title="Copiar número"
                                      className="rounded p-1 text-[#6b4c43] hover:bg-[#fdf6dc] hover:text-[#742010]"
                                    >
                                      {copiedPhoneId === ph.id ? (
                                        <Check className="h-3 w-3 text-emerald-700" />
                                      ) : (
                                        <Copy className="h-3 w-3" />
                                      )}
                                    </button>
                                    {url && (
                                      <a
                                        href={url}
                                        target="_blank"
                                        rel="noreferrer"
                                        title={`Abrir ${ph.rotulo} no WhatsApp`}
                                        className="rounded bg-emerald-50 p-1 text-emerald-700 hover:bg-emerald-100"
                                      >
                                        <MessageCircle className="h-3.5 w-3.5" />
                                      </a>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">
                        {c.valorSugerido !== null ? (
                          <div>
                            <div className="font-semibold text-[#742010]">
                              {formatCurrency(c.valorSugerido)}
                            </div>
                            <div className="text-[11px] text-[#6b4c43]">
                              Prev: {formatCurrency(c.previsao12x)}
                            </div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">
                        {c.dataEntrega ? formatDateBR(c.dataEntrega) : '—'}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">
                        <div className="font-semibold text-[#2b1410]">
                          {c.parcelasPagas}/{campanha.totalParcelas} parc.
                        </div>
                        <div className="text-[11px] text-[#9e321c]">
                          {formatCurrency(c.totalPago)}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge
                          label={c.statusCalculado}
                          categoria={c.statusCategoria}
                        />
                      </td>
                      {!readOnly && (
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              className="inline-flex items-center gap-1 rounded border border-[#d6c5b3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#742010] hover:bg-[#fdf6dc]"
                            >
                              <Edit3 className="h-3 w-3" />
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenBaixa(c.id)}
                              className="inline-flex items-center gap-1 rounded bg-[#9e321c] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#742010]"
                            >
                              + Baixa
                            </button>
                            {onRemoveContribuinte && c.contribuinteNome.trim() && (
                              <button
                                type="button"
                                onClick={() => setDeletingTarget(c)}
                                title="Excluir contribuinte"
                                className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-800 hover:bg-rose-100"
                              >
                                <Trash2 className="h-3 w-3" />
                                Excluir
                              </button>
                            )}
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
      </section>

      {/* Modal de Edição Completa */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditing(null)}
        >
          <div
            className="anim-sheet-up sm:anim-modal-in overscroll-contain max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-[#eadfd3] bg-white pb-[env(safe-area-inset-bottom,0px)] shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-[#9e321c] px-5 py-4 text-white">
              <h2 className="font-display text-lg font-bold">
                Editar Contribuinte — Carnê Nº {editing.numeroFormatado}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded p-1 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3.5 p-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                  Nome completo
                </label>
                <input
                  type="text"
                  value={editNome}
                  onChange={(e) => setEditNome(e.target.value)}
                  className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                />
              </div>

              <TelefonesEditor items={editTelefones} onChange={setEditTelefones} />

              <div>
                <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                  Valor mensal (R$)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editValor}
                  onChange={(e) => setEditValor(e.target.value)}
                  className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                    Data de entrega
                  </label>
                  <input
                    type="date"
                    value={editEntrega}
                    onChange={(e) => setEditEntrega(e.target.value)}
                    className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                    Situação manual
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full rounded-lg border border-[#d6c5b3] bg-white px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                  >
                    <option value="">Ativo (automático)</option>
                    <option value="Devolvido">Devolvido</option>
                    <option value="Desistência">Desistência</option>
                    <option value="Cancelado">Cancelado</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                  Observações
                </label>
                <textarea
                  rows={2}
                  value={editObs}
                  onChange={(e) => setEditObs(e.target.value)}
                  className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-lg border border-[#d6c5b3] px-4 py-2 text-xs font-semibold text-[#2b1410]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#9e321c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
                >
                  {saving ? 'Salvando…' : 'Salvar Alterações'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal de Confirmação de Exclusão de Contribuinte */}
      {deletingTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !deleting && setDeletingTarget(null)}
        >
          <div
            className="anim-sheet-up sm:anim-modal-in overscroll-contain max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-[#eadfd3] bg-white pb-[env(safe-area-inset-bottom,0px)] shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-rose-700 px-5 py-4 text-white">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-200" />
                <h2 className="font-display text-lg font-bold">
                  Excluir Contribuinte
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDeletingTarget(null)}
                className="rounded p-1 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-5 text-xs text-[#2b1410]">
              <p className="text-sm">
                Remover <strong>{deletingTarget.contribuinteNome}</strong> do{' '}
                <strong>Carnê Nº {deletingTarget.numeroFormatado}</strong>?
              </p>

              {deletingTarget.parcelasPagas > 0 ? (
                <div className="space-y-3 rounded-xl border border-amber-300 bg-[#fdf6dc] p-3.5 text-[#742010]">
                  <p>
                    <strong>Atenção:</strong> este carnê já possui{' '}
                    <strong>{deletingTarget.parcelasPagas} parcela(s) paga(s)</strong> no valor
                    total de <strong>{formatCurrency(deletingTarget.totalPago)}</strong>.
                  </p>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void handleConfirmDelete(true)}
                      className="w-full rounded-lg bg-rose-700 px-3 py-2 font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                    >
                      {deleting
                        ? 'Excluindo…'
                        : 'Excluir contribuinte e apagar também os pagamentos deste carnê'}
                    </button>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void handleConfirmDelete(false)}
                      className="w-full rounded-lg border border-[#d6942a] bg-white px-3 py-2 font-semibold text-[#742010] hover:bg-amber-50 disabled:opacity-50"
                    >
                      Remover só os dados da pessoa (manter pagamentos já feitos no caixa)
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-[#6b4c43]">
                    O cadastro será removido e o Carnê Nº{' '}
                    <strong>{deletingTarget.numeroFormatado}</strong> voltará a ficar{' '}
                    <strong>Disponível</strong> para outra pessoa.
                  </p>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setDeletingTarget(null)}
                      className="rounded-lg border border-[#d6c5b3] px-4 py-2 font-semibold text-[#2b1410]"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void handleConfirmDelete(false)}
                      className="rounded-lg bg-rose-700 px-4 py-2 font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                    >
                      {deleting ? 'Excluindo…' : 'Confirmar exclusão'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
