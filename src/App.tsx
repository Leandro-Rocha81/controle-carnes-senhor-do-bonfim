import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  Coins,
  Download,
  Eye,
  History,
  KeyRound,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Presentation,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { SITE_IN_MAINTENANCE } from './config/maintenance';
import {
  AppStateSnapshot,
  AppUserProfile,
  Campanha,
  Carne,
  OnlinePresenceUser,
  PublicoResumoSeguro,
  StatusCategoria,
  UserRole,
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
  AvaliarSugestaoInput,
  CreateDespesaInput,
  CreateExcedenteInput,
  CreateExtraInput,
  CreateLancamentoInput,
  CreateSugestaoInput,
  ImportedExcelPayload,
  ReconcilePixInput,
  UpdateExcedenteInput,
  UpdateExtraInput,
  UpdateLancamentoInput,
  UpdateSugestaoInput,
  addExtraCarnesBatch,
  appendAudit,
  applyImportedExcel,
  avaliarSugestaoAdmin,
  createDespesa,
  createExtra,
  createLancamentos,
  createManualExcedente,
  createSugestao,
  deleteDespesa,
  deleteExcedente,
  deleteExtra,
  deleteLancamento,
  deleteSugestao,
  fetchAppState,
  fetchCurrentUserProfile,
  isEmailSuperadmin,
  reconcilePixWithPdf,
  removeContribuinteFromCarne,
  restoreFullSystemBackup,
  toggleExtraConferido,
  toggleLancamentoConferido,
  updateExcedente,
  updateExtra,
  updateLancamento,
  updateCampanhaConfig,
  updateCarne,
  updateSugestaoConteudo,
} from './services/repository';
import { computeCarnes, computeResumoGeral } from './utils/calculations';
import {
  buildFullSystemBackupEnvelope,
  isSupabasePausedOrUnreachableError,
  loadCloudEmergencyMirror,
  saveCloudEmergencyMirror,
  triggerDownloadJsonFile,
} from './utils/fullBackupIO';
import { PainelResumo } from './components/PainelResumo';
import { ControleCarnesView } from './components/ControleCarnesView';
import { LancamentoModal } from './components/LancamentoModal';
import { AuthScreen } from './components/AuthScreen';
import { MaintenancePage } from './components/MaintenancePage';
import { ExtratoPdfModal } from './components/ExtratoPdfModal';
import { OnlinePresenceWidget } from './components/OnlinePresenceWidget';

const ContribuintesView = lazy(() =>
  import('./components/ContribuintesView').then((m) => ({ default: m.ContribuintesView })),
);
const ExtraCarneView = lazy(() =>
  import('./components/ExtraCarneView').then((m) => ({ default: m.ExtraCarneView })),
);
const AssembleiaView = lazy(() =>
  import('./components/AssembleiaView').then((m) => ({ default: m.AssembleiaView })),
);
const AdministracaoView = lazy(() =>
  import('./components/AdministracaoView').then((m) => ({ default: m.AdministracaoView })),
);
const SuperadminView = lazy(() =>
  import('./components/SuperadminView').then((m) => ({ default: m.SuperadminView })),
);
const LogsView = lazy(() =>
  import('./components/LogsView').then((m) => ({ default: m.LogsView })),
);
const PublicoView = lazy(() =>
  import('./components/PublicoView').then((m) => ({ default: m.PublicoView })),
);
const SugestoesView = lazy(() =>
  import('./components/SugestoesView').then((m) => ({ default: m.SugestoesView })),
);

function TabFallback() {
  return (
    <div className="rounded-2xl border border-[#eadfd3] bg-white p-8 text-center text-sm text-[#6b4c43]">
      Carregando módulo…
    </div>
  );
}

type TabId =
  | 'resumo'
  | 'contribuintes'
  | 'carnes'
  | 'extras'
  | 'assembleia'
  | 'sugestoes'
  | 'superadmin'
  | 'logs'
  | 'admin';

const TAB_LABELS: Record<TabId, string> = {
  resumo: 'Resumo Geral',
  contribuintes: 'Contribuintes',
  carnes: 'Controle dos Carnês',
  extras: 'Extra-Carnê',
  assembleia: 'Assembleia',
  sugestoes: 'Sugestões',
  superadmin: 'Administrador',
  logs: 'Logs',
  admin: 'Planilha & Supabase',
};

interface RawPresencePayload {
  user_id?: string;
  email?: string;
  nome?: string;
  role?: UserRole;
  aba_label?: string;
  online_at?: string;
  updated_at?: string;
}

function formatReadableNameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? email;
  const cleaned = local
    .replace(/[._-]+/g, ' ')
    .replace(/\d+$/g, '')
    .trim();
  const base = cleaned || local;
  return base
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

