import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ClipboardList,
  Clock,
  Coins,
  Eye,
  LayoutDashboard,
  LogOut,
  Plus,
  Presentation,
  RefreshCw,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import {
  AppStateSnapshot,
  AppUserProfile,
  Campanha,
  Carne,
  StatusCategoria,
} from './types/domain';
import {
  configuredSuperadminEmail,
  isSupabaseConfigured,
  supabase,
} from './services/supabaseClient';
import {
  createDemoSampleSnapshot,
  createInitialSnapshot,
  resetLocalSnapshot,
  saveLocalSnapshot,
} from './services/localStore';
import {
  CreateDespesaInput,
  CreateExtraInput,
  CreateLancamentoInput,
  ImportedExcelPayload,
  applyImportedExcel,
  createDespesa,
  createExtra,
  createLancamentos,
  deleteDespesa,
  deleteExtra,
  deleteLancamento,
  fetchAppState,
  fetchCurrentUserProfile,
  isEmailSuperadmin,
  toggleExtraConferido,
  toggleLancamentoConferido,
  updateCampanhaConfig,
  updateCarne,
} from './services/repository';
import { computeCarnes, computeResumoGeral } from './utils/calculations';
import { PainelResumo } from './components/PainelResumo';
import { ControleCarnesView } from './components/ControleCarnesView';
import { LancamentosView } from './components/LancamentosView';
import { ExtraCarneView } from './components/ExtraCarneView';
import { AdministracaoView } from './components/AdministracaoView';
import { LancamentoModal } from './components/LancamentoModal';
import { PublicoView } from './components/PublicoView';
import { AuthScreen } from './components/AuthScreen';
import { SuperadminView } from './components/SuperadminView';
import { AssembleiaView } from './components/AssembleiaView';

