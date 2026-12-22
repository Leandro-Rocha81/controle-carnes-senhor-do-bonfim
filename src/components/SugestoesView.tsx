import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit3,
  Lightbulb,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  CATEGORIAS_SUGESTAO,
  CategoriaSugestao,
  StatusSugestao,
  SugestaoMelhoria,
} from '../types/domain';
import {
  AvaliarSugestaoInput,
  CreateSugestaoInput,
  UpdateSugestaoInput,
} from '../services/repository';
import { PageHeader } from './PageHeader';
import { ConfirmDialog } from './ConfirmDialog';

interface SugestoesViewProps {
  sugestoes: SugestaoMelhoria[];
  isSuperadmin: boolean;
  currentUserId: string;
  currentUserEmail: string;
  onCreate: (input: CreateSugestaoInput) => Promise<void>;
  onUpdate: (sugestaoId: string, input: UpdateSugestaoInput) => Promise<void>;
  onAvaliar: (sugestaoId: string, input: AvaliarSugestaoInput) => Promise<void>;
  onDelete: (sugestaoId: string) => Promise<void>;
}

const STATUS_META: Record<
  StatusSugestao,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    description: string;
    icon: typeof Clock;
  }
> = {
  pendente: {
    label: 'Pendente',
    shortLabel: 'Pendentes',
    badgeClass: 'border-[#ecd596] bg-[#fdf6dc] text-[#9a5b08]',
    description: 'Aguardando avaliação da administração.',
    icon: Clock,
  },
  em_analise: {
    label: 'Em análise',
    shortLabel: 'Em análise',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    description: 'Em estudo técnico ou de prioridade.',
    icon: Sparkles,
  },
  aprovada: {
    label: 'Aprovada para implementar',
    shortLabel: 'Aprovadas',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    description: 'Aprovada e prevista para implementação.',
    icon: CheckCircle2,
  },
  implementada: {
    label: 'Implementada',
    shortLabel: 'Implementadas',
    badgeClass: 'border-emerald-300 bg-emerald-100/80 text-emerald-900',
    description: 'Melhoria já entregue no sistema.',
    icon: CheckCircle2,
  },
  nao_implementada: {
    label: 'Não será implementada',
    shortLabel: 'Não implementadas',
    badgeClass: 'border-[#d6c5b3] bg-[#f5efe6] text-[#6b4c43]',
    description: 'Arquivada pela administração (veja o parecer abaixo).',
    icon: XCircle,
  },
};

const ALL_STATUSES: StatusSugestao[] = [
  'pendente',
  'em_analise',
  'aprovada',
  'implementada',
  'nao_implementada',
];

type FilterTab = 'todas' | 'minhas' | StatusSugestao;

function formatCodigo(seq: number): string {
  return `SUG-${String(seq || 0).padStart(3, '0')}`;
}