type ToastTone = 'success' | 'warning' | 'error';

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('resumo');
  const [carnesSubTab, setCarnesSubTab] = useState<'carnes' | 'lancamentos' | 'excedente'>('carnes');
  const [extratoPdfOpen, setExtratoPdfOpen] = useState<boolean>(false);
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
  const [publicData, setPublicData] = useState<PublicoResumoSeguro | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>('');
  const [toast, setToast] = useState<{ msg: string; tone: ToastTone } | null>(null);

  // Menu lateral recolhido/estendido + Tempo Real
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('santuario_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [rawPresenceEntries, setRawPresenceEntries] = useState<RawPresencePayload[]>([]);
  const [realtimeLive, setRealtimeLive] = useState<boolean>(false);
  const [realtimeVersion, setRealtimeVersion] = useState<number>(0);
  const presenceChannelRef = useRef<{
    track: (payload: RawPresencePayload) => Promise<unknown>;
  } | null>(null);
  const connectedAtRef = useRef<string>(new Date().toISOString());
  const lastTrackedSigRef = useRef<string>('');
  const latestPresenceMetaRef = useRef<{
    nome: string;
    role: UserRole;
    abaLabel: string;
  }>({
    nome: '',
    role: 'operador',
    abaLabel: TAB_LABELS.resumo,
  });
  const [assembleiaPresentation, setAssembleiaPresentation] = useState<boolean>(false);
  const [maintenanceLoginOpen, setMaintenanceLoginOpen] = useState<boolean>(false);
  const [previewMaintenance, setPreviewMaintenance] = useState<boolean>(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState<boolean>(false);

  // Modal de redefinição de senha via link PASSWORD_RECOVERY
  const [recoveryModalOpen, setRecoveryModalOpen] = useState(false);
  const [recoveryPass, setRecoveryPass] = useState('');
  const [recoveryConfirm, setRecoveryConfirm] = useState('');
  const [recoverySaving, setRecoverySaving] = useState(false);
  const [recoveryError, setRecoveryError] = useState('');

  // Modal de baixa
  const [baixaModalOpen, setBaixaModalOpen] = useState(false);
  const [baixaInitialCarneId, setBaixaInitialCarneId] = useState<string | undefined>();
  const [baixaInitialParcela, setBaixaInitialParcela] = useState<number | undefined>();
  const [baixaInitialEditId, setBaixaInitialEditId] = useState<string | undefined>();

  const isSupabaseActive = Boolean(isSupabaseConfigured && supabase && sessionEmail);

  const notify = useCallback((msg: string, tone: ToastTone = 'success') => {
    setToast({ msg, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 5500);
  }, []);

  const loadState = useCallback(async (useSupabase: boolean) => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await fetchAppState(useSupabase);
      setSnapshot(data);
      if (useSupabase) {
        saveCloudEmergencyMirror(data);
      }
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

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryModalOpen(true);
      }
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

  // Carrega resumo público PERCENTUAL via RPC (sem nenhum valor monetário em R$)
  useEffect(() => {
    if (SITE_IN_MAINTENANCE || !publicMode || !isSupabaseConfigured || !supabase || sessionEmail) return;
    void supabase.rpc('get_resumo_publico', { p_slug: 'energia-solar-ar' }).then(({ data }) => {
      if (!data || !data.habilitado) return;
      const rawParoquia = String(data.campanha?.paroquia_nome ?? '').trim();
      setPublicData({
        habilitado: true,
        campanha: {
          nome: String(data.campanha?.nome ?? 'Campanha'),
          paroquiaNome:
            !rawParoquia || rawParoquia === 'Paróquia Senhor do Bonfim'
              ? 'Santuário Senhor do Bonfim'
              : rawParoquia,
          subtituloLocal: String(data.campanha?.subtitulo_local ?? 'Alto do Cruzeiro - Feira - BA'),
          sloganCampanha: String(data.campanha?.slogan_campanha ?? ''),
        },
        percentualMeta: Number(data.percentual_meta ?? 0),
        metaAtingida: Boolean(data.meta_atingida),
        atualizadoEm: String(data.atualizado_em ?? new Date().toISOString()),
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
        snapshot.excedentes ?? [],
      ),
    [snapshot, carnesComputados],
  );

  const isSuperadmin = useMemo(() => {
    if (!currentProfile) return false;
    if (currentProfile.id === 'local-quick-superadmin') return true;
    if (currentProfile.role === 'superadmin') return true;
    return isEmailSuperadmin(currentProfile.email, snapshot.campanha);
  }, [currentProfile, snapshot.campanha]);

  useEffect(() => {
    latestPresenceMetaRef.current = {
      nome: currentProfile?.nome ?? '',
      role: isSuperadmin ? 'superadmin' : currentProfile?.role ?? 'operador',
      abaLabel: TAB_LABELS[activeTab],
    };
  }, [currentProfile?.nome, currentProfile?.role, isSuperadmin, activeTab]);

  const isReadOnlyUser = currentProfile?.role === 'leitor' && !isSuperadmin;
  const actor = currentProfile?.email ?? sessionEmail ?? 'modo-local';

  // Persistência do estado recolhido/estendido do menu lateral
  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('santuario_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // Ignora indisponibilidade de localStorage
      }
      return next;
    });
  };

  // Sincronização em tempo real multiusuário (Supabase Realtime + Presence) e abas locais
  useEffect(() => {
    if (!isSupabaseActive || !supabase || !sessionUserId || !sessionEmail) {
      presenceChannelRef.current = null;
      setRawPresenceEntries([]);
      setRealtimeLive(false);
      const onStorage = () => {
        void fetchAppState(false).then(setSnapshot);
      };
      window.addEventListener('storage', onStorage);
      return () => window.removeEventListener('storage', onStorage);
    }

    const client = supabase;
    connectedAtRef.current = new Date().toISOString();
    let debounceTimer: number | null = null;
    let channelCancelled = false;

    const refreshAllSilent = () => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(async () => {
        try {
          const prof = await fetchCurrentUserProfile(
            true,
            snapshot.campanha,
            sessionUserId,
            sessionEmail,
            currentProfile?.nome,
            currentProfile?.provider,
          );
          setCurrentProfile(prof);
          setRealtimeVersion((v) => v + 1);
          if (prof.ativo) {
            const nextSnap = await fetchAppState(true);
            setSnapshot(nextSnap);
          }
        } catch {
          // Evita quebrar interface por falha transitória de rede em background
        }
      }, 300);
    };

    const channel = client
      .channel('santuario-tesouraria-sync', {
        config: { presence: { key: sessionUserId } },
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'campanhas' },
        refreshAllSilent,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'carnes' },
        refreshAllSilent,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'lancamentos_carnes' },
        refreshAllSilent,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'ingressos_extra' },
        refreshAllSilent,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'despesas_obra' },
        refreshAllSilent,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'excedentes_pix' },
        refreshAllSilent,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'conciliacoes_pix' },
        refreshAllSilent,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'carne_telefones' },
        refreshAllSilent,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sugestoes_melhorias' },
        refreshAllSilent,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_profiles' },
        refreshAllSilent,
      )
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<RawPresencePayload>();
        const flat: RawPresencePayload[] = [];
        for (const [key, metas] of Object.entries(state)) {
          if (!Array.isArray(metas)) continue;
          for (const meta of metas) {
            flat.push({
              ...meta,
              user_id: meta.user_id || key,
            });
          }
        }
        setRawPresenceEntries(flat);
      })
      .subscribe((status) => {
        if (channelCancelled) return;
        if (status === 'SUBSCRIBED') {
          presenceChannelRef.current = channel;
          const meta = latestPresenceMetaRef.current;
          lastTrackedSigRef.current = `${sessionUserId}|${meta.nome}|${meta.role}|${meta.abaLabel}`;
          setRealtimeLive(true);
          void channel.track({
            user_id: sessionUserId,
            email: sessionEmail,
            nome: meta.nome,
            role: meta.role,
            aba_label: meta.abaLabel,
            online_at: connectedAtRef.current,
            updated_at: new Date().toISOString(),
          });
        } else if (status === 'CHANNEL_ERROR' || status === 'CLOSED') {
          presenceChannelRef.current = null;
          lastTrackedSigRef.current = '';
          setRealtimeLive(false);
        }
      });

    return () => {
      channelCancelled = true;
      if (debounceTimer) window.clearTimeout(debounceTimer);
      presenceChannelRef.current = null;
      lastTrackedSigRef.current = '';
      setRealtimeLive(false);
      void channel.untrack();
      void client.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSupabaseActive, sessionUserId, sessionEmail]);

  // Re-track reativo com debounce (evita estourar limite de 5 tracks / 30s do Supabase Presence)
  useEffect(() => {
    if (!realtimeLive || !presenceChannelRef.current || !sessionUserId || !sessionEmail) {
      return;
    }
    const nextRole: UserRole = isSuperadmin
      ? 'superadmin'
      : currentProfile?.role ?? 'operador';
    const nextNome = currentProfile?.nome ?? '';
    const nextAba = TAB_LABELS[activeTab];
    const sig = `${sessionUserId}|${nextNome}|${nextRole}|${nextAba}`;
    if (sig === lastTrackedSigRef.current) return;

    const timer = window.setTimeout(() => {
      if (!presenceChannelRef.current) return;
      lastTrackedSigRef.current = sig;
      void presenceChannelRef.current.track({
        user_id: sessionUserId,
        email: sessionEmail,
        nome: nextNome,
        role: nextRole,
        aba_label: nextAba,
        online_at: connectedAtRef.current,
        updated_at: new Date().toISOString(),
      });
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [
    realtimeLive,
    sessionUserId,
    sessionEmail,
    currentProfile?.nome,
    currentProfile?.role,
    isSuperadmin,
    activeTab,
  ]);

  // Lista deduplicada e legível das pessoas online agora
  const onlineUsers = useMemo<OnlinePresenceUser[]>(() => {
    const myEmail = (currentProfile?.email ?? sessionEmail ?? '').trim().toLowerCase();
    const myRole: UserRole = isSuperadmin
      ? 'superadmin'
      : currentProfile?.role ?? 'operador';
    const myNameRaw = (currentProfile?.nome ?? '').trim();
    const myDisplayName =
      myNameRaw && !myNameRaw.includes('@')
        ? myNameRaw
        : myEmail
          ? formatReadableNameFromEmail(myEmail)
          : 'Usuário Local';

    const byKey = new Map<string, OnlinePresenceUser & { latestUpdatedAt: string }>();
    const usersCatalog = snapshot.users ?? [];

    const resolveName = (rawName: string, email: string, isMe: boolean): string => {
      const trimmed = rawName.trim();
      if (trimmed && !trimmed.includes('@')) return trimmed;
      const fromCatalog = usersCatalog.find(
        (u) => u.email.toLowerCase() === email.toLowerCase(),
      );
      if (fromCatalog?.nome && !fromCatalog.nome.includes('@')) {
        return fromCatalog.nome.trim();
      }
      if (isMe && myDisplayName) return myDisplayName;
      if (email) return formatReadableNameFromEmail(email);
      return 'Membro da Equipe';
    };

    for (const entry of rawPresenceEntries) {
      const email = String(entry.email ?? '').trim().toLowerCase();
      const userId = String(entry.user_id ?? email).trim();
      const dedupeKey = userId || email;
      if (!dedupeKey) continue;

      const isMe =
        (Boolean(sessionUserId) && userId === sessionUserId) ||
        (Boolean(myEmail) && email === myEmail);
      const role: UserRole =
        entry.role === 'superadmin' || entry.role === 'operador' || entry.role === 'leitor'
          ? entry.role
          : isMe
            ? myRole
            : 'operador';
      const nome = resolveName(String(entry.nome ?? ''), email, isMe);
      const abaLabel =
        typeof entry.aba_label === 'string' && entry.aba_label.trim()
          ? entry.aba_label.trim()
          : isMe
            ? TAB_LABELS[activeTab]
            : 'Navegando';
      const onlineAt = entry.online_at || connectedAtRef.current;

      const entryUpdated = entry.updated_at || onlineAt;
      const existing = byKey.get(dedupeKey);
      if (existing) {
        const pickNewer = entryUpdated >= existing.latestUpdatedAt;
        byKey.set(dedupeKey, {
          ...existing,
          tabsCount: existing.tabsCount + 1,
          nome: nome !== 'Membro da Equipe' ? nome : existing.nome,
          role: pickNewer ? role : existing.role,
          abaLabel: pickNewer ? abaLabel : existing.abaLabel,
          latestUpdatedAt: pickNewer ? entryUpdated : existing.latestUpdatedAt,
          onlineAt:
            onlineAt && existing.onlineAt && onlineAt < existing.onlineAt
              ? onlineAt
              : existing.onlineAt,
        });
      } else {
        byKey.set(dedupeKey, {
          userId,
          nome,
          email,
          role,
          abaLabel,
          onlineAt,
          latestUpdatedAt: entryUpdated,
          tabsCount: 1,
          isCurrentUser: isMe,
        });
      }
    }

    const myKey = sessionUserId || myEmail || 'local-user';
    if (!Array.from(byKey.values()).some((u) => u.isCurrentUser)) {
      byKey.set(myKey, {
        userId: myKey,
        nome: myDisplayName,
        email: myEmail,
        role: myRole,
        abaLabel: TAB_LABELS[activeTab],
        onlineAt: connectedAtRef.current,
        latestUpdatedAt: connectedAtRef.current,
        tabsCount: 1,
        isCurrentUser: true,
      });
    }

    return Array.from(byKey.values())
      .map(({ latestUpdatedAt: _omit, ...user }) => user)
      .sort((a, b) => {
        if (a.isCurrentUser !== b.isCurrentUser) return a.isCurrentUser ? -1 : 1;
        return a.nome.localeCompare(b.nome, 'pt-BR');
      });
  }, [
    rawPresenceEntries,
    snapshot.users,
    currentProfile?.email,
    currentProfile?.nome,
    currentProfile?.role,
    sessionEmail,
    sessionUserId,
    isSuperadmin,
    activeTab,
  ]);

  useEffect(() => {
    if ((activeTab === 'superadmin' || activeTab === 'admin') && !isSuperadmin) {
      setActiveTab('resumo');
    }
  }, [activeTab, isSuperadmin]);

  const handleLocalLogin = (loginInfo: {
    email: string;
    nome: string;
    provider: 'google' | 'email';
    password?: string;
    isNewSignup?: boolean;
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
          // Novas contas (Google ou cadastro por e-mail sem Google) aguardam aprovação do Superadmin
          ativo:
            shouldBeSuper ||
            (!loginInfo.isNewSignup && loginInfo.provider !== 'google'),
          provider: loginInfo.provider,
          ...(loginInfo.password ? { localPassword: loginInfo.password } : {}),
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

  const handleLocalResetPassword = (targetEmail: string, newPassword: string) => {
    const normalized = targetEmail.trim().toLowerCase();
    const nextSnap: AppStateSnapshot = {
      ...snapshot,
      users: (snapshot.users ?? []).map((u) =>
        u.email.toLowerCase() === normalized
          ? { ...u, localPassword: newPassword }
          : u,
      ),
    };
    setSnapshot(nextSnap);
    saveLocalSnapshot(nextSnap);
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
    setPreviewMaintenance(false);
    setMaintenanceLoginOpen(false);
    setActiveTab('resumo');
  };

  const handleOpenBaixa = (carneId?: string, parcela?: number) => {
    if (isReadOnlyUser) {
      notify('Seu perfil atual é Leitor (somente visualização).', 'warning');
      return;
    }
    setBaixaInitialEditId(undefined);
    setBaixaInitialCarneId(carneId);
    setBaixaInitialParcela(parcela);
    setBaixaModalOpen(true);
  };

  const handleOpenEditLancamento = (lancamentoId: string) => {
    if (isReadOnlyUser) {
      notify('Seu perfil atual é Leitor (somente visualização).', 'warning');
      return;
    }
    setBaixaInitialCarneId(undefined);
    setBaixaInitialParcela(undefined);
    setBaixaInitialEditId(lancamentoId);
    setBaixaModalOpen(true);
  };

  const handleUpdateConfig = async (patch: Partial<Campanha>) => {
    const next = await updateCampanhaConfig(isSupabaseActive, snapshot, patch, actor);
    setSnapshot(next);
    notify('Configurações atualizadas com sucesso.');
  };

  const handleSaveCarne = async (carneId: string, patch: Partial<Carne>) => {
    if (isReadOnlyUser) return;
    const next = await updateCarne(isSupabaseActive, snapshot, carneId, patch, actor);
    setSnapshot(next);
    notify('Cadastro do contribuinte salvo com sucesso.');
  };

  const handleRemoveContribuinte = async (
    carneId: string,
    removeLancamentos: boolean,
  ) => {
    if (isReadOnlyUser) return;
    const next = await removeContribuinteFromCarne(
      isSupabaseActive,
      snapshot,
      carneId,
      removeLancamentos,
      actor,
    );
    setSnapshot(next);
    notify('Contribuinte excluído e carnê liberado com sucesso.');
  };

  const handleAddCarnes = async (quantidade: number) => {
    if (isReadOnlyUser) return;
    const next = await addExtraCarnesBatch(isSupabaseActive, snapshot, quantidade, actor);
    setSnapshot(next);
    notify(`+${quantidade} novos carnês adicionados ao controle!`);
  };

  const handleCreateLancamentos = async (input: CreateLancamentoInput) => {
    if (isReadOnlyUser) return;
    const next = await createLancamentos(isSupabaseActive, snapshot, input, actor);
    setSnapshot(next);
    notify('Pagamento de parcela registrado com sucesso.');
  };

  const handleUpdateLancamento = async (
    lancamentoId: string,
    patch: UpdateLancamentoInput,
  ) => {
    if (isReadOnlyUser) return;
    const next = await updateLancamento(
      isSupabaseActive,
      snapshot,
      lancamentoId,
      patch,
      actor,
    );
    setSnapshot(next);
    notify('Valor da parcela atualizado com sucesso.');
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
    notify('Lançamento estornado com sucesso.', 'warning');
  };

  const handleCreateExtra = async (input: CreateExtraInput) => {
    if (isReadOnlyUser) return;
    const next = await createExtra(isSupabaseActive, snapshot, input, actor);
    setSnapshot(next);
    notify('Ingresso extra-carnê registrado com sucesso.');
  };

  const handleUpdateExtra = async (id: string, input: UpdateExtraInput) => {
    if (isReadOnlyUser) return;
    const next = await updateExtra(isSupabaseActive, snapshot, id, input, actor);
    setSnapshot(next);
    notify('Registro extra-carnê atualizado e registrado no log.');
  };

  const handleReconcilePix = async (input: ReconcilePixInput) => {
    const result = await reconcilePixWithPdf(isSupabaseActive, snapshot, input, actor);
    setSnapshot(result.snapshot);
    return {
      tipoAjuste: result.tipoAjuste,
      diferenca: result.diferenca,
      valorExtrato: result.valorExtrato,
    };
  };

  const handleCreateExcedente = async (input: CreateExcedenteInput) => {
    if (isReadOnlyUser) return;
    const next = await createManualExcedente(isSupabaseActive, snapshot, input, actor);
    setSnapshot(next);
    notify('Lançamento manual de excedente registrado com sucesso.');
  };

  const handleUpdateExcedente = async (id: string, input: UpdateExcedenteInput) => {
    if (isReadOnlyUser) return;
    const next = await updateExcedente(isSupabaseActive, snapshot, id, input, actor);
    setSnapshot(next);
    notify('Ajuste de excedente atualizado e registrado no log.');
  };

  const handleDeleteExcedente = async (id: string) => {
    if (isReadOnlyUser) return;
    const next = await deleteExcedente(isSupabaseActive, snapshot, id, actor);
    setSnapshot(next);
    notify('Lançamento de excedente excluído e saldo recalculado.', 'warning');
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
    notify('Ingresso extra-carnê removido.', 'warning');
  };

  const handleCreateDespesa = async (input: CreateDespesaInput) => {
    if (isReadOnlyUser) return;
    const next = await createDespesa(isSupabaseActive, snapshot, input, actor);
    setSnapshot(next);
    notify('Despesa da obra registrada com sucesso.');
  };

  const handleDeleteDespesa = async (id: string) => {
    if (isReadOnlyUser) return;
    const next = await deleteDespesa(isSupabaseActive, snapshot, id, actor);
    setSnapshot(next);
    notify('Despesa da obra removida.', 'warning');
  };

  const handleCreateSugestao = async (input: CreateSugestaoInput) => {
    const next = await createSugestao(
      isSupabaseActive,
      snapshot,
      input,
      actor,
      currentProfile?.nome ?? actor,
      sessionUserId || undefined,
    );
    setSnapshot(next);
    notify('Sugestão enviada com sucesso! Obrigado por contribuir.');
  };

  const handleUpdateSugestao = async (
    sugestaoId: string,
    input: UpdateSugestaoInput,
  ) => {
    const next = await updateSugestaoConteudo(
      isSupabaseActive,
      snapshot,
      sugestaoId,
      input,
      actor,
    );
    setSnapshot(next);
    notify('Sugestão atualizada com sucesso.');
  };

  const handleAvaliarSugestao = async (
    sugestaoId: string,
    input: AvaliarSugestaoInput,
  ) => {
    if (!isSuperadmin) return;
    const next = await avaliarSugestaoAdmin(
      isSupabaseActive,
      snapshot,
      sugestaoId,
      input,
      actor,
    );
    setSnapshot(next);
    notify('Avaliação da sugestão salva e registrada no log.');
  };

  const handleDeleteSugestao = async (sugestaoId: string) => {
    const next = await deleteSugestao(
      isSupabaseActive,
      snapshot,
      sugestaoId,
      actor,
    );
    setSnapshot(next);
    notify('Sugestão excluída.', 'warning');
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

  const handleRestoreFullBackup = async (importedSnapshot: AppStateSnapshot) => {
    if (!isSuperadmin) return;
    const next = await restoreFullSystemBackup(
      isSupabaseActive,
      snapshot,
      importedSnapshot,
      actor,
    );
    setSnapshot(next);
    if (isSupabaseActive) {
      saveCloudEmergencyMirror(next);
    }
  };

  if (isSupabaseConfigured && !authChecked) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#faf6f0] text-sm text-[#6b4c43]">
        Verificando sessão no Supabase…
      </div>
    );
  }

  if (SITE_IN_MAINTENANCE && !sessionEmail) {
    if (!maintenanceLoginOpen) {
      return (
        <MaintenancePage
          paroquiaNome={snapshot.campanha.paroquiaNome}
          campanhaNome={snapshot.campanha.nome}
          subtituloLocal={snapshot.campanha.subtituloLocal}
          onOpenSuperadminLogin={() => setMaintenanceLoginOpen(true)}
        />
      );
    }

    return (
      <div className="min-h-dvh bg-[#7e2212]">
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-b border-[#f2cb16]/40 bg-[#fdf6dc] px-4 py-2.5 text-xs text-[#742010]">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Wrench className="h-3.5 w-3.5 text-[#9e321c]" />
            Manutenção em andamento — acesso restrito somente ao Superadministrador.
          </span>
          <button
            type="button"
            onClick={() => setMaintenanceLoginOpen(false)}
            className="inline-flex items-center gap-1 rounded-md border border-[#d6c5b3] bg-white px-2.5 py-1 font-semibold text-[#742010] hover:bg-[#faf6f0]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar à página de manutenção
          </button>
        </div>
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
          onLocalResetPassword={handleLocalResetPassword}
        />
      </div>
    );
  }

  if (SITE_IN_MAINTENANCE && sessionEmail && !currentProfile) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#faf6f0] text-sm text-[#6b4c43]">
        Verificando permissão de acesso…
      </div>
    );
  }

  if (SITE_IN_MAINTENANCE && sessionEmail && !isSuperadmin) {
    return (
      <MaintenancePage
        paroquiaNome={snapshot.campanha.paroquiaNome}
        campanhaNome={snapshot.campanha.nome}
        subtituloLocal={snapshot.campanha.subtituloLocal}
        blockedUserEmail={sessionEmail}
        onLogoutBlocked={handleLogout}
      />
    );
  }

  if (SITE_IN_MAINTENANCE && isSuperadmin && previewMaintenance) {
    return (
      <MaintenancePage
        paroquiaNome={snapshot.campanha.paroquiaNome}
        campanhaNome={snapshot.campanha.nome}
        subtituloLocal={snapshot.campanha.subtituloLocal}
        isSuperadminPreview
        onExitPreview={() => setPreviewMaintenance(false)}
      />
    );
  }

  if (publicMode) {
    const pubPayload: PublicoResumoSeguro =
      !sessionEmail && publicData
        ? publicData
        : {
            habilitado: true,
            campanha: {
              nome: snapshot.campanha.nome,
              paroquiaNome: snapshot.campanha.paroquiaNome,
              subtituloLocal: snapshot.campanha.subtituloLocal ?? 'Alto do Cruzeiro - Feira - BA',
              sloganCampanha: snapshot.campanha.sloganCampanha ?? '',
            },
            percentualMeta: Math.round(Math.max(0, resumo.percentualMeta) * 10000) / 100,
            metaAtingida: resumo.percentualMeta >= 1,
            atualizadoEm: new Date().toISOString(),
          };
    return (
      <Suspense
        fallback={
          <div className="flex min-h-dvh items-center justify-center bg-[#faf6f0] p-6 text-sm text-[#6b4c43]">
            Carregando painel de transparência…
          </div>
        }
      >
        <PublicoView
          dados={pubPayload}
          isAuthenticated={Boolean(sessionEmail)}
          onBackToTreasury={() => setPublicMode(false)}
        />
      </Suspense>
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
        onLocalResetPassword={handleLocalResetPassword}
        onOpenPublicView={() => setPublicMode(true)}
      />
    );
  }

  const handleSaveRecoveryModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError('');
    if (recoveryPass.length < 6) {
      setRecoveryError('A nova senha deve ter no mínimo 6 caracteres.');
      return;
    }
    if (recoveryPass !== recoveryConfirm) {
      setRecoveryError('A confirmação de senha não confere.');
      return;
    }
    if (!supabase) return;
    setRecoverySaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: recoveryPass });
      if (error) {
        setRecoveryError(error.message);
        return;
      }
      setRecoveryModalOpen(false);
      setRecoveryPass('');
      setRecoveryConfirm('');
      notify('Nova senha atualizada com sucesso.');
    } finally {
      setRecoverySaving(false);
    }
  };

  const recoveryModalJsx = recoveryModalOpen ? (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#eadfd3] bg-white shadow-xl">
        <div className="bg-[#9e321c] px-5 py-4 text-white">
          <div className="flex items-center gap-2 text-[#f2cb16]">
            <KeyRound className="h-5 w-5" />
            <span className="text-xs font-bold uppercase">Recuperação de Acesso</span>
          </div>
          <h2 className="font-display mt-1 text-lg font-bold">Definir Nova Senha</h2>
        </div>
        <form onSubmit={handleSaveRecoveryModal} className="space-y-3.5 p-5">
          {recoveryError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {recoveryError}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-[#2b1410]">
              Nova senha (mín. 6 caracteres)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={recoveryPass}
              onChange={(e) => setRecoveryPass(e.target.value)}
              className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#2b1410]">
              Confirmar nova senha
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={recoveryConfirm}
              onChange={(e) => setRecoveryConfirm(e.target.value)}
              className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRecoveryModalOpen(false)}
              className="rounded-lg border border-[#d6c5b3] px-4 py-2 text-xs font-semibold text-[#2b1410]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={recoverySaving}
              className="rounded-lg bg-[#9e321c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#742010]"
            >
              {recoverySaving ? 'Salvando…' : 'Atualizar Senha'}
            </button>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  if (currentProfile && !currentProfile.ativo && !isSuperadmin) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#faf6f0] p-4">
        <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#eadfd3] bg-white shadow-sm">
          <div className="h-2 w-full bg-[#f2cb16]" />
          <div className="bg-[#9e321c] px-6 py-6 text-white">
            <div className="flex items-center gap-3.5">
              <img
                src="/logo-santuario.png"
                alt="Brasão Santuário Senhor do Bonfim"
                width={56}
                height={64}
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

      {recoveryModalJsx}
      </div>
    );
  }

  const navItems: Array<{
    id: TabId;
    label: string;
    icon: typeof LayoutDashboard;
  }> = [
    { id: 'resumo', label: 'Resumo Geral', icon: LayoutDashboard },
    { id: 'contribuintes', label: 'Contribuintes', icon: Users },
    { id: 'carnes', label: 'Controle dos Carnês', icon: BookOpen },
    { id: 'extras', label: 'Extra-Carnê', icon: Coins },
    { id: 'assembleia', label: 'Assembleia', icon: Presentation },
    { id: 'sugestoes', label: 'Sugestões', icon: Lightbulb },
    ...(isSuperadmin
      ? [
          { id: 'superadmin' as const, label: 'Administrador', icon: ShieldCheck },
          { id: 'logs' as const, label: 'Logs', icon: History },
          { id: 'admin' as const, label: 'Planilha & Supabase', icon: Settings },
        ]
      : []),
  ];

  const isPresentationFullscreen =
    activeTab === 'assembleia' && assembleiaPresentation;

  const mobilePrimaryTabs = navItems.filter((item) =>
    ['resumo', 'contribuintes', 'carnes', 'assembleia'].includes(item.id),
  );
  const mobileMoreTabs = navItems.filter(
    (item) => !['resumo', 'contribuintes', 'carnes', 'assembleia'].includes(item.id),
  );

  return (
    <div
      className={`min-h-dvh overflow-x-hidden bg-[#faf6f0] transition-[padding] duration-300 ${
        isPresentationFullscreen
          ? 'lg:pl-0'
          : sidebarCollapsed
            ? 'lg:pl-20'
            : 'lg:pl-64'
      }`}
    >
      <a
        href="#conteudo-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-[#f2cb16] focus:px-3 focus:py-2 focus:text-xs focus:font-bold focus:text-[#2b1410] focus:shadow-lg"
      >
        Pular para o conteúdo principal
      </a>
      {/* Sidebar Fixa Desktop (Recolher / Estender e deslocamento em tela cheia da Assembleia) */}
      <aside
        className={`no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex flex-col justify-between border-r border-[#742010] bg-[#9e321c] text-white transition-[width,transform,opacity] duration-300 ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        } ${
          isPresentationFullscreen
            ? '-translate-x-full pointer-events-none opacity-0'
            : 'translate-x-0 opacity-100'
        }`}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="h-1.5 w-full shrink-0 bg-[#f2cb16]" />

          {/* Cabeçalho da barra fixa + botão recolher/estender */}
          <div className="border-b border-white/15 px-3 py-4">
            <div
              className={`flex items-center ${
                sidebarCollapsed ? 'flex-col gap-2.5' : 'justify-between gap-2'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src="/logo-santuario.png"
                  alt="Brasão Santuário Senhor do Bonfim"
                  width={40}
                  height={48}
                  className={`${
                    sidebarCollapsed ? 'h-11 w-10' : 'h-12 w-10'
                  } shrink-0 rounded-xl bg-white p-1 object-contain ring-2 ring-[#f2cb16] shadow-sm`}
                />
                {!sidebarCollapsed && (
                  <div className="min-w-0">
                    <span className="block truncate text-xs font-bold tracking-wide text-[#f2cb16] uppercase">
                      {snapshot.campanha.paroquiaNome}
                    </span>
                    {snapshot.campanha.subtituloLocal && (
                      <div className="mt-0.5 truncate text-[11px] tracking-wider text-amber-100/90 uppercase">
                        {snapshot.campanha.subtituloLocal}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={toggleSidebar}
                title={sidebarCollapsed ? 'Estender menu lateral' : 'Recolher menu lateral'}
                className="shrink-0 rounded-lg bg-[#742010] p-1.5 text-[#f2cb16] transition hover:bg-white/15"
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>
            </div>

            {!sidebarCollapsed && (
              <>
                <div className="font-display mt-3 text-base font-bold leading-snug">
                  Gestão de Carnês
                </div>
                <div className="mt-0.5 truncate text-[11px] text-amber-100/90">
                  {snapshot.campanha.nome}
                </div>
              </>
            )}
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto p-2.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center ${
                    sidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
                  } rounded-lg py-2.5 text-left text-sm font-medium transition ${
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
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="shrink-0 border-t border-white/15 bg-[#742010] p-3 text-xs text-amber-100">
          <OnlinePresenceWidget
            isSupabaseActive={isSupabaseActive}
            realtimeLive={realtimeLive}
            onlineUsers={onlineUsers}
            variant={sidebarCollapsed ? 'sidebar-collapsed' : 'sidebar-expanded'}
          />

          {currentProfile && (
            <div
              className={`mt-2 flex items-center ${
                sidebarCollapsed ? 'justify-center' : 'justify-between gap-2'
              }`}
            >
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <div className="truncate font-semibold text-white">
                    {currentProfile.email}
                  </div>
                  <div className="text-[11px] font-semibold tracking-wide text-[#f2cb16] uppercase">
                    {isSuperadmin
                      ? 'Administrador'
                      : currentProfile.role === 'leitor'
                        ? 'Leitor'
                        : 'Operador'}
                  </div>
                </div>
              )}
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

      {/* Topbar Mobile e Tablet (Fixo no topo; oculta na projeção em tela cheia da Assembleia) */}
      <header
        className={`no-print sticky top-0 z-30 border-b border-[#742010] bg-[#9e321c] px-4 py-3 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] text-white shadow-sm ${
          isPresentationFullscreen ? 'hidden' : 'lg:hidden'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo-santuario.png"
              alt="Brasão Santuário Senhor do Bonfim"
              width={36}
              height={40}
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
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <OnlinePresenceWidget
              isSupabaseActive={isSupabaseActive}
              realtimeLive={realtimeLive}
              onlineUsers={onlineUsers}
              variant="mobile-topbar"
            />
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#742010] text-amber-100 hover:bg-[#5c180a]"
              title="Sair / Trocar conta"
              aria-label="Sair ou trocar conta"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Barra de abas em Tablet (640px a 1023px); celular usa barra inferior ergonômica */}
        <nav className="no-scrollbar mt-2.5 hidden gap-1.5 overflow-x-auto pb-1 sm:flex">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                activeTab === item.id
                  ? 'bg-[#faf6f0] font-semibold text-[#742010]'
                  : 'bg-[#742010] text-amber-50 hover:bg-[#742010]/80'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Área principal */}
      <main
        id="conteudo-principal"
        className={`flex-1 min-w-0 p-3.5 sm:p-6 lg:p-8 ${
          isPresentationFullscreen ? '' : 'pb-24 sm:pb-6 lg:pb-8'
        }`}
      >
        <div
          className={`mx-auto space-y-4 ${
            isPresentationFullscreen ? 'max-w-[1440px]' : 'max-w-7xl'
          }`}
        >
          {SITE_IN_MAINTENANCE && isSuperadmin && !isPresentationFullscreen && (
            <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6942a] bg-[#fdf6dc] px-4 py-2.5 text-xs text-[#742010] shadow-xs">
              <span className="inline-flex items-center gap-2 font-semibold">
                <Wrench className="h-4 w-4 text-[#9e321c]" />
                Modo Manutenção ATIVO — Somente você (Superadministrador) acessa o site neste
                momento.
              </span>
              <button
                type="button"
                onClick={() => setPreviewMaintenance(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#9e321c] px-3 py-1.5 font-semibold text-white hover:bg-[#742010]"
              >
                <Eye className="h-3.5 w-3.5" />
                Visualizar página de manutenção
              </button>
            </div>
          )}

          {toast && !isPresentationFullscreen && (
            <div
              role="status"
              className={`no-print flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium shadow-sm ${
                toast.tone === 'error'
                  ? 'border-rose-300 bg-rose-50 text-rose-900'
                  : toast.tone === 'warning'
                    ? 'border-amber-300 bg-[#fdf6dc] text-[#742010]'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-900'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {toast.tone === 'error' || toast.tone === 'warning' ? (
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                )}
                <span>{toast.msg}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Fechar aviso"
                className="rounded p-0.5 opacity-70 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {!isSupabaseActive && !isPresentationFullscreen && (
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

          {isReadOnlyUser && !isPresentationFullscreen && (
            <div className="no-print rounded-lg border border-amber-300 bg-[#fdf6dc] px-4 py-2 text-xs text-[#742010]">
              Você está conectado como <strong>Leitor</strong>. Você pode visualizar os dados e
              enviar ideias na aba <strong>Sugestões</strong>; para editar carnês ou dar baixa,
              solicite perfil de Operador ao Superadministrador.
            </div>
          )}

          {loadError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900"
            >
              {isSupabasePausedOrUnreachableError(loadError) ? (
                <div className="space-y-2.5">
                  <div className="font-bold text-rose-900">
                    Banco de dados temporariamente indisponível ou em reativação
                  </div>
                  <p className="text-xs leading-relaxed text-rose-800">
                    Não foi possível conectar ao Supabase neste instante ({loadError}). Se o
                    projeto gratuito acabou de ser reativado no painel, aguarde cerca de 1
                    minuto e clique em <strong>Tentar reconectar</strong>. Nenhum dado foi
                    perdido.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void loadState(isSupabaseActive)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#9e321c] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#742010]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Tentar reconectar
                    </button>
                    {loadCloudEmergencyMirror() && (
                      <button
                        type="button"
                        onClick={() => {
                          const mirror = loadCloudEmergencyMirror();
                          if (!mirror) return;
                          void buildFullSystemBackupEnvelope(mirror.snapshot).then((env) => {
                            triggerDownloadJsonFile(
                              `Espelho_Emergencia_Santuario_Bonfim_${mirror.savedAt.slice(0, 10)}.json`,
                              JSON.stringify(env, null, 2),
                            );
                            notify('Espelho local de segurança baixado com sucesso!', 'success');
                          });
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#d6c5b3] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#742010] hover:bg-[#fdf6dc]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Baixar último espelho local (.json)
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                loadError
              )}
            </div>
          )}

          {loading ? (
            <div className="rounded-xl border border-[#eadfd3] bg-white p-8 text-center text-sm text-[#6b4c43]">
              Carregando dados da tesouraria…
            </div>
          ) : (
            <Suspense fallback={<TabFallback />}>
              {activeTab === 'resumo' && (
                <PainelResumo
                  campanha={snapshot.campanha}
                  resumo={resumo}
                  canEdit={!isReadOnlyUser}
                  onUpdateMeta={(novaMeta) => handleUpdateConfig({ metaValor: novaMeta })}
                  onUpdateCampanha={handleUpdateConfig}
                  onExportWorkbook={() => {
                    void import('./utils/excelIO')
                      .then(({ exportWorkbook }) =>
                        exportWorkbook(snapshot, carnesComputados, resumo),
                      )
                      .then(() =>
                        notify('Planilha oficial (.xlsx) gerada com sucesso!', 'success'),
                      )
                      .catch((err) =>
                        notify(
                          err instanceof Error
                            ? err.message
                            : 'Erro ao gerar a planilha Excel oficial.',
                          'error',
                        ),
                      );
                  }}
                  onOpenExtratoPdf={() => setExtratoPdfOpen(true)}
                  onNavigateCarnesWithFilter={(cat) => {
                    setCarnesStatusFilter(cat);
                    setCarnesSubTab('carnes');
                    setActiveTab('carnes');
                  }}
                  onOpenPublicView={() => setPublicMode(true)}
                />
              )}

              {activeTab === 'contribuintes' && (
                <ContribuintesView
                  campanha={snapshot.campanha}
                  carnes={carnesComputados}
                  readOnly={isReadOnlyUser}
                  onSaveCarne={handleSaveCarne}
                  onRemoveContribuinte={
                    isReadOnlyUser ? undefined : handleRemoveContribuinte
                  }
                  onOpenBaixa={(carneId) => handleOpenBaixa(carneId)}
                />
              )}

              {activeTab === 'carnes' && (
                <ControleCarnesView
                  campanha={snapshot.campanha}
                  carnes={carnesComputados}
                  lancamentos={snapshot.lancamentos}
                  excedentes={snapshot.excedentes ?? []}
                  conciliacoes={snapshot.conciliacoes ?? []}
                  resumo={resumo}
                  statusFilter={carnesStatusFilter}
                  activeSubTab={carnesSubTab}
                  onSubTabChange={setCarnesSubTab}
                  onStatusFilterChange={setCarnesStatusFilter}
                  readOnly={isReadOnlyUser}
                  onAddCarnes={isReadOnlyUser ? undefined : handleAddCarnes}
                  onReconcilePix={isReadOnlyUser ? undefined : handleReconcilePix}
                  onCreateExcedente={isReadOnlyUser ? undefined : handleCreateExcedente}
                  onUpdateExcedente={isReadOnlyUser ? undefined : handleUpdateExcedente}
                  onDeleteExcedente={isReadOnlyUser ? undefined : handleDeleteExcedente}
                  onNotify={notify}
                  onOpenBaixa={handleOpenBaixa}
                  onOpenNovoLancamento={() => handleOpenBaixa()}
                  onToggleLancConferido={handleToggleLancConferido}
                  onEditLancamento={handleOpenEditLancamento}
                  onDeleteLancamento={handleDeleteLancamento}
                  onNavigateContribuintes={() => setActiveTab('contribuintes')}
                />
              )}

              {activeTab === 'extras' && (
                <ExtraCarneView
                  extras={snapshot.extras}
                  despesas={snapshot.despesas}
                  isSupabaseMode={isSupabaseActive}
                  readOnly={isReadOnlyUser}
                  onCreateExtra={handleCreateExtra}
                  onUpdateExtra={isReadOnlyUser ? undefined : handleUpdateExtra}
                  onToggleConferido={handleToggleExtraConferido}
                  onDeleteExtra={handleDeleteExtra}
                  onCreateDespesa={handleCreateDespesa}
                  onDeleteDespesa={handleDeleteDespesa}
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
                  onPresentationChange={setAssembleiaPresentation}
                />
              )}

              {activeTab === 'sugestoes' && (
                <SugestoesView
                  sugestoes={snapshot.sugestoes ?? []}
                  isSuperadmin={isSuperadmin}
                  currentUserId={sessionUserId}
                  currentUserEmail={actor}
                  onCreate={handleCreateSugestao}
                  onUpdate={handleUpdateSugestao}
                  onAvaliar={handleAvaliarSugestao}
                  onDelete={handleDeleteSugestao}
                />
              )}

              {activeTab === 'admin' && isSuperadmin && (
                <AdministracaoView
                  snapshot={snapshot}
                  carnesComputados={carnesComputados}
                  resumo={resumo}
                  isSupabaseMode={isSupabaseActive}
                  onImportExcel={handleImportExcel}
                  onRestoreFullBackup={handleRestoreFullBackup}
                  onLoadDemo={() => setSnapshot(createDemoSampleSnapshot())}
                  onResetLocal={() => setSnapshot(resetLocalSnapshot())}
                  onNotify={notify}
                />
              )}

              {activeTab === 'logs' && isSuperadmin && (
                <LogsView auditLogs={snapshot.auditLogs} />
              )}

              {activeTab === 'superadmin' && isSuperadmin && (
                <SuperadminView
                  snapshot={snapshot}
                  useSupabase={isSupabaseActive}
                  actorEmail={actor}
                  currentUserId={sessionUserId}
                  realtimeVersion={realtimeVersion}
                  onSnapshotChange={setSnapshot}
                  onNotify={notify}
                />
              )}
            </Suspense>
          )}
        </div>
      </main>

      {/* Barra de Navegação Inferior Ergonômica para Celular (<640px) */}
      {!isPresentationFullscreen && (
        <nav
          aria-label="Navegação principal mobile"
          className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-[#eadfd3] bg-white/95 pb-[env(safe-area-inset-bottom,0px)] shadow-[0_-4px_20px_rgba(43,20,16,0.08)] backdrop-blur-md sm:hidden"
        >
          <div className="grid grid-cols-5">
            {mobilePrimaryTabs.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id && !mobileMoreOpen;
              const shortLabel =
                item.id === 'resumo'
                  ? 'Resumo'
                  : item.id === 'contribuintes'
                    ? 'Fiéis'
                    : item.id === 'carnes'
                      ? 'Carnês'
                      : 'Assembleia';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    setActiveTab(item.id);
                  }}
                  className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-semibold ${
                    active ? 'text-[#9e321c]' : 'text-[#6b4c43]'
                  }`}
                >
                  <span
                    className={`flex h-7 w-11 items-center justify-center rounded-full ${
                      active ? 'bg-[#fdf6dc] ring-1 ring-[#d6942a]/50' : ''
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="truncate">{shortLabel}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileMoreOpen((v) => !v)}
              aria-expanded={mobileMoreOpen}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-semibold ${
                mobileMoreOpen || mobileMoreTabs.some((t) => t.id === activeTab)
                  ? 'text-[#9e321c]'
                  : 'text-[#6b4c43]'
              }`}
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full ${
                  mobileMoreOpen || mobileMoreTabs.some((t) => t.id === activeTab)
                    ? 'bg-[#fdf6dc] ring-1 ring-[#d6942a]/50'
                    : ''
                }`}
              >
                <MoreHorizontal className="h-4 w-4" />
              </span>
              <span>Mais</span>
            </button>
          </div>
        </nav>
      )}

      {/* Menu Deslizante Inferior Mobile ("Mais") */}
      {mobileMoreOpen && !isPresentationFullscreen && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-black/45 backdrop-blur-[1px] sm:hidden"
          role="dialog"
          aria-modal="true"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="w-full rounded-t-2xl border-t border-[#eadfd3] bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-[#eadfd3] pb-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#9e321c]">Mais opções do sistema</div>
                {currentProfile && (
                  <div className="truncate text-[11px] text-[#6b4c43]">
                    {currentProfile.email} ·{' '}
                    {isSuperadmin
                      ? 'Administrador'
                      : currentProfile.role === 'leitor'
                        ? 'Leitor'
                        : 'Operador'}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#6b4c43] hover:bg-[#faf6f0]"
                aria-label="Fechar menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              {mobileMoreTabs.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMoreOpen(false);
                    }}
                    className={`flex min-h-[46px] w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold ${
                      active
                        ? 'border-[#9e321c] bg-[#fdf6dc] text-[#9e321c]'
                        : 'border-[#eadfd3] bg-[#faf6f0]/60 text-[#2b1410]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-[#9e321c]" />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  void handleLogout();
                }}
                className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800"
              >
                <LogOut className="h-4 w-4" />
                Sair / Trocar conta
              </button>
            </div>
          </div>
        </div>
      )}

      <LancamentoModal
        open={baixaModalOpen}
        carnes={carnesComputados}
        existingLancamentos={snapshot.lancamentos}
        initialCarneId={baixaInitialCarneId}
        initialParcela={baixaInitialParcela}
        initialEditLancamentoId={baixaInitialEditId}
        isSupabaseMode={isSupabaseActive}
        onClose={() => setBaixaModalOpen(false)}
        onSubmit={handleCreateLancamentos}
        onUpdateLancamento={handleUpdateLancamento}
      />

      <ExtratoPdfModal
        open={extratoPdfOpen}
        snapshot={snapshot}
        actorEmail={actor}
        onClose={() => setExtratoPdfOpen(false)}
        onNotify={notify}
        onGenerated={async ({ dataInicial, dataFinal }) => {
          const clone = { ...snapshot, auditLogs: [...snapshot.auditLogs] };
          await appendAudit(isSupabaseActive, clone, {
            campanhaId: snapshot.campanha.id,
            modulo: 'Relatórios PDF',
            entidade: 'relatorio_pdf',
            entidadeId: snapshot.campanha.id,
            acao: 'GERAR_EXTRATO_PDF',
            resumo: `Extrato financeiro em PDF gerado (${dataInicial} a ${dataFinal})`,
            detalhes: {
              novo: { dataInicial, dataFinal },
            },
            actorEmail: actor,
          });
          if (isSupabaseActive) {
            const refreshed = await fetchAppState(true);
            setSnapshot(refreshed);
          } else {
            saveLocalSnapshot(clone);
            setSnapshot(clone);
          }
        }}
      />

      {recoveryModalJsx}
    </div>
  );
}

export default App;