type TabId =
  | 'resumo'
  | 'assembleia'
  | 'carnes'
  | 'lancamentos'
  | 'extras'
  | 'admin'
  | 'superadmin';

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('resumo');
  const [carnesStatusFilter, setCarnesStatusFilter] = useState<
    StatusCategoria | 'todos'
  >('todos');
  const [publicMode, setPublicMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('publico') === '1';
  });

  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [sessionUserId, setSessionUserId] = useState<string>('');
  const [currentProfile, setCurrentProfile] = useState<AppUserProfile | null>(null);
  const [authError, setAuthError] = useState<string>('');
  const [authChecked, setAuthChecked] = useState<boolean>(!isSupabaseConfigured);

  const [snapshot, setSnapshot] = useState<AppStateSnapshot>(() =>
    createInitialSnapshot(),
  );
  const [publicData, setPublicData] = useState<{
    campanha: Campanha;
    resumo: ReturnType<typeof computeResumoGeral>;
  } | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string>('');

  // Modal de baixa
  const [baixaModalOpen, setBaixaModalOpen] = useState(false);
  const [baixaInitialCarneId, setBaixaInitialCarneId] = useState<string | undefined>();
  const [baixaInitialParcela, setBaixaInitialParcela] = useState<number | undefined>();

  const isSupabaseActive = Boolean(isSupabaseConfigured && supabase && sessionEmail);

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? '' : prev));
    }, 4500);
  }, []);

  const loadState = useCallback(async (useSupabase: boolean) => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await fetchAppState(useSupabase);
      setSnapshot(data);
      return data;
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Erro ao carregar dados do sistema.',
      );
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  // Carrega dados iniciais locais (mesmo antes do login no Modo Local, para pegar config da campanha)
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      void loadState(false);
      return;
    }

    let mounted = true;
    const syncSession = async (
      userId: string | undefined,
      email: string | undefined,
      meta: Record<string, unknown> | undefined,
      providerRaw: string | undefined,
    ) => {
      if (!email || !userId) {
        setSessionEmail(null);
        setSessionUserId('');
        setCurrentProfile(null);
        setLoading(false);
        return;
      }
      setAuthError('');
      setSessionEmail(email);
      setSessionUserId(userId);
      setLoading(true);
      const nomeMeta = String(meta?.full_name ?? meta?.name ?? '');
      const provider = providerRaw === 'google' ? 'google' : 'email';
      const prof = await fetchCurrentUserProfile(
        true,
        snapshot.campanha,
        userId,
        email,
        nomeMeta,
        provider,
      );
      if (!mounted) return;
      setCurrentProfile(prof);
      if (!prof.ativo) {
        setLoading(false);
        return;
      }
      await loadState(true);
    };

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const user = data.session?.user;
      setAuthChecked(true);
      void syncSession(
        user?.id,
        user?.email,
        user?.user_metadata as Record<string, unknown> | undefined,
        String(user?.app_metadata?.provider ?? 'email'),
      );
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      void syncSession(
        user?.id,
        user?.email,
        user?.user_metadata as Record<string, unknown> | undefined,
        String(user?.app_metadata?.provider ?? 'email'),
      );
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadState]);

  // Carrega resumo público agregado via RPC quando usuário anônimo abre ?publico=1 com Supabase ativo
  useEffect(() => {
    if (!publicMode || !isSupabaseConfigured || !supabase || sessionEmail) return;
    void supabase.rpc('get_resumo_publico', { p_slug: 'energia-solar-ar' }).then(({ data }) => {
      if (!data || !data.habilitado) return;
      const base = createInitialSnapshot();
      const rawParoquia = String(data.campanha.paroquia_nome ?? '').trim();
      const campanhaPub: Campanha = {
        ...base.campanha,
        nome: data.campanha.nome,
        paroquiaNome:
          !rawParoquia || rawParoquia === 'Paróquia Senhor do Bonfim'
            ? 'Santuário Senhor do Bonfim'
            : rawParoquia,
        subtituloLocal: data.campanha.subtitulo_local ?? 'Alto do Cruzeiro - Feira - BA',
        sloganCampanha:
          data.campanha.slogan_campanha ??
          'Sua fé move montanhas, sua partilha mantém de pé nossa igreja!',
        metaValor: Number(data.campanha.meta_valor),
        qtdCarnes: Number(data.campanha.qtd_carnes),
        totalParcelas: Number(data.campanha.total_parcelas),
        chavePixOficial: data.campanha.chave_pix_oficial ?? '',
      };
      const metaValor = campanhaPub.metaValor;
      const totalGeral = Number(data.totais.geral_total);
      const totalDespesas = Number(data.totais.despesas_total ?? 0);
      const parcelasRaw = Array.isArray(data.parcelas) ? data.parcelas : [];
      const canaisRaw = Array.isArray(data.canais_extra) ? data.canais_extra : [];

      setPublicData({
        campanha: campanhaPub,
        resumo: {
          metaValor,
          faltaParaMeta: Math.max(0, metaValor - totalGeral),
          percentualMeta: metaValor > 0 ? totalGeral / metaValor : 0,
          carnesPix: Number(data.totais.carnes_pix),
          carnesDinheiro: Number(data.totais.carnes_dinheiro),
          carnesTotal: Number(data.totais.carnes_total),
          extraPix: Number(data.totais.extra_pix),
          extraDinheiro: Number(data.totais.extra_dinheiro),
          extraTotal: Number(data.totais.extra_total),
          totalPixGeral: Number(data.totais.geral_pix),
          totalDinheiroGeral: Number(data.totais.geral_dinheiro),
          totalGeralArrecadado: totalGeral,
          totalDespesas,
          saldoLiquido: totalGeral - totalDespesas,
          dinheiroPendenteConferencia: 0,
          carnesEntregues: Number(data.totais.carnes_entregues),
          statusContagem: {
            quitado: Number(data.status?.quitado ?? 0),
            faltando_1: Number(data.status?.faltando_1 ?? 0),
            parcial: Number(data.status?.parcial ?? 0),
            sem_pagto: Number(data.status?.sem_pagto ?? 0),
            atrasado: Number(data.status?.atrasado ?? 0),
            devolvido: Number(data.status?.devolvido ?? 0),
            disponivel: Number(data.status?.disponivel ?? 0),
          },
          extraPorCanal: canaisRaw.map(
            (c: { canal: string; qtd: number; pix: number; dinheiro: number; total: number }) => ({
              canal: c.canal as AppStateSnapshot['extras'][number]['origemCanal'],
              qtd: Number(c.qtd),
              pix: Number(c.pix),
              dinheiro: Number(c.dinheiro),
              total: Number(c.total),
            }),
          ),
          distribuicaoFaixas: [],
          arrecadacaoPorParcela: parcelasRaw.map(
            (p: { parcela: number; qtd_pagas: number; total_valor: number }) => ({
              parcela: Number(p.parcela),
              label: `Parcela ${String(p.parcela).padStart(2, '0')}`,
              qtdPagas: Number(p.qtd_pagas),
              valorArrecadado: Number(p.total_valor),
            }),
          ),
        },
      });
    });
  }, [publicMode, sessionEmail]);

  const carnesComputados = useMemo(
    () =>
      computeCarnes(
        snapshot.carnes,
        snapshot.lancamentos,
        snapshot.campanha,
      ),
    [snapshot],
  );

  const resumo = useMemo(
    () =>
      computeResumoGeral(
        snapshot.campanha,
        carnesComputados,
        snapshot.lancamentos,
        snapshot.extras,
        snapshot.despesas,
      ),
    [snapshot, carnesComputados],
  );

  const isSuperadmin = useMemo(() => {
    if (!currentProfile) return false;
    if (currentProfile.id === 'local-quick-superadmin') return true;
    if (currentProfile.role === 'superadmin') return true;
    return isEmailSuperadmin(currentProfile.email, snapshot.campanha);
  }, [currentProfile, snapshot.campanha]);

  const isReadOnlyUser = currentProfile?.role === 'leitor' && !isSuperadmin;
  const actor = currentProfile?.email ?? sessionEmail ?? 'modo-local';

  useEffect(() => {
    if ((activeTab === 'superadmin' || activeTab === 'admin') && !isSuperadmin) {
      setActiveTab('resumo');
    }
  }, [activeTab, isSuperadmin]);

  const handleLocalLogin = (loginInfo: {
    email: string;
    nome: string;
    provider: 'google' | 'email';
  }) => {
    setAuthError('');
    const normalized = loginInfo.email.trim().toLowerCase();
    const isQuickSuper = normalized === 'superadmin@santuariobonfim.local';
    const existing = (snapshot.users ?? []).find(
      (u) => u.email.toLowerCase() === normalized,
    );
    const matchesConfiguredSuper = isEmailSuperadmin(normalized, snapshot.campanha);
    const shouldBeSuper = isQuickSuper || matchesConfiguredSuper || existing?.role === 'superadmin';

    const profile: AppUserProfile = existing
      ? {
          ...existing,
          role: shouldBeSuper ? 'superadmin' : existing.role,
          ativo: shouldBeSuper ? true : existing.ativo,
          provider: loginInfo.provider,
        }
      : {
          id: isQuickSuper ? 'local-quick-superadmin' : `local-${Date.now()}`,
          email: normalized,
          nome: loginInfo.nome,
          role: shouldBeSuper ? 'superadmin' : 'operador',
          // Novas contas Google locais que não são do Administrador aguardam aprovação explícita
          ativo: shouldBeSuper || loginInfo.provider !== 'google',
          provider: loginInfo.provider,
          createdAt: new Date().toISOString(),
        };

    // Garante que o usuário apareça na lista local para aprovação/gestão do Administrador
    if (!existing && !isQuickSuper) {
      const nextUsers = [...(snapshot.users ?? []), profile];
      const nextSnap = { ...snapshot, users: nextUsers };
      setSnapshot(nextSnap);
      saveLocalSnapshot(nextSnap);
    }

    setSessionEmail(profile.email);
    setSessionUserId(profile.id);
    setCurrentProfile(profile);
  };

  const handleRecheckApproval = async () => {
    if (!isSupabaseConfigured || !supabase || !sessionUserId || !sessionEmail) return;
    setLoading(true);
    const prof = await fetchCurrentUserProfile(
      true,
      snapshot.campanha,
      sessionUserId,
      sessionEmail,
      currentProfile?.nome,
      currentProfile?.provider,
    );
    setCurrentProfile(prof);
    if (prof.ativo) {
      await loadState(true);
    } else {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    setSessionEmail(null);
    setSessionUserId('');
    setCurrentProfile(null);
    setActiveTab('resumo');
  };

  const handleOpenBaixa = (carneId?: string, parcela?: number) => {
    if (isReadOnlyUser) {
      notify('Seu perfil atual é Leitor (somente visualização).');
      return;
    }
    setBaixaInitialCarneId(carneId);
    setBaixaInitialParcela(parcela);
    setBaixaModalOpen(true);
  };

  const handleUpdateConfig = async (patch: Partial<Campanha>) => {
    const next = await updateCampanhaConfig(isSupabaseActive, snapshot, patch, actor);
    setSnapshot(next);
  };

  const handleSaveCarne = async (carneId: string, patch: Partial<Carne>) => {
    if (isReadOnlyUser) return;
    const next = await updateCarne(isSupabaseActive, snapshot, carneId, patch, actor);
    setSnapshot(next);
  };

  const handleCreateLancamentos = async (input: CreateLancamentoInput) => {
    if (isReadOnlyUser) return;
    const next = await createLancamentos(isSupabaseActive, snapshot, input, actor);
    setSnapshot(next);
  };

  const handleToggleLancConferido = async (id: string, conferido: boolean) => {
    if (isReadOnlyUser) return;
    const next = await toggleLancamentoConferido(
      isSupabaseActive,
      snapshot,
      id,
      conferido,
    );
    setSnapshot(next);
  };

  const handleDeleteLancamento = async (id: string) => {
    if (isReadOnlyUser) return;
    const next = await deleteLancamento(isSupabaseActive, snapshot, id, actor);
    setSnapshot(next);
  };

  const handleCreateExtra = async (input: CreateExtraInput) => {
    if (isReadOnlyUser) return;
    const next = await createExtra(isSupabaseActive, snapshot, input, actor);
    setSnapshot(next);
  };

  const handleToggleExtraConferido = async (id: string, conferido: boolean) => {
    if (isReadOnlyUser) return;
    const next = await toggleExtraConferido(
      isSupabaseActive,
      snapshot,
      id,
      conferido,
    );
    setSnapshot(next);
  };

  const handleDeleteExtra = async (id: string) => {
    if (isReadOnlyUser) return;
    const next = await deleteExtra(isSupabaseActive, snapshot, id, actor);
    setSnapshot(next);
  };

  const handleCreateDespesa = async (input: CreateDespesaInput) => {
    if (isReadOnlyUser) return;
    const next = await createDespesa(isSupabaseActive, snapshot, input, actor);
    setSnapshot(next);
  };

  const handleDeleteDespesa = async (id: string) => {
    if (isReadOnlyUser) return;
    const next = await deleteDespesa(isSupabaseActive, snapshot, id, actor);
    setSnapshot(next);
  };

  const handleImportExcel = async (
    payload: ImportedExcelPayload,
    mode: 'merge' | 'replace',
  ) => {
    if (isReadOnlyUser) return;
    const next = await applyImportedExcel(
      isSupabaseActive,
      snapshot,
      payload,
      mode,
      actor,
    );
    setSnapshot(next);
  };

  if (publicMode) {
    const pubCampanha = !sessionEmail && publicData ? publicData.campanha : snapshot.campanha;
    const pubResumo = !sessionEmail && publicData ? publicData.resumo : resumo;
    return (
      <PublicoView
        campanha={pubCampanha}
        resumo={pubResumo}
        isAuthenticated={Boolean(sessionEmail)}
        onBackToTreasury={() => setPublicMode(false)}
      />
    );
  }

  if (isSupabaseConfigured && !authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf6f0] text-sm text-[#6b4c43]">
        Verificando sessão no Supabase...
      </div>
    );
  }

  if (!sessionEmail) {
    return (
      <AuthScreen
        paroquiaNome={snapshot.campanha.paroquiaNome}
        subtituloLocal={snapshot.campanha.subtituloLocal ?? 'Alto do Cruzeiro - Feira - BA'}
        sloganCampanha={
          snapshot.campanha.sloganCampanha ??
          'Sua fé move montanhas, sua partilha mantém de pé nossa igreja!'
        }
        campanhaNome={snapshot.campanha.nome}
        superadminEmail={snapshot.campanha.superadminEmail || configuredSuperadminEmail}
        permitirLoginGoogle={snapshot.campanha.permitirLoginGoogle !== false}
        localUsers={snapshot.users ?? []}
        externalError={authError}
        onSuccess={() => void loadState(true)}
        onLocalLogin={handleLocalLogin}
        onOpenPublicView={() => setPublicMode(true)}
      />
    );
  }

  if (currentProfile && !currentProfile.ativo && !isSuperadmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf6f0] p-4">
        <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#eadfd3] bg-white shadow-sm">
          <div className="h-2 w-full bg-[#f2cb16]" />
          <div className="bg-[#9e321c] px-6 py-6 text-white">
            <div className="flex items-center gap-3.5">
              <img
                src="/logo-santuario.png"
                alt="Brasão Santuário Senhor do Bonfim"
                className="h-16 w-14 shrink-0 rounded-xl bg-white p-1 object-contain ring-2 ring-[#f2cb16]"
              />
              <div>
                <div className="text-xs font-bold tracking-wide text-[#f2cb16] uppercase">
                  {snapshot.campanha.paroquiaNome}
                </div>
                <h1 className="font-display mt-1 text-xl font-bold text-white">
                  Acesso Aguardando Autorização
                </h1>
              </div>
            </div>
          </div>

          <div className="space-y-4 p-6 text-sm text-[#2b1410]">
            <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-[#fdf6dc] p-3.5 text-xs text-[#742010]">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#9e321c]" />
              <div>
                <p className="font-semibold">
                  Sua conta ({currentProfile.email}) foi registrada com sucesso!
                </p>
                <p className="mt-1">
                  Por segurança da tesouraria do Santuário, o acesso completo só é liberado após a{' '}
                  <strong>autorização do Administrador</strong> no Painel de Controle.
                </p>
              </div>
            </div>

            {!isSupabaseConfigured && (
              <p className="text-xs text-[#6b4c43]">
                Modo Local: saia e entre com o e-mail de Administrador para autorizar este usuário
                na aba <strong>Administrador</strong>.
              </p>
            )}

            <div className="flex flex-col gap-2">
              {isSupabaseConfigured && (
                <button
                  type="button"
                  onClick={() => void handleRecheckApproval()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#9e321c] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#742010]"
                >
                  <RefreshCw className="h-4 w-4" />
                  Verificar se já fui autorizado
                </button>
              )}

              <button
                type="button"
                onClick={() => setPublicMode(true)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#d6c5b3] bg-white px-4 py-2 text-xs font-semibold text-[#742010] hover:bg-[#faf6f0]"
              >
                <Eye className="h-4 w-4" />
                Acessar painel público de transparência
              </button>

              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
              >
                <LogOut className="h-4 w-4" />
                Sair / Trocar conta
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{
    id: TabId;
    label: string;
    icon: typeof LayoutDashboard;
  }> = [
    { id: 'resumo', label: 'Resumo Geral', icon: LayoutDashboard },
    { id: 'assembleia', label: 'Assembleia', icon: Presentation },
    { id: 'carnes', label: `Controle dos ${snapshot.carnes.length} Carnês`, icon: BookOpen },
    { id: 'lancamentos', label: 'Lançamentos (Carnês)', icon: ClipboardList },
    { id: 'extras', label: 'Extra-Carnê', icon: Coins },
    ...(isSuperadmin
      ? [
          { id: 'superadmin' as const, label: 'Administrador', icon: ShieldCheck },
          { id: 'admin' as const, label: 'Planilha & Supabase', icon: Settings },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen bg-[#faf6f0] lg:flex">
      {/* Sidebar Desktop */}
      <aside className="no-print hidden w-64 shrink-0 flex-col justify-between border-r border-[#742010] bg-[#9e321c] text-white lg:flex">
        <div>
          <div className="h-1.5 w-full bg-[#f2cb16]" />
          <div className="border-b border-white/15 px-5 py-5">
            <div className="flex items-center gap-3">
              <img
                src="/logo-santuario.png"
                alt="Brasão Santuário Senhor do Bonfim"
                className="h-14 w-12 shrink-0 rounded-xl bg-white p-1 object-contain ring-2 ring-[#f2cb16] shadow-sm"
              />
              <div className="min-w-0">
                <span className="block text-xs font-bold tracking-wide text-[#f2cb16] uppercase">
                  {snapshot.campanha.paroquiaNome}
                </span>
                {snapshot.campanha.subtituloLocal && (
                  <div className="mt-0.5 text-[10px] tracking-wider text-amber-100/90 uppercase">
                    {snapshot.campanha.subtituloLocal}
                  </div>
                )}
              </div>
            </div>
            <div className="font-display mt-3 text-lg font-bold leading-snug">
              Gestão de Carnês
            </div>
            <div className="mt-0.5 text-xs text-amber-100/90">
              {snapshot.campanha.nome}
            </div>
          </div>

          <nav className="space-y-1 p-3">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition ${
                    active
                      ? 'bg-[#faf6f0] font-semibold text-[#742010]'
                      : 'text-amber-50 hover:bg-white/10'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-[#9e321c]' : 'text-[#f2cb16]'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {!isReadOnlyUser && (
            <div className="px-3 pt-2">
              <button
                type="button"
                onClick={() => handleOpenBaixa()}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#f2cb16] px-3 py-2.5 text-sm font-bold text-[#2b1410] hover:bg-[#e5be10]"
              >
                <Plus className="h-4 w-4" />
                Dar baixa em parcela
              </button>
            </div>
          )}
        </div>

        <div className="border-t border-white/15 bg-[#742010] p-4 text-xs text-amber-100">
          <div className="flex items-center justify-between">
            <span>{isSupabaseActive ? 'Supabase conectado' : 'Modo local'}</span>
            <span
              className={`h-2 w-2 rounded-full ${
                isSupabaseActive ? 'bg-emerald-400' : 'bg-[#f2cb16]'
              }`}
            />
          </div>
          {currentProfile && (
            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-semibold text-white">{currentProfile.email}</div>
                <div className="text-[10px] font-semibold tracking-wide text-[#f2cb16] uppercase">
                  {isSuperadmin
                    ? 'Superadmin'
                    : currentProfile.role === 'leitor'
                      ? 'Leitor'
                      : 'Operador'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="rounded p-1.5 text-amber-100 hover:bg-white/10"
                title="Sair / Trocar conta"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Topbar Mobile */}
      <header className="no-print border-b border-[#742010] bg-[#9e321c] px-4 py-3 text-white lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo-santuario.png"
              alt="Brasão Santuário Senhor do Bonfim"
              className="h-10 w-9 shrink-0 rounded-lg bg-white p-0.5 object-contain ring-1 ring-[#f2cb16]"
            />
            <div className="min-w-0">
              <div className="truncate text-[11px] font-bold tracking-wide text-[#f2cb16] uppercase">
                {snapshot.campanha.paroquiaNome}
              </div>
              <div className="font-display truncate text-sm font-bold">
                {snapshot.campanha.nome}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!isReadOnlyUser && (
              <button
                type="button"
                onClick={() => handleOpenBaixa()}
                className="inline-flex items-center gap-1 rounded-lg bg-[#f2cb16] px-3 py-1.5 text-xs font-bold text-[#2b1410]"
              >
                <Plus className="h-3.5 w-3.5" />
                Baixa
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="rounded-lg bg-[#742010] p-1.5 text-amber-100"
              title="Sair / Trocar conta"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        <nav className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium ${
                activeTab === item.id
                  ? 'bg-[#faf6f0] font-semibold text-[#742010]'
                  : 'bg-[#742010] text-amber-50'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Área principal */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8">
        <div className="mx-auto max-w-7xl space-y-4">
          {toastMsg && (
            <div className="no-print rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
              {toastMsg}
            </div>
          )}

          {!isSupabaseActive && (
            <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-[#fdf6dc] px-4 py-2 text-xs text-[#742010]">
              <span>
                <strong>Modo Local ativo:</strong> dados salvos neste navegador. Preencha o{' '}
                <code>.env.local</code> e execute os scripts SQL para conectar ao Supabase.
              </span>
              {isSuperadmin && (
                <button
                  type="button"
                  onClick={() => setActiveTab('admin')}
                  className="font-semibold underline"
                >
                  Ver instruções
                </button>
              )}
            </div>
          )}

          {isReadOnlyUser && (
            <div className="no-print rounded-lg border border-amber-300 bg-[#fdf6dc] px-4 py-2 text-xs text-[#742010]">
              Você está conectado como <strong>Leitor</strong>. Para editar carnês ou dar baixa,
              solicite perfil de Operador ao Superadministrador.
            </div>
          )}

          {loadError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {loadError}
            </div>
          )}

          {loading ? (
            <div className="rounded-xl border border-[#eadfd3] bg-white p-8 text-center text-sm text-[#6b4c43]">
              Carregando dados da tesouraria...
            </div>
          ) : (
            <>
              {activeTab === 'resumo' && (
                <PainelResumo
                  campanha={snapshot.campanha}
                  resumo={resumo}
                  onUpdateMeta={(novaMeta) => handleUpdateConfig({ metaValor: novaMeta })}
                  onNavigateCarnesWithFilter={(cat) => {
                    setCarnesStatusFilter(cat);
                    setActiveTab('carnes');
                  }}
                  onOpenPublicView={() => setPublicMode(true)}
                />
              )}

              {activeTab === 'assembleia' && (
                <AssembleiaView
                  campanha={snapshot.campanha}
                  carnes={carnesComputados}
                  lancamentos={snapshot.lancamentos}
                  extras={snapshot.extras}
                  despesas={snapshot.despesas}
                  resumo={resumo}
                />
              )}

              {activeTab === 'carnes' && (
                <ControleCarnesView
                  campanha={snapshot.campanha}
                  carnes={carnesComputados}
                  lancamentos={snapshot.lancamentos}
                  statusFilter={carnesStatusFilter}
                  onStatusFilterChange={setCarnesStatusFilter}
                  onSaveCarne={handleSaveCarne}
                  onOpenBaixa={handleOpenBaixa}
                />
              )}

              {activeTab === 'lancamentos' && (
                <LancamentosView
                  lancamentos={snapshot.lancamentos}
                  carnes={carnesComputados}
                  onOpenBaixa={() => handleOpenBaixa()}
                  onToggleConferido={handleToggleLancConferido}
                  onDelete={handleDeleteLancamento}
                />
              )}

              {activeTab === 'extras' && (
                <ExtraCarneView
                  extras={snapshot.extras}
                  isSupabaseMode={isSupabaseActive}
                  onCreateExtra={handleCreateExtra}
                  onToggleConferido={handleToggleExtraConferido}
                  onDeleteExtra={handleDeleteExtra}
                />
              )}

              {activeTab === 'admin' && isSuperadmin && (
                <AdministracaoView
                  snapshot={snapshot}
                  carnesComputados={carnesComputados}
                  resumo={resumo}
                  isSupabaseMode={isSupabaseActive}
                  onUpdateConfig={handleUpdateConfig}
                  onCreateDespesa={handleCreateDespesa}
                  onDeleteDespesa={handleDeleteDespesa}
                  onImportExcel={handleImportExcel}
                  onLoadDemo={() => setSnapshot(createDemoSampleSnapshot())}
                  onResetLocal={() => setSnapshot(resetLocalSnapshot())}
                />
              )}

              {activeTab === 'superadmin' && isSuperadmin && (
                <SuperadminView
                  snapshot={snapshot}
                  useSupabase={isSupabaseActive}
                  actorEmail={actor}
                  currentUserId={sessionUserId}
                  onSnapshotChange={setSnapshot}
                  onNotify={notify}
                />
              )}
            </>
          )}
        </div>
      </main>

      <LancamentoModal
        open={baixaModalOpen}
        carnes={carnesComputados}
        existingLancamentos={snapshot.lancamentos}
        initialCarneId={baixaInitialCarneId}
        initialParcela={baixaInitialParcela}
        isSupabaseMode={isSupabaseActive}
        onClose={() => setBaixaModalOpen(false)}
        onSubmit={handleCreateLancamentos}
      />
    </div>
  );
}

export default App;