function formatDateTimePt(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function SugestoesView({
  sugestoes,
  isSuperadmin,
  currentUserId,
  currentUserEmail,
  onCreate,
  onUpdate,
  onAvaliar,
  onDelete,
}: SugestoesViewProps) {
  // Formulário de nova sugestão
  const [categoria, setCategoria] = useState<CategoriaSugestao>('Interface / Visual');
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Filtros e busca
  const [filterTab, setFilterTab] = useState<FilterTab>('todas');
  const [busca, setBusca] = useState('');

  // Modal editar sugestão
  const [editing, setEditing] = useState<SugestaoMelhoria | null>(null);
  const [editCategoria, setEditCategoria] = useState<CategoriaSugestao>('Outros');
  const [editTitulo, setEditTitulo] = useState('');
  const [editDescricao, setEditDescricao] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');

  // Modal avaliar / responder (Superadmin)
  const [reviewing, setReviewing] = useState<SugestaoMelhoria | null>(null);
  const [reviewStatus, setReviewStatus] = useState<StatusSugestao>('em_analise');
  const [reviewResposta, setReviewResposta] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);
  const [reviewError, setReviewError] = useState('');

  // Exclusão via ConfirmDialog
  const [deleting, setDeleting] = useState<SugestaoMelhoria | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (editing && !editSaving) setEditing(null);
      if (reviewing && !reviewSaving) setReviewing(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editing, editSaving, reviewing, reviewSaving]);

  const isAuthor = (s: SugestaoMelhoria): boolean => {
    if (currentUserId && s.autorId && s.autorId === currentUserId) return true;
    if (
      currentUserEmail &&
      s.autorEmail &&
      s.autorEmail.toLowerCase() === currentUserEmail.toLowerCase()
    ) {
      return true;
    }
    return false;
  };

  const stats = useMemo(() => {
    let pendente = 0;
    let emAnalise = 0;
    let aprovada = 0;
    let implementada = 0;
    let naoImplementada = 0;
    let minhas = 0;
    for (const s of sugestoes) {
      if (s.status === 'pendente') pendente += 1;
      else if (s.status === 'em_analise') emAnalise += 1;
      else if (s.status === 'aprovada') aprovada += 1;
      else if (s.status === 'implementada') implementada += 1;
      else if (s.status === 'nao_implementada') naoImplementada += 1;
      if (
        (currentUserId && s.autorId === currentUserId) ||
        (currentUserEmail &&
          s.autorEmail.toLowerCase() === currentUserEmail.toLowerCase())
      ) {
        minhas += 1;
      }
    }
    return {
      total: sugestoes.length,
      pendente,
      emAnalise,
      aprovada,
      implementada,
      naoImplementada,
      aguardandoGrupo: pendente + emAnalise,
      entregueGrupo: aprovada + implementada,
      minhas,
    };
  }, [sugestoes, currentUserId, currentUserEmail]);

  const filtered = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return sugestoes.filter((s) => {
      if (filterTab === 'minhas' && !isAuthor(s)) return false;
      if (
        filterTab !== 'todas' &&
        filterTab !== 'minhas' &&
        s.status !== filterTab
      ) {
        return false;
      }
      if (!q) return true;
      return (
        formatCodigo(s.codigoSequencial).toLowerCase().includes(q) ||
        s.titulo.toLowerCase().includes(q) ||
        s.descricao.toLowerCase().includes(q) ||
        s.categoria.toLowerCase().includes(q) ||
        s.autorNome.toLowerCase().includes(q) ||
        s.autorEmail.toLowerCase().includes(q) ||
        s.respostaAdmin.toLowerCase().includes(q)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sugestoes, filterTab, busca, currentUserId, currentUserEmail]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const t = titulo.trim();
    const d = descricao.trim();
    if (t.length < 3) {
      setFormError('Informe um título curto com pelo menos 3 caracteres.');
      return;
    }
    if (d.length < 5) {
      setFormError('Descreva sua sugestão com pelo menos 5 caracteres.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreate({ categoria, titulo: t, descricao: d });
      setTitulo('');
      setDescricao('');
      setCategoria('Interface / Visual');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao enviar sugestão.');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (s: SugestaoMelhoria) => {
    setEditing(s);
    setEditCategoria(s.categoria);
    setEditTitulo(s.titulo);
    setEditDescricao(s.descricao);
    setEditError('');
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setEditError('');
    setEditSaving(true);
    try {
      await onUpdate(editing.id, {
        categoria: editCategoria,
        titulo: editTitulo,
        descricao: editDescricao,
      });
      setEditing(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Erro ao salvar alterações.');
    } finally {
      setEditSaving(false);
    }
  };

  const openReviewModal = (s: SugestaoMelhoria) => {
    setReviewing(s);
    setReviewStatus(s.status);
    setReviewResposta(s.respostaAdmin);
    setReviewError('');
  };

  const handleSaveReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!reviewing) return;
    setReviewError('');
    setReviewSaving(true);
    try {
      await onAvaliar(reviewing.id, {
        status: reviewStatus,
        respostaAdmin: reviewResposta,
      });
      setReviewing(null);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Erro ao registrar avaliação.');
    } finally {
      setReviewSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await onDelete(deleting.id);
      setDeleting(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  const filterPills: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: 'todas', label: 'Todas', count: stats.total },
    { id: 'minhas', label: 'Minhas sugestões', count: stats.minhas },
    { id: 'pendente', label: 'Pendentes', count: stats.pendente },
    { id: 'em_analise', label: 'Em análise', count: stats.emAnalise },
    { id: 'aprovada', label: 'Aprovadas', count: stats.aprovada },
    { id: 'implementada', label: 'Implementadas', count: stats.implementada },
    {
      id: 'nao_implementada',
      label: 'Não implementadas',
      count: stats.naoImplementada,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Participação & Melhoria Contínua"
        title="Sugestões de Melhorias"
        subtitle="Envie ideias para aprimorar o sistema da campanha e acompanhe quais sugestões serão implementadas ou não."
        badge={
          stats.pendente > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#ecd596] bg-[#fdf6dc] px-2.5 py-0.5 text-[11px] font-bold text-[#9a5b08]">
              <Clock className="h-3 w-3" />
              {stats.pendente} {stats.pendente === 1 ? 'pendente' : 'pendentes'}
            </span>
          ) : undefined
        }
      />

      {/* Faixa de KPIs */}
      <section
        aria-label="Resumo das sugestões"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <div className="rounded-2xl border border-[#eadfd3] bg-white p-4">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#6b4c43]">
            <span>Total enviadas</span>
            <Lightbulb className="h-4 w-4 text-[#9e321c]" />
          </div>
          <div className="font-display mt-2 text-2xl font-bold tabular-nums text-[#742010]">
            {stats.total}
          </div>
          <div className="mt-1 text-[11px] text-[#6b4c43]">
            Ideias registradas pela equipe
          </div>
        </div>

        <div className="rounded-2xl border border-[#ecd596] bg-[#fdf6dc]/70 p-4">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#9a5b08]">
            <span>Em análise / Pendentes</span>
            <Clock className="h-4 w-4 text-[#b45309]" />
          </div>
          <div className="font-display mt-2 text-2xl font-bold tabular-nums text-[#9a5b08]">
            {stats.aguardandoGrupo}
          </div>
          <div className="mt-1 text-[11px] text-[#742010]/80">
            {stats.pendente} pendente(s) · {stats.emAnalise} em análise
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-emerald-800">
            <span>Aprovadas / Implementadas</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="font-display mt-2 text-2xl font-bold tabular-nums text-emerald-900">
            {stats.entregueGrupo}
          </div>
          <div className="mt-1 text-[11px] text-emerald-800/80">
            {stats.aprovada} aprovada(s) · {stats.implementada} entregue(s)
          </div>
        </div>

        <div className="rounded-2xl border border-[#d6c5b3] bg-[#f5efe6] p-4">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#6b4c43]">
            <span>Não implementadas</span>
            <XCircle className="h-4 w-4 text-[#6b4c43]" />
          </div>
          <div className="font-display mt-2 text-2xl font-bold tabular-nums text-[#4a2b24]">
            {stats.naoImplementada}
          </div>
          <div className="mt-1 text-[11px] text-[#6b4c43]">
            Arquivadas após avaliação
          </div>
        </div>
      </section>

      {/* Formulário para enviar nova sugestão (aberto para todos os usuários autenticados) */}
      <section className="rounded-2xl border border-[#eadfd3] bg-white p-4 sm:p-5">
        <div className="mb-3 flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fdf6dc] text-[#9e321c]">
            <Lightbulb className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#742010]">
              Enviar nova sugestão de melhoria
            </h2>
            <p className="mt-0.5 text-xs text-[#6b4c43]">
              Toda sugestão enviada fica registrada para análise da administração e poderá
              ser implementada ou não, sempre com retorno aqui nesta tela.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label
                htmlFor="sugestao-categoria"
                className="mb-1 block text-xs font-semibold text-[#4a2b24]"
              >
                Área do sistema
              </label>
              <select
                id="sugestao-categoria"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as CategoriaSugestao)}
                className="min-h-[44px] w-full rounded-lg border border-[#d6c5b3] bg-white px-3 py-2 text-sm text-[#2b1410] focus:border-[#9e321c] focus:outline-none focus:ring-2 focus:ring-[#f2cb16]/40"
              >
                {CATEGORIAS_SUGESTAO.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="sugestao-titulo"
                className="mb-1 block text-xs font-semibold text-[#4a2b24]"
              >
                Título resumido da melhoria
              </label>
              <input
                id="sugestao-titulo"
                type="text"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                maxLength={120}
                placeholder="Ex.: Filtro por mês na aba de lançamentos"
                className="min-h-[44px] w-full rounded-lg border border-[#d6c5b3] bg-white px-3 py-2 text-sm text-[#2b1410] placeholder:text-[#9c8279] focus:border-[#9e321c] focus:outline-none focus:ring-2 focus:ring-[#f2cb16]/40"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="sugestao-descricao"
              className="mb-1 block text-xs font-semibold text-[#4a2b24]"
            >
              Descrição detalhada
            </label>
            <textarea
              id="sugestao-descricao"
              rows={3}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              maxLength={2000}
              placeholder="Explique o que pode melhorar ou como essa mudança ajudaria no dia a dia da tesouraria…"
              className="w-full rounded-lg border border-[#d6c5b3] bg-white px-3 py-2.5 text-sm text-[#2b1410] placeholder:text-[#9c8279] focus:border-[#9e321c] focus:outline-none focus:ring-2 focus:ring-[#f2cb16]/40"
            />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] text-[#6b4c43]">
              Enviando como{' '}
              <span className="font-semibold text-[#4a2b24]">{currentUserEmail}</span>
              . Você poderá editar ou excluir sua sugestão enquanto ela estiver pendente.
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#9e321c] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#742010] disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {submitting ? 'Enviando…' : 'Enviar sugestão'}
            </button>
          </div>
        </form>
      </section>

      {/* Filtros e busca */}
      <section className="rounded-2xl border border-[#eadfd3] bg-white p-4 space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8a6d63]" />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por título, código, categoria ou autor…"
            className="min-h-[42px] w-full rounded-lg border border-[#d6c5b3] bg-[#faf6f0]/60 py-2 pr-3 pl-9 text-sm text-[#2b1410] placeholder:text-[#8a6d63] focus:border-[#9e321c] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#f2cb16]/40"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {filterPills.map((pill) => {
            const active = filterTab === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilterTab(pill.id)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#9e321c] bg-[#9e321c] text-white'
                    : 'border-[#eadfd3] bg-[#faf6f0] text-[#4a2b24] hover:border-[#d6c5b3] hover:bg-[#f5efe6]'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-[#eadfd3] text-[#742010]'
                  }`}
                >
                  {pill.count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Lista de sugestões */}
      <section className="space-y-3" aria-label="Lista de sugestões enviadas">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#d6c5b3] bg-white px-6 py-12 text-center">
            <Lightbulb className="mx-auto h-8 w-8 text-[#d6942a]" />
            <h3 className="mt-3 text-sm font-bold text-[#742010]">
              Nenhuma sugestão encontrada
            </h3>
            <p className="mx-auto mt-1 max-w-md text-xs text-[#6b4c43]">
              {sugestoes.length === 0
                ? 'Seja o primeiro a enviar uma ideia de melhoria usando o formulário acima.'
                : 'Tente limpar a busca ou selecionar outro filtro de status.'}
            </p>
          </div>
        ) : (
          filtered.map((s) => {
            const meta = STATUS_META[s.status] ?? STATUS_META.pendente;
            const StatusIcon = meta.icon;
            const mine = isAuthor(s);
            const canEditOrDelete = isSuperadmin || (mine && s.status === 'pendente');
            const hasAdminBlock =
              Boolean(s.respostaAdmin.trim()) ||
              (s.status !== 'pendente' && Boolean(s.avaliadoPor));

            return (
              <article
                key={s.id}
                className="rounded-2xl border border-[#eadfd3] bg-white p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-[#eadfd3] bg-[#faf6f0] px-2 py-0.5 font-mono text-[11px] font-bold text-[#742010]">
                        {formatCodigo(s.codigoSequencial)}
                      </span>
                      <span className="rounded-full border border-[#d6c5b3] bg-[#f5efe6] px-2.5 py-0.5 text-[11px] font-semibold text-[#4a2b24]">
                        {s.categoria}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                      >
                        <StatusIcon className="h-3 w-3 shrink-0" />
                        {meta.label}
                      </span>
                      {mine && (
                        <span className="rounded-full bg-[#fdf6dc] px-2 py-0.5 text-[11px] font-semibold text-[#9e321c]">
                          Enviada por você
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-bold leading-snug text-[#2b1410]">
                      {s.titulo}
                    </h3>

                    <p className="whitespace-pre-line text-sm leading-relaxed text-[#4a2b24]">
                      {s.descricao}
                    </p>

                    {hasAdminBlock && (
                      <div className="mt-3 rounded-xl border border-[#eadfd3] bg-[#faf6f0] p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[#742010]">
                          <span className="inline-flex items-center gap-1.5">
                            <ShieldCheck className="h-3.5 w-3.5 text-[#9e321c]" />
                            Parecer da Administração
                          </span>
                          {s.avaliadoEm && (
                            <span className="font-normal text-[#6b4c43]">
                              {formatDateTimePt(s.avaliadoEm)}
                            </span>
                          )}
                        </div>
                        {s.respostaAdmin.trim() ? (
                          <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-[#2b1410]">
                            {s.respostaAdmin}
                          </p>
                        ) : (
                          <p className="mt-1 text-xs italic text-[#6b4c43]">
                            {meta.description}
                          </p>
                        )}
                        {s.avaliadoPor && (
                          <div className="mt-1.5 text-[11px] text-[#6b4c43]">
                            Avaliado por: <span className="font-semibold">{s.avaliadoPor}</span>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] text-[#6b4c43]">
                      <span>
                        Autor:{' '}
                        <strong className="font-semibold text-[#4a2b24]">
                          {s.autorNome || s.autorEmail || 'Usuário do sistema'}
                        </strong>
                        {s.autorNome &&
                          s.autorEmail &&
                          s.autorNome.toLowerCase() !== s.autorEmail.toLowerCase() && (
                            <span> ({s.autorEmail})</span>
                          )}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Enviada em {formatDateTimePt(s.createdAt)}</span>
                      {s.updatedAt && s.updatedAt !== s.createdAt && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Atualizada em {formatDateTimePt(s.updatedAt)}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {(isSuperadmin || canEditOrDelete) && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0 sm:flex-col sm:items-stretch">
                      {isSuperadmin && (
                        <button
                          type="button"
                          onClick={() => openReviewModal(s)}
                          className="inline-flex min-h-[40px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-[#9e321c] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#742010]"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          Avaliar / Responder
                        </button>
                      )}
                      {canEditOrDelete && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(s)}
                            className="inline-flex min-h-[40px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-[#d6c5b3] bg-white px-3 py-1.5 text-xs font-semibold text-[#742010] transition-colors hover:bg-[#fdf6dc]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleting(s)}
                            className="inline-flex min-h-[40px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Excluir
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>

      {/* Modal: Editar sugestão */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="editar-sugestao-title"
          onClick={() => {
            if (!editSaving) setEditing(null);
          }}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-t-2xl sm:rounded-2xl border border-[#eadfd3] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-1.5 w-full bg-[#f2cb16]" />
            <div className="flex items-center justify-between border-b border-[#eadfd3] px-5 py-4">
              <div>
                <h3
                  id="editar-sugestao-title"
                  className="text-base font-bold text-[#742010]"
                >
                  Editar sugestão {formatCodigo(editing.codigoSequencial)}
                </h3>
                <p className="text-xs text-[#6b4c43]">
                  Ajuste a categoria, o título ou os detalhes da sua proposta.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                disabled={editSaving}
                aria-label="Fechar"
                className="rounded-lg p-1.5 text-[#6b4c43] hover:bg-[#fdf6dc] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3.5 p-5">
              {editError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                  {editError}
                </div>
              )}

              <div>
                <label
                  htmlFor="edit-sugestao-categoria"
                  className="mb-1 block text-xs font-semibold text-[#4a2b24]"
                >
                  Área do sistema
                </label>
                <select
                  id="edit-sugestao-categoria"
                  value={editCategoria}
                  onChange={(e) => setEditCategoria(e.target.value as CategoriaSugestao)}
                  className="min-h-[44px] w-full rounded-lg border border-[#d6c5b3] bg-white px-3 py-2 text-sm text-[#2b1410] focus:border-[#9e321c] focus:outline-none focus:ring-2 focus:ring-[#f2cb16]/40"
                >
                  {CATEGORIAS_SUGESTAO.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="edit-sugestao-titulo"
                  className="mb-1 block text-xs font-semibold text-[#4a2b24]"
                >
                  Título resumido
                </label>
                <input
                  id="edit-sugestao-titulo"
                  type="text"
                  value={editTitulo}
                  onChange={(e) => setEditTitulo(e.target.value)}
                  maxLength={120}
                  className="min-h-[44px] w-full rounded-lg border border-[#d6c5b3] bg-white px-3 py-2 text-sm text-[#2b1410] focus:border-[#9e321c] focus:outline-none focus:ring-2 focus:ring-[#f2cb16]/40"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-sugestao-descricao"
                  className="mb-1 block text-xs font-semibold text-[#4a2b24]"
                >
                  Descrição detalhada
                </label>
                <textarea
                  id="edit-sugestao-descricao"
                  rows={4}
                  value={editDescricao}
                  onChange={(e) => setEditDescricao(e.target.value)}
                  maxLength={2000}
                  className="w-full rounded-lg border border-[#d6c5b3] bg-white px-3 py-2.5 text-sm text-[#2b1410] focus:border-[#9e321c] focus:outline-none focus:ring-2 focus:ring-[#f2cb16]/40"
                />
              </div>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  disabled={editSaving}
                  className="min-h-[44px] sm:min-h-[38px] rounded-lg border border-[#d6c5b3] bg-white px-4 py-2 text-xs font-semibold text-[#742010] hover:bg-[#fdf6dc] disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="min-h-[44px] sm:min-h-[38px] rounded-lg bg-[#9e321c] px-5 py-2 text-xs font-semibold text-white hover:bg-[#742010] disabled:opacity-60"
                >
                  {editSaving ? 'Salvando…' : 'Salvar alterações'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Avaliar / Responder sugestão (Superadmin) */}
      {reviewing && isSuperadmin && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="avaliar-sugestao-title"
          onClick={() => {
            if (!reviewSaving) setReviewing(null);
          }}
        >
          <div
            className="w-full max-w-xl overflow-hidden rounded-t-2xl sm:rounded-2xl border border-[#eadfd3] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-1.5 w-full bg-[#f2cb16]" />
            <div className="flex items-center justify-between border-b border-[#eadfd3] px-5 py-4">
              <div className="min-w-0 pr-2">
                <h3
                  id="avaliar-sugestao-title"
                  className="text-base font-bold text-[#742010]"
                >
                  Avaliar {formatCodigo(reviewing.codigoSequencial)}
                </h3>
                <p className="truncate text-xs text-[#6b4c43]">{reviewing.titulo}</p>
              </div>
              <button
                type="button"
                onClick={() => setReviewing(null)}
                disabled={reviewSaving}
                aria-label="Fechar"
                className="rounded-lg p-1.5 text-[#6b4c43] hover:bg-[#fdf6dc] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveReview} className="space-y-4 p-5 max-h-[80vh] overflow-y-auto">
              {reviewError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                  {reviewError}
                </div>
              )}

              <div>
                <div className="mb-2 text-xs font-semibold text-[#4a2b24]">
                  Decisão / Status da sugestão
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ALL_STATUSES.map((st) => {
                    const meta = STATUS_META[st];
                    const Icon = meta.icon;
                    const selected = reviewStatus === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setReviewStatus(st)}
                        className={`flex min-h-[44px] items-start gap-2 rounded-xl border p-2.5 text-left transition-colors ${
                          selected
                            ? 'border-[#9e321c] bg-[#fdf6dc] ring-2 ring-[#f2cb16]/50'
                            : 'border-[#eadfd3] bg-white hover:bg-[#faf6f0]'
                        }`}
                      >
                        <Icon
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            selected ? 'text-[#9e321c]' : 'text-[#8a6d63]'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#2b1410]">
                            {meta.label}
                          </div>
                          <div className="text-[11px] text-[#6b4c43]">
                            {meta.description}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="avaliar-resposta-admin"
                  className="mb-1 block text-xs font-semibold text-[#4a2b24]"
                >
                  Resposta / Parecer para o autor (opcional)
                </label>
                <textarea
                  id="avaliar-resposta-admin"
                  rows={3}
                  value={reviewResposta}
                  onChange={(e) => setReviewResposta(e.target.value)}
                  maxLength={1500}
                  placeholder="Explique o motivo da decisão, previsão de entrega ou agradecimento pela ideia…"
                  className="w-full rounded-lg border border-[#d6c5b3] bg-white px-3 py-2.5 text-sm text-[#2b1410] placeholder:text-[#9c8279] focus:border-[#9e321c] focus:outline-none focus:ring-2 focus:ring-[#f2cb16]/40"
                />
              </div>

              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setReviewing(null)}
                  disabled={reviewSaving}
                  className="min-h-[44px] sm:min-h-[38px] rounded-lg border border-[#d6c5b3] bg-white px-4 py-2 text-xs font-semibold text-[#742010] hover:bg-[#fdf6dc] disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={reviewSaving}
                  className="min-h-[44px] sm:min-h-[38px] rounded-lg bg-[#9e321c] px-5 py-2 text-xs font-semibold text-white hover:bg-[#742010] disabled:opacity-60"
                >
                  {reviewSaving ? 'Salvando…' : 'Salvar avaliação'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmação de exclusão */}
      <ConfirmDialog
        open={Boolean(deleting)}
        title={
          deleting
            ? `Excluir sugestão ${formatCodigo(deleting.codigoSequencial)}?`
            : 'Excluir sugestão?'
        }
        description={
          deleting
            ? `Tem certeza que deseja excluir "${deleting.titulo}"? Essa ação será registrada nos logs de auditoria e não poderá ser desfeita.`
            : ''
        }
        confirmLabel="Sim, excluir"
        cancelLabel="Cancelar"
        tone="danger"
        loading={deleteLoading}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleteLoading) setDeleting(null);
        }}
      />
    </div>
  );
}
