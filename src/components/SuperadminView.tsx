import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Database,
  Edit3,
  FileText,
  HardDrive,
  Hash,
  History,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Mail,
  Plus,
  RefreshCw,
  Save,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  AppStateSnapshot,
  AppUserProfile,
  Campanha,
  Carne,
  DatabaseUsageStats,
  FAIXAS_SUGERIDAS,
  UserRole,
} from '../types/domain';
import {
  addExtraCarnesBatch,
  createManagedUser,
  deleteManagedUser,
  fetchDatabaseUsageStats,
  fetchManagedUsers,
  resetManagedUserPassword,
  updateCampanhaConfig,
  updateCarne,
  updateManagedUser,
} from '../services/repository';
import { formatBytes, formatCarneNumber, todayISO } from '../utils/formatters';

interface SuperadminViewProps {
  snapshot: AppStateSnapshot;
  useSupabase: boolean;
  actorEmail: string;
  currentUserId: string;
  realtimeVersion?: number;
  onSnapshotChange: (next: AppStateSnapshot) => void;
  onNotify: (msg: string) => void;
}

type SuperTab = 'usuarios' | 'pessoas' | 'site' | 'banco';

export function SuperadminView({
  snapshot,
  useSupabase,
  actorEmail,
  currentUserId,
  realtimeVersion = 0,
  onSnapshotChange,
  onNotify,
}: SuperadminViewProps) {
  const { campanha, carnes } = snapshot;
  const [subTab, setSubTab] = useState<SuperTab>('usuarios');

  // --- Estado: Gestão de Usuários ---
  const [users, setUsers] = useState<AppUserProfile[]>(snapshot.users ?? []);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState('');

  const [newUserNome, setNewUserNome] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('operador');
  const [creatingUser, setCreatingUser] = useState(false);

  const [resetTarget, setResetTarget] = useState<AppUserProfile | null>(null);
  const [resetNewPass, setResetNewPass] = useState('');
  const [resetSaving, setResetSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AppUserProfile | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);

  // --- Estado: Consumo do Banco de Dados e Storage ---
  const [dbUsage, setDbUsage] = useState<DatabaseUsageStats | null>(null);
  const [dbUsageLoading, setDbUsageLoading] = useState(false);
  const [dbUsageError, setDbUsageError] = useState('');

  // --- Estado: Adicionar / Editar Pessoas no Carnê ---
  const carnesDisponiveis = useMemo(
    () => carnes.filter((c) => !c.contribuinteNome.trim() && !c.statusManual.trim()),
    [carnes],
  );
  const [selectedCarneId, setSelectedCarneId] = useState<string>('');
  const [newPessoaNome, setNewPessoaNome] = useState('');
  const [newPessoaTel, setNewPessoaTel] = useState('');
  const [newPessoaValor, setNewPessoaValor] = useState<string>('50');
  const [newPessoaEntrega, setNewPessoaEntrega] = useState(todayISO());
  const [savingPessoa, setSavingPessoa] = useState(false);

  const [buscaPessoa, setBuscaPessoa] = useState('');
  const [editingCarneId, setEditingCarneId] = useState<string | null>(null);
  const [editNome, setEditNome] = useState('');
  const [editTel, setEditTel] = useState('');
  const [editValor, setEditValor] = useState('');
  const [editStatus, setEditStatus] = useState('');
  const [expandQtd, setExpandQtd] = useState('10');

  // --- Estado: Opções Gerais do Site ---
  const [paroquiaNome, setParoquiaNome] = useState(campanha.paroquiaNome);
  const [subtituloLocal, setSubtituloLocal] = useState(
    campanha.subtituloLocal ?? 'Alto do Cruzeiro - Feira - BA',
  );
  const [sloganCampanha, setSloganCampanha] = useState(
    campanha.sloganCampanha ??
      'Sua fé move montanhas, sua partilha mantém de pé nossa igreja!',
  );
  const [campanhaNome, setCampanhaNome] = useState(campanha.nome);
  const [superadminEmail, setSuperadminEmail] = useState(campanha.superadminEmail ?? '');
  const [permitirLoginGoogle, setPermitirLoginGoogle] = useState(
    campanha.permitirLoginGoogle !== false,
  );
  const [metaValor, setMetaValor] = useState(String(campanha.metaValor));
  const [diasAlerta, setDiasAlerta] = useState(String(campanha.diasAlertaAtraso));
  const [chavePix, setChavePix] = useState(campanha.chavePixOficial);
  const [painelPublico, setPainelPublico] = useState(campanha.painelPublicoAtivo);
  const [savingSite, setSavingSite] = useState(false);

  useEffect(() => {
    setParoquiaNome(campanha.paroquiaNome);
    setSubtituloLocal(campanha.subtituloLocal ?? 'Alto do Cruzeiro - Feira - BA');
    setSloganCampanha(
      campanha.sloganCampanha ??
        'Sua fé move montanhas, sua partilha mantém de pé nossa igreja!',
    );
    setCampanhaNome(campanha.nome);
    setSuperadminEmail(campanha.superadminEmail ?? '');
    setPermitirLoginGoogle(campanha.permitirLoginGoogle !== false);
    setMetaValor(String(campanha.metaValor));
    setDiasAlerta(String(campanha.diasAlertaAtraso));
    setChavePix(campanha.chavePixOficial);
    setPainelPublico(campanha.painelPublicoAtivo);
  }, [campanha]);

  useEffect(() => {
    if (!selectedCarneId || !carnesDisponiveis.some((c) => c.id === selectedCarneId)) {
      setSelectedCarneId(carnesDisponiveis[0]?.id ?? '');
    }
  }, [carnesDisponiveis, selectedCarneId]);

  const reloadUsers = async () => {
    setUsersLoading(true);
    setUsersError('');
    try {
      const list = await fetchManagedUsers(useSupabase, snapshot);
      setUsers(list);
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : 'Erro ao listar usuários.');
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    if (!useSupabase) {
      setUsers(snapshot.users ?? []);
    } else {
      void reloadUsers();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useSupabase, snapshot.users, realtimeVersion]);

  const reloadDbUsage = async () => {
    setDbUsageLoading(true);
    setDbUsageError('');
    try {
      const stats = await fetchDatabaseUsageStats(useSupabase, snapshot);
      setDbUsage(stats);
    } catch (err) {
      setDbUsageError(
        err instanceof Error ? err.message : 'Erro ao medir uso do banco de dados.',
      );
    } finally {
      setDbUsageLoading(false);
    }
  };

  useEffect(() => {
    if (subTab === 'banco') {
      void reloadDbUsage();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab, useSupabase, realtimeVersion]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingUser(true);
    setUsersError('');
    try {
      const res = await createManagedUser(
        useSupabase,
        snapshot,
        {
          email: newUserEmail,
          password: newUserPassword,
          nome: newUserNome,
          role: newUserRole,
        },
        actorEmail,
      );
      if (useSupabase) {
        await reloadUsers();
      } else {
        onSnapshotChange(res.snapshot);
      }
      setNewUserNome('');
      setNewUserEmail('');
      setNewUserPassword('');
      setNewUserRole('operador');
      onNotify(`Usuário ${res.user.email} criado com sucesso.`);
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : 'Erro ao criar usuário.');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleApproveUser = async (u: AppUserProfile, role: UserRole) => {
    setUsersError('');
    try {
      const res = await updateManagedUser(
        useSupabase,
        snapshot,
        { userId: u.id, ativo: true, role },
        actorEmail,
      );
      if (useSupabase) {
        setUsers((prev) => prev.map((item) => (item.id === u.id ? res.user : item)));
      } else {
        onSnapshotChange(res.snapshot);
      }
      onNotify(`Acesso Google autorizado para ${u.email} (${role}).`);
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : 'Erro ao autorizar usuário.');
    }
  };

  const pendingUsers = useMemo(() => users.filter((u) => !u.ativo), [users]);

  const handleToggleUserActive = async (u: AppUserProfile) => {
    setUsersError('');
    try {
      const res = await updateManagedUser(
        useSupabase,
        snapshot,
        { userId: u.id, ativo: !u.ativo },
        actorEmail,
      );
      if (useSupabase) {
        setUsers((prev) => prev.map((item) => (item.id === u.id ? res.user : item)));
      } else {
        onSnapshotChange(res.snapshot);
      }
      onNotify(
        `Usuário ${u.email} ${!u.ativo ? 'ativado' : 'bloqueado'} com sucesso.`,
      );
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : 'Erro ao atualizar usuário.');
    }
  };

  const handleChangeUserRole = async (u: AppUserProfile, nextRole: UserRole) => {
    setUsersError('');
    try {
      const res = await updateManagedUser(
        useSupabase,
        snapshot,
        { userId: u.id, role: nextRole },
        actorEmail,
      );
      if (useSupabase) {
        setUsers((prev) => prev.map((item) => (item.id === u.id ? res.user : item)));
      } else {
        onSnapshotChange(res.snapshot);
      }
      onNotify(`Perfil de ${u.email} alterado para ${nextRole}.`);
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : 'Erro ao alterar perfil.');
    }
  };

  const handleConfirmResetPassword = async (mode: 'direct' | 'email_link') => {
    if (!resetTarget) return;
    setResetSaving(true);
    setUsersError('');
    try {
      const res = await resetManagedUserPassword(
        useSupabase,
        snapshot,
        {
          userId: resetTarget.id,
          email: resetTarget.email,
          newPassword: resetNewPass,
          mode,
        },
        actorEmail,
      );
      if (!useSupabase) {
        onSnapshotChange(res.snapshot);
      }
      setResetTarget(null);
      setResetNewPass('');
      onNotify(res.message);
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : 'Erro ao resetar senha.');
    } finally {
      setResetSaving(false);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!deleteTarget) return;
    setDeletingUser(true);
    setUsersError('');
    try {
      const target = deleteTarget;
      const res = await deleteManagedUser(
        useSupabase,
        snapshot,
        { userId: target.id, email: target.email },
        actorEmail,
      );
      if (useSupabase) {
        setUsers((prev) => prev.filter((item) => item.id !== target.id));
      } else {
        onSnapshotChange(res.snapshot);
      }
      if (resetTarget?.id === target.id) {
        setResetTarget(null);
        setResetNewPass('');
      }
      setDeleteTarget(null);
      onNotify(res.message);
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : 'Erro ao excluir conta.');
      setDeleteTarget(null);
    } finally {
      setDeletingUser(false);
    }
  };

  const handleAssignNewPerson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCarneId || !newPessoaNome.trim()) return;
    setSavingPessoa(true);
    try {
      const numericVal = Number(newPessoaValor.replace(',', '.'));
      const next = await updateCarne(
        useSupabase,
        snapshot,
        selectedCarneId,
        {
          contribuinteNome: newPessoaNome.trim(),
          telefone: newPessoaTel.trim(),
          valorSugerido: Number.isFinite(numericVal) && numericVal > 0 ? numericVal : null,
          dataEntrega: newPessoaEntrega || todayISO(),
          statusManual: '',
        },
        actorEmail,
      );
      onSnapshotChange(next);
      setNewPessoaNome('');
      setNewPessoaTel('');
      onNotify('Novo contribuinte adicionado ao carnê.');
    } finally {
      setSavingPessoa(false);
    }
  };

  const startEditCarneRow = (c: Carne) => {
    setEditingCarneId(c.id);
    setEditNome(c.contribuinteNome);
    setEditTel(c.telefone);
    setEditValor(c.valorSugerido !== null ? String(c.valorSugerido) : '');
    setEditStatus(c.statusManual);
  };

  const saveEditCarneRow = async (c: Carne) => {
    setSavingPessoa(true);
    try {
      const parsedVal = Number(editValor.replace(',', '.'));
      const next = await updateCarne(
        useSupabase,
        snapshot,
        c.id,
        {
          contribuinteNome: editNome.trim(),
          telefone: editTel.trim(),
          valorSugerido: editValor.trim() && Number.isFinite(parsedVal) ? parsedVal : null,
          statusManual: editStatus,
        },
        actorEmail,
      );
      onSnapshotChange(next);
      setEditingCarneId(null);
      onNotify(`Carnê ${formatCarneNumber(c.numero)} atualizado.`);
    } finally {
      setSavingPessoa(false);
    }
  };

  const handleExpandCarnes = async () => {
    const qty = Number(expandQtd);
    if (!Number.isFinite(qty) || qty <= 0) return;
    setSavingPessoa(true);
    try {
      const next = await addExtraCarnesBatch(useSupabase, snapshot, qty, actorEmail);
      onSnapshotChange(next);
      onNotify(`Adicionados +${qty} novos carnês ao talão.`);
    } finally {
      setSavingPessoa(false);
    }
  };

  const handleSaveSiteConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSite(true);
    try {
      const patch: Partial<Campanha> = {
        paroquiaNome: paroquiaNome.trim() || 'Santuário Senhor do Bonfim',
        subtituloLocal: subtituloLocal.trim() || 'Alto do Cruzeiro - Feira - BA',
        sloganCampanha: sloganCampanha.trim(),
        nome: campanhaNome.trim() || 'Campanha para Energia Solar e Refrigeração',
        superadminEmail: superadminEmail.trim().toLowerCase(),
        permitirLoginGoogle,
        metaValor: Number(metaValor) > 0 ? Number(metaValor) : campanha.metaValor,
        diasAlertaAtraso:
          Number(diasAlerta) > 0 ? Number(diasAlerta) : campanha.diasAlertaAtraso,
        chavePixOficial: chavePix.trim(),
        painelPublicoAtivo: painelPublico,
      };
      const next = await updateCampanhaConfig(useSupabase, snapshot, patch, actorEmail);
      onSnapshotChange(next);
      onNotify('Todas as configurações do Santuário e do site foram salvas.');
    } finally {
      setSavingSite(false);
    }
  };

  const carnesFiltrados = useMemo(() => {
    const q = buscaPessoa.trim().toLowerCase();
    return carnes.filter((c) => {
      if (!q) return Boolean(c.contribuinteNome.trim());
      return (
        formatCarneNumber(c.numero).includes(q) ||
        c.contribuinteNome.toLowerCase().includes(q) ||
        c.telefone.toLowerCase().includes(q)
      );
    });
  }, [carnes, buscaPessoa]);

  return (
    <div className="space-y-6">
      {/* Cabeçalho Superadmin */}
      <section className="overflow-hidden rounded-2xl border border-[#eadfd3] bg-white">
        <div className="h-1.5 w-full bg-[#f2cb16]" />
        <div className="flex flex-col gap-4 bg-[#9e321c] px-6 py-5 text-white md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <img
              src="/logo-santuario.png"
              alt="Brasão Santuário Senhor do Bonfim"
              className="hidden h-16 w-14 shrink-0 rounded-xl bg-white p-1 object-contain ring-2 ring-[#f2cb16] shadow-sm sm:block"
            />
            <div>
              <div className="flex items-center gap-2 text-[#f2cb16]">
                <ShieldCheck className="h-5 w-5" />
                <span className="text-xs font-bold tracking-wider uppercase">
                  Painel do Administrador
                </span>
              </div>
              <h1 className="font-display mt-1 text-2xl font-bold">
                Controle Total — {campanha.paroquiaNome}
              </h1>
              <p className="mt-0.5 text-xs text-amber-100">
                Autorize contas Google, gerencie usuários e senhas, cadastre e edite pessoas nos
                carnês e controle todas as opções do site.
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-white/20 bg-[#742010] px-4 py-2.5 text-xs">
            <div className="text-amber-200">E-mail Administrador (Superadmin):</div>
            <div className="mt-0.5 font-semibold text-[#f2cb16]">
              {campanha.superadminEmail || 'Ainda não definido (defina em Opções do Site)'}
            </div>
          </div>
        </div>

        {/* Sub-abas */}
        <div className="flex flex-wrap gap-2 border-t border-[#eadfd3] bg-[#faf6f0] px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setSubTab('usuarios')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              subTab === 'usuarios'
                ? 'bg-[#9e321c] text-white'
                : 'border border-[#d6c5b3] bg-white text-[#2b1410] hover:bg-[#fdf6dc]'
            }`}
          >
            <Users className="h-4 w-4" />
            Usuários e Senhas
          </button>

          <button
            type="button"
            onClick={() => setSubTab('pessoas')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              subTab === 'pessoas'
                ? 'bg-[#9e321c] text-white'
                : 'border border-[#d6c5b3] bg-white text-[#2b1410] hover:bg-[#fdf6dc]'
            }`}
          >
            <Edit3 className="h-4 w-4" />
            Adicionar e Editar Pessoas no Carnê
          </button>

          <button
            type="button"
            onClick={() => setSubTab('site')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              subTab === 'site'
                ? 'bg-[#9e321c] text-white'
                : 'border border-[#d6c5b3] bg-white text-[#2b1410] hover:bg-[#fdf6dc]'
            }`}
          >
            <Settings className="h-4 w-4" />
            Todas as Opções do Site
          </button>

          <button
            type="button"
            onClick={() => setSubTab('banco')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              subTab === 'banco'
                ? 'bg-[#9e321c] text-white'
                : 'border border-[#d6c5b3] bg-white text-[#2b1410] hover:bg-[#fdf6dc]'
            }`}
          >
            <Database className="h-4 w-4" />
            Consumo do Banco & Dados
          </button>
        </div>
      </section>

      {!campanha.superadminEmail && (
        <div className="rounded-xl border border-amber-300 bg-[#fdf6dc] p-4 text-xs text-[#742010]">
          <strong>Atenção:</strong> Nenhum e-mail oficial de Superadmin foi gravado ainda. Vá na aba{' '}
          <strong>Todas as Opções do Site</strong> logo acima e salve o seu e-mail Gmail para
          trancar os acessos administrativos na nuvem.
        </div>
      )}

      {/* SUB-ABA 1: USUÁRIOS E SENHAS */}
      {subTab === 'usuarios' && (
        <div className="space-y-6">
          {pendingUsers.length > 0 && (
            <div className="rounded-xl border border-amber-400 bg-[#fdf6dc] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#742010]">
                  <UserCheck className="h-5 w-5 text-[#9e321c]" />
                  Contas Google / Acessos Aguardando Sua Autorização ({pendingUsers.length})
                </div>
                <span className="rounded-full bg-[#9e321c] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  Ação necessária do Administrador
                </span>
              </div>
              <p className="text-xs text-[#6b4c43]">
                Novos usuários que entraram com Google ficam bloqueados até você autorizar o acesso
                aqui:
              </p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {pendingUsers.map((u) => (
                  <div
                    key={u.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[#d6942a]/50 bg-white p-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#2b1410]">
                        {u.nome || u.email.split('@')[0]}
                      </div>
                      <div className="truncate text-xs text-[#6b4c43]">{u.email}</div>
                      <span className="mt-1 inline-block rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-900">
                        Via {u.provider === 'google' ? 'Google' : 'E-mail'} · Pendente
                      </span>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleApproveUser(u, 'operador')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Autorizar (Operador)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApproveUser(u, 'leitor')}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#d6c5b3] bg-[#faf6f0] px-2.5 py-1.5 text-xs font-semibold text-[#742010] hover:bg-amber-50"
                      >
                        Só Leitor
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(u)}
                        title="Excluir conta"
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Excluir
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Criar novo usuário */}
          <form
            onSubmit={handleCreateUser}
            className="space-y-4 rounded-xl border border-[#eadfd3] bg-white p-5 lg:col-span-5"
          >
            <div className="flex items-center gap-2 text-base font-semibold text-[#742010]">
              <UserPlus className="h-5 w-5 text-[#9e321c]" />
              Criar Novo Usuário
            </div>
            <p className="text-xs text-[#6b4c43]">
              Crie contas com e-mail e senha para colaboradores que não queiram usar conta Google,
              ou defina permissões de quem entra com Google.
            </p>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#2b1410]">Nome completo</label>
              <input
                type="text"
                required
                value={newUserNome}
                onChange={(e) => setNewUserNome(e.target.value)}
                placeholder="Ex: Maria da Secretaria"
                className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#2b1410]">E-mail</label>
              <input
                type="email"
                required
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                placeholder="colaborador@gmail.com"
                className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                  Senha inicial
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  placeholder="Mín. 6 dígitos"
                  className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#2b1410]">Perfil</label>
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                  className="w-full rounded-lg border border-[#d6c5b3] bg-white px-2.5 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                >
                  <option value="operador">Operador (Edita tudo)</option>
                  <option value="leitor">Leitor (Só consulta)</option>
                  <option value="superadmin">Superadmin (Total)</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={creatingUser}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#9e321c] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" />
              {creatingUser ? 'Criando...' : 'Cadastrar Usuário'}
            </button>
          </form>

          {/* Lista de usuários + Resetar senha */}
          <div className="space-y-4 rounded-xl border border-[#eadfd3] bg-white p-5 lg:col-span-7">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-base font-semibold text-[#742010]">
                <Users className="h-5 w-5 text-[#9e321c]" />
                Usuários e Permissões ({users.length})
              </div>
              {useSupabase && (
                <button
                  type="button"
                  onClick={reloadUsers}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#d6c5b3] px-2.5 py-1.5 text-xs font-medium text-[#2b1410] hover:bg-[#faf6f0]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${usersLoading ? 'animate-spin' : ''}`} />
                  Atualizar
                </button>
              )}
            </div>

            {usersError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {usersError}
              </div>
            )}

            {resetTarget && (
              <div className="rounded-xl border border-[#d6942a] bg-[#fdf6dc] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#742010]">
                    <KeyRound className="h-4 w-4 text-[#9e321c]" />
                    Resetar senha de: {resetTarget.email}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setResetTarget(null);
                      setResetNewPass('');
                    }}
                    className="rounded p-1 text-[#6b4c43] hover:bg-amber-200/50"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="password"
                    minLength={6}
                    value={resetNewPass}
                    onChange={(e) => setResetNewPass(e.target.value)}
                    placeholder="Digite a nova senha (mín. 6 caracteres)"
                    className="flex-1 rounded-lg border border-[#d6c5b3] bg-white px-3 py-1.5 text-sm focus:border-[#9e321c] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={resetSaving || resetNewPass.trim().length < 6}
                    onClick={() => handleConfirmResetPassword('direct')}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#9e321c] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Definir nova senha
                  </button>
                  <button
                    type="button"
                    disabled={resetSaving}
                    onClick={() => handleConfirmResetPassword('email_link')}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#d6942a] bg-white px-3 py-1.5 text-xs font-semibold text-[#742010] hover:bg-amber-50 disabled:opacity-50"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Enviar link por e-mail
                  </button>
                </div>
              </div>
            )}

            {/* Cartões Responsivos de Usuários (<1024px) */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
              {users.length === 0 ? (
                <div className="col-span-full rounded-xl border border-[#eadfd3] bg-[#faf6f0]/50 px-3 py-6 text-center text-xs text-[#6b4c43]">
                  Nenhum usuário listado ainda. Cadastre um usuário ao lado ou entre com Google.
                </div>
              ) : (
                users.map((u) => {
                  const isSelf =
                    u.id === currentUserId ||
                    u.email.toLowerCase() === actorEmail.toLowerCase();
                  return (
                    <div
                      key={`card-user-${u.id}`}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-[#eadfd3] bg-[#faf6f0]/40 p-3.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[#2b1410]">
                            {u.nome || u.email.split('@')[0]}
                          </div>
                          <div className="truncate text-[11px] text-[#6b4c43]">{u.email}</div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            u.ativo
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-rose-100 text-rose-900'
                          }`}
                        >
                          {u.ativo ? 'Ativo' : 'Bloqueado'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            u.provider === 'google'
                              ? 'bg-sky-100 text-sky-900'
                              : 'bg-[#fdf6dc] text-[#742010]'
                          }`}
                        >
                          {u.provider === 'google' ? 'Google' : 'E-mail/Senha'}
                        </span>
                        <select
                          value={u.role}
                          disabled={isSelf && u.role === 'superadmin'}
                          onChange={(e) =>
                            handleChangeUserRole(u, e.target.value as UserRole)
                          }
                          aria-label={`Perfil de ${u.email}`}
                          className="rounded border border-[#d6c5b3] bg-white px-2 py-1 text-xs font-medium text-[#2b1410] disabled:bg-slate-100"
                        >
                          <option value="superadmin">Superadmin</option>
                          <option value="operador">Operador</option>
                          <option value="leitor">Leitor</option>
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-[#eadfd3] pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(u);
                            setResetNewPass('');
                          }}
                          className="inline-flex items-center gap-1 rounded border border-[#d6c5b3] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#742010] hover:bg-[#fdf6dc]"
                        >
                          <KeyRound className="h-3 w-3" />
                          Resetar senha
                        </button>
                        {!isSelf && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleUserActive(u)}
                              className={`inline-flex items-center gap-1 rounded px-2.5 py-1.5 text-[11px] font-medium ${
                                u.ativo
                                  ? 'border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                                  : 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              }`}
                            >
                              {u.ativo ? (
                                <>
                                  <UserX className="h-3 w-3" />
                                  Bloquear
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3 w-3" />
                                  Ativar
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(u)}
                              className="inline-flex items-center gap-1 rounded border border-rose-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-rose-800 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3 w-3" />
                              Excluir
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#eadfd3] bg-[#faf6f0] text-[#6b4c43]">
                    <th className="px-3 py-2 font-semibold">Usuário</th>
                    <th className="px-3 py-2 font-semibold">Login</th>
                    <th className="px-3 py-2 font-semibold">Perfil</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 text-right font-semibold">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1e7dc]">
                  {users.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-[#6b4c43]">
                        Nenhum usuário listado ainda. Cadastre um usuário ao lado ou entre com
                        Google.
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => {
                      const isSelf =
                        u.id === currentUserId ||
                        u.email.toLowerCase() === actorEmail.toLowerCase();
                      return (
                        <tr key={u.id} className="hover:bg-[#faf6f0]/60">
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-[#2b1410]">
                              {u.nome || u.email.split('@')[0]}
                            </div>
                            <div className="text-[11px] text-[#6b4c43]">{u.email}</div>
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                u.provider === 'google'
                                  ? 'bg-sky-100 text-sky-900'
                                  : 'bg-[#fdf6dc] text-[#742010]'
                              }`}
                            >
                              {u.provider === 'google' ? 'Google' : 'E-mail/Senha'}
                            </span>
                          </td>
                          <td className="px-3 py-2.5">
                            <select
                              value={u.role}
                              disabled={isSelf && u.role === 'superadmin'}
                              onChange={(e) =>
                                handleChangeUserRole(u, e.target.value as UserRole)
                              }
                              className="rounded border border-[#d6c5b3] bg-white px-2 py-1 text-xs font-medium text-[#2b1410] disabled:bg-slate-100"
                            >
                              <option value="superadmin">Superadmin</option>
                              <option value="operador">Operador</option>
                              <option value="leitor">Leitor</option>
                            </select>
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                u.ativo
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : 'bg-rose-100 text-rose-900'
                              }`}
                            >
                              {u.ativo ? 'Ativo' : 'Bloqueado'}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                title="Resetar senha"
                                onClick={() => {
                                  setResetTarget(u);
                                  setResetNewPass('');
                                }}
                                className="inline-flex items-center gap-1 rounded border border-[#d6c5b3] bg-white px-2 py-1 text-[11px] font-medium text-[#742010] hover:bg-[#fdf6dc]"
                              >
                                <KeyRound className="h-3 w-3" />
                                Senha
                              </button>
                              {!isSelf && (
                                <>
                                  <button
                                    type="button"
                                    title={u.ativo ? 'Bloquear acesso' : 'Reativar acesso'}
                                    onClick={() => handleToggleUserActive(u)}
                                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium ${
                                      u.ativo
                                        ? 'border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                                        : 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                    }`}
                                  >
                                    {u.ativo ? (
                                      <>
                                        <UserX className="h-3 w-3" />
                                        Bloquear
                                      </>
                                    ) : (
                                      <>
                                        <UserCheck className="h-3 w-3" />
                                        Ativar
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    title="Excluir conta permanentemente"
                                    onClick={() => setDeleteTarget(u)}
                                    className="inline-flex items-center gap-1 rounded border border-rose-300 bg-white px-2 py-1 text-[11px] font-medium text-rose-800 hover:bg-rose-50"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    Excluir
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* SUB-ABA 2: ADICIONAR NOVAS PESSOAS NO CARNÊ & EDITAR NOMES */}
      {subTab === 'pessoas' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Adicionar pessoa a um carnê + expandir talão */}
          <div className="space-y-4 lg:col-span-5">
            <form
              onSubmit={handleAssignNewPerson}
              className="space-y-3.5 rounded-xl border border-[#eadfd3] bg-white p-5"
            >
              <div className="flex items-center gap-2 text-base font-semibold text-[#742010]">
                <Plus className="h-5 w-5 text-[#9e321c]" />
                Adicionar Nova Pessoa no Carnê
              </div>
              <p className="text-xs text-[#6b4c43]">
                {carnesDisponiveis.length} carnê(s) disponíveis no momento (de {carnes.length}).
              </p>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                  Número do Carnê Disponível
                </label>
                <select
                  value={selectedCarneId}
                  onChange={(e) => setSelectedCarneId(e.target.value)}
                  disabled={carnesDisponiveis.length === 0}
                  className="w-full rounded-lg border border-[#d6c5b3] bg-white px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                >
                  {carnesDisponiveis.length === 0 ? (
                    <option value="">Todos os carnês já estão ocupados</option>
                  ) : (
                    carnesDisponiveis.map((c) => (
                      <option key={c.id} value={c.id}>
                        Carnê Nº {formatCarneNumber(c.numero)} (Disponível)
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                  Nome completo da pessoa / família
                </label>
                <input
                  type="text"
                  required
                  value={newPessoaNome}
                  onChange={(e) => setNewPessoaNome(e.target.value)}
                  placeholder="Ex: Maria das Graças Oliveira"
                  className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                    WhatsApp / Telefone
                  </label>
                  <input
                    type="text"
                    value={newPessoaTel}
                    onChange={(e) => setNewPessoaTel(e.target.value)}
                    placeholder="(75) 99999-0000"
                    className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                    Data de entrega
                  </label>
                  <input
                    type="date"
                    value={newPessoaEntrega}
                    onChange={(e) => setNewPessoaEntrega(e.target.value)}
                    className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                  Valor mensal escolhido (R$)
                </label>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {FAIXAS_SUGERIDAS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setNewPessoaValor(String(v))}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                        newPessoaValor === String(v)
                          ? 'bg-[#9e321c] text-white'
                          : 'border border-[#d6c5b3] bg-[#faf6f0] text-[#742010]'
                      }`}
                    >
                      R$ {v}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={newPessoaValor}
                  onChange={(e) => setNewPessoaValor(e.target.value)}
                  className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={savingPessoa || carnesDisponiveis.length === 0}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#9e321c] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {savingPessoa ? 'Salvando...' : 'Adicionar Pessoa ao Carnê'}
              </button>
            </form>

            {/* Expandir número total de carnês */}
            <div className="rounded-xl border border-[#eadfd3] bg-white p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#742010]">
                Expandir Quantidade de Carnês do Talão
              </h3>
              <p className="text-xs text-[#6b4c43]">
                Atualmente o sistema possui <strong>{carnes.length}</strong> carnês numerados. Caso
                precise de mais integrantes além de {carnes.length}, gere novos números aqui:
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={expandQtd}
                  onChange={(e) => setExpandQtd(e.target.value)}
                  className="w-24 rounded-lg border border-[#d6c5b3] px-3 py-1.5 text-sm"
                />
                <button
                  type="button"
                  disabled={savingPessoa}
                  onClick={handleExpandCarnes}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6942a] bg-[#fdf6dc] px-3 py-1.5 text-xs font-semibold text-[#742010] hover:bg-amber-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar ao talão
                </button>
              </div>
            </div>
          </div>

          {/* Lista para editar rapidamente o nome das pessoas do carnê */}
          <div className="rounded-xl border border-[#eadfd3] bg-white p-5 lg:col-span-7 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#742010]">
                  Editar Nomes e Dados das Pessoas no Carnê
                </h2>
                <p className="text-xs text-[#6b4c43]">
                  Mostrando carnês atribuídos (ou pesquise qualquer número 001..{carnes.length}).
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#6b4c43]" />
                <input
                  type="text"
                  value={buscaPessoa}
                  onChange={(e) => setBuscaPessoa(e.target.value)}
                  placeholder="Buscar nº ou nome..."
                  className="w-full rounded-lg border border-[#d6c5b3] py-1.5 pr-3 pl-9 text-xs focus:border-[#9e321c] focus:outline-none"
                />
              </div>
            </div>

            {/* Cartões Responsivos Pessoas no Carnê (<1024px) */}
            <div className="max-h-[520px] space-y-2.5 overflow-y-auto lg:hidden">
              {carnesFiltrados.length === 0 ? (
                <div className="rounded-lg border border-[#eadfd3] bg-[#faf6f0]/50 px-4 py-8 text-center text-xs text-[#6b4c43]">
                  Nenhuma pessoa encontrada para este filtro. Adicione uma nova pessoa ao lado ou
                  digite o número do carnê na busca.
                </div>
              ) : (
                carnesFiltrados.map((c) => {
                  const isEditing = editingCarneId === c.id;
                  return (
                    <div
                      key={`card-pessoa-${c.id}`}
                      className="rounded-xl border border-[#eadfd3] bg-[#faf6f0]/40 p-3 text-xs space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[#9e321c]">
                          Carnê {formatCarneNumber(c.numero)}
                        </span>
                        {!isEditing && (
                          <span className="tabular-nums font-semibold text-[#742010]">
                            {c.valorSugerido !== null ? `R$ ${c.valorSugerido.toFixed(0)}` : '—'}
                          </span>
                        )}
                      </div>

                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={editNome}
                            onChange={(e) => setEditNome(e.target.value)}
                            className="w-full rounded border border-[#9e321c] bg-white px-2.5 py-1.5 text-xs"
                            placeholder="Nome completo"
                          />
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <input
                              type="text"
                              value={editTel}
                              onChange={(e) => setEditTel(e.target.value)}
                              placeholder="Telefone"
                              className="w-full rounded border border-[#d6c5b3] bg-white px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="number"
                              value={editValor}
                              onChange={(e) => setEditValor(e.target.value)}
                              placeholder="Mensal (R$)"
                              className="w-full rounded border border-[#d6c5b3] bg-white px-2.5 py-1.5 text-xs"
                            />
                            <select
                              value={editStatus}
                              onChange={(e) => setEditStatus(e.target.value)}
                              className="w-full rounded border border-[#d6c5b3] bg-white px-2 py-1.5 text-xs"
                            >
                              <option value="">Ativo (padrão)</option>
                              <option value="Devolvido">Devolvido</option>
                              <option value="Desistência">Desistência</option>
                              <option value="Cancelado">Cancelado</option>
                            </select>
                          </div>
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingCarneId(null)}
                              className="rounded border border-[#d6c5b3] bg-white px-3 py-1 text-xs"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={savingPessoa}
                              onClick={() => saveEditCarneRow(c)}
                              className="inline-flex items-center gap-1 rounded bg-[#9e321c] px-3 py-1 text-xs font-semibold text-white hover:bg-[#742010]"
                            >
                              <Save className="h-3 w-3" />
                              Salvar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-[#2b1410]">
                              {c.contribuinteNome || '(Disponível)'}
                            </div>
                            <div className="text-[11px] text-[#6b4c43]">{c.telefone || 'Sem telefone'}</div>
                            {c.statusManual && (
                              <span className="text-[10px] font-semibold text-amber-800">
                                Status: {c.statusManual}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => startEditCarneRow(c)}
                            className="inline-flex shrink-0 items-center gap-1 rounded border border-[#d6c5b3] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#742010] hover:bg-[#fdf6dc]"
                          >
                            <Edit3 className="h-3 w-3" />
                            Editar
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="hidden max-h-[520px] overflow-y-auto overflow-x-auto rounded-lg border border-[#eadfd3] lg:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-[#faf6f0] border-b border-[#eadfd3] text-[#6b4c43]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Carnê</th>
                    <th className="px-3 py-2 font-semibold">Nome da Pessoa</th>
                    <th className="px-3 py-2 font-semibold">Telefone</th>
                    <th className="px-3 py-2 font-semibold">Valor</th>
                    <th className="px-3 py-2 text-right font-semibold">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1e7dc]">
                  {carnesFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[#6b4c43]">
                        Nenhuma pessoa encontrada para este filtro. Adicione uma nova pessoa ao
                        lado ou digite o número do carnê na busca.
                      </td>
                    </tr>
                  ) : (
                    carnesFiltrados.map((c) => {
                      const isEditing = editingCarneId === c.id;
                      return (
                        <tr key={c.id} className="hover:bg-[#faf6f0]/70">
                          <td className="px-3 py-2 font-mono font-bold text-[#9e321c]">
                            {formatCarneNumber(c.numero)}
                          </td>
                          <td className="px-3 py-2">
                            {isEditing ? (
                              <div className="space-y-1">
                                <input
                                  type="text"
                                  value={editNome}
                                  onChange={(e) => setEditNome(e.target.value)}
                                  className="w-full rounded border border-[#9e321c] px-2 py-1 text-xs"
                                  placeholder="Nome completo"
                                />
                                <select
                                  value={editStatus}
                                  onChange={(e) => setEditStatus(e.target.value)}
                                  className="w-full rounded border border-[#d6c5b3] bg-white px-2 py-1 text-[11px]"
                                >
                                  <option value="">Ativo (padrão)</option>
                                  <option value="Devolvido">Devolvido</option>
                                  <option value="Desistência">Desistência</option>
                                  <option value="Cancelado">Cancelado</option>
                                </select>
                              </div>
                            ) : (
                              <div>
                                <div className="font-medium text-[#2b1410]">
                                  {c.contribuinteNome || '(Disponível)'}
                                </div>
                                {c.statusManual && (
                                  <span className="text-[10px] font-semibold text-amber-800">
                                    Status: {c.statusManual}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editTel}
                                onChange={(e) => setEditTel(e.target.value)}
                                className="w-32 rounded border border-[#d6c5b3] px-2 py-1 text-xs"
                              />
                            ) : (
                              c.telefone || '—'
                            )}
                          </td>
                          <td className="px-3 py-2 tabular-nums">
                            {isEditing ? (
                              <input
                                type="number"
                                value={editValor}
                                onChange={(e) => setEditValor(e.target.value)}
                                className="w-20 rounded border border-[#d6c5b3] px-2 py-1 text-xs"
                              />
                            ) : c.valorSugerido !== null ? (
                              `R$ ${c.valorSugerido.toFixed(0)}`
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {isEditing ? (
                              <div className="inline-flex gap-1">
                                <button
                                  type="button"
                                  disabled={savingPessoa}
                                  onClick={() => saveEditCarneRow(c)}
                                  className="inline-flex items-center gap-1 rounded bg-[#9e321c] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#742010]"
                                >
                                  <Save className="h-3 w-3" />
                                  Salvar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCarneId(null)}
                                  className="rounded border border-[#d6c5b3] px-2 py-1 text-[11px]"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => startEditCarneRow(c)}
                                className="inline-flex items-center gap-1 rounded border border-[#d6c5b3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#742010] hover:bg-[#fdf6dc]"
                              >
                                <Edit3 className="h-3 w-3" />
                                Editar nome
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-ABA 3: TODAS AS OPÇÕES DO SITE */}
      {subTab === 'site' && (
        <form
          onSubmit={handleSaveSiteConfig}
          className="rounded-xl border border-[#eadfd3] bg-white p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-[#eadfd3] pb-3">
            <div>
              <h2 className="text-base font-semibold text-[#742010]">
                Configurações Gerais do Site e Autenticação
              </h2>
              <p className="text-xs text-[#6b4c43]">
                Todas as alterações refletem no cabeçalho, tela de login, exportações e painel
                público.
              </p>
            </div>
            <button
              type="submit"
              disabled={savingSite}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#9e321c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {savingSite ? 'Salvando...' : 'Salvar Todas as Opções'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                Nome da Instituição / Santuário
              </label>
              <input
                type="text"
                value={paroquiaNome}
                onChange={(e) => setParoquiaNome(e.target.value)}
                className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                Subtítulo / Localidade
              </label>
              <input
                type="text"
                value={subtituloLocal}
                onChange={(e) => setSubtituloLocal(e.target.value)}
                className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                Nome da Campanha
              </label>
              <input
                type="text"
                value={campanhaNome}
                onChange={(e) => setCampanhaNome(e.target.value)}
                className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                Slogan / Frase do Carnê
              </label>
              <input
                type="text"
                value={sloganCampanha}
                onChange={(e) => setSloganCampanha(e.target.value)}
                className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                E-mail do Superadministrador (Google ou E-mail)
              </label>
              <input
                type="email"
                value={superadminEmail}
                onChange={(e) => setSuperadminEmail(e.target.value)}
                placeholder="seu-email@gmail.com"
                className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                Chave Pix Oficial do Santuário
              </label>
              <input
                type="text"
                value={chavePix}
                onChange={(e) => setChavePix(e.target.value)}
                placeholder="CNPJ, telefone ou e-mail Pix"
                className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                Meta da Campanha (R$)
              </label>
              <input
                type="number"
                min={1000}
                step="100"
                value={metaValor}
                onChange={(e) => setMetaValor(e.target.value)}
                className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                Dias sem pagar para considerar Atrasado
              </label>
              <input
                type="number"
                min={10}
                max={90}
                value={diasAlerta}
                onChange={(e) => setDiasAlerta(e.target.value)}
                className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 pt-2 md:grid-cols-2">
            <label className="flex items-start gap-2.5 rounded-xl border border-[#eadfd3] bg-[#faf6f0] p-3.5 text-xs text-[#2b1410]">
              <input
                type="checkbox"
                checked={permitirLoginGoogle}
                onChange={(e) => setPermitirLoginGoogle(e.target.checked)}
                className="mt-0.5 rounded border-[#d6c5b3] text-[#9e321c]"
              />
              <span>
                <strong>Login com Conta Google habilitado</strong>
                <span className="block text-[#6b4c43]">
                  Exibe o botão Entrar com Google e permite que novos colaboradores acessem com
                  suas contas Google.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 rounded-xl border border-[#eadfd3] bg-[#faf6f0] p-3.5 text-xs text-[#2b1410]">
              <input
                type="checkbox"
                checked={painelPublico}
                onChange={(e) => setPainelPublico(e.target.checked)}
                className="mt-0.5 rounded border-[#d6c5b3] text-[#9e321c]"
              />
              <span>
                <strong>Painel Público de Transparência ativo</strong>
                <span className="block text-[#6b4c43]">
                  Exibe o termômetro e a prestação de contas agregada (sem nomes) para os fiéis.
                </span>
              </span>
            </label>
          </div>
        </form>
      )}

      {/* SUB-ABA 4: CONSUMO DO BANCO DE DADOS E ARMAZENAMENTO */}
      {subTab === 'banco' && (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 rounded-xl border border-[#eadfd3] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-[#742010]">
                <HardDrive className="h-5 w-5 text-[#9e321c]" />
                Capacidade e Consumo do Banco de Dados
              </h2>
              <p className="mt-0.5 text-xs text-[#6b4c43]">
                Acompanhe quanto espaço já foi utilizado, quanto ainda está livre e exatamente quais
                tipos de dados estão consumindo recursos.
              </p>
            </div>
            <button
              type="button"
              disabled={dbUsageLoading}
              onClick={() => void reloadDbUsage()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#d6c5b3] bg-[#faf6f0] px-3.5 py-2 text-xs font-semibold text-[#742010] hover:bg-[#fdf6dc] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${dbUsageLoading ? 'animate-spin' : ''}`} />
              {dbUsageLoading ? 'Medindo...' : 'Atualizar medição'}
            </button>
          </div>

          {dbUsageError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              {dbUsageError}
            </div>
          )}

          {!dbUsage && dbUsageLoading ? (
            <div className="rounded-xl border border-[#eadfd3] bg-white p-8 text-center text-xs text-[#6b4c43]">
              Consultando tamanho real das tabelas, índices e comprovantes...
            </div>
          ) : (
            dbUsage && (
              <>
                {dbUsage.isLocalEstimate && (
                  <div className="rounded-xl border border-amber-300 bg-[#fdf6dc] px-4 py-3 text-xs text-[#742010]">
                    <strong>Estimativa em Modo Local:</strong> medindo o espaço salvo no armazenamento
                    deste navegador. Conectado ao Supabase, esta tela mostra o tamanho real em tempo
                    real do PostgreSQL e do Storage de imagens.
                  </div>
                )}

                {/* Barras de Porcentagem: Banco de Dados (500 MB) + Storage Imagens (1 GB) */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                  {/* Banco PostgreSQL */}
                  <div className="space-y-4 rounded-xl border border-[#eadfd3] bg-white p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold tracking-wide text-[#9e321c] uppercase">
                          {dbUsage.isLocalEstimate
                            ? 'Armazenamento Local'
                            : 'Banco de Dados PostgreSQL (Plano Free: 500 MB)'}
                        </span>
                        <h3 className="mt-0.5 text-lg font-bold text-[#2b1410] tabular-nums">
                          {dbUsage.database.percentUsed.toFixed(2).replace('.', ',')}% consumido
                        </h3>
                      </div>
                      <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900 tabular-nums">
                        {dbUsage.database.percentFree.toFixed(2).replace('.', ',')}% livre
                      </span>
                    </div>

                    {/* Barra dupla visual: Consumido vs Livre */}
                    <div>
                      <div className="flex h-6 w-full overflow-hidden rounded-full border border-[#eadfd3] bg-emerald-100">
                        <div
                          className="flex h-full items-center justify-center bg-[#9e321c] text-[10px] font-bold text-white transition-all duration-500"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(dbUsage.database.percentUsed > 0 ? 2 : 0, dbUsage.database.percentUsed),
                            )}%`,
                          }}
                          title={`Consumido: ${formatBytes(dbUsage.database.usedBytes)}`}
                        >
                          {dbUsage.database.percentUsed >= 10
                            ? `${dbUsage.database.percentUsed.toFixed(1).replace('.', ',')}%`
                            : ''}
                        </div>
                        <div className="flex flex-1 items-center justify-center text-[10px] font-bold text-emerald-900">
                          {dbUsage.database.percentFree >= 15
                            ? `${dbUsage.database.percentFree.toFixed(1).replace('.', ',')}% livre`
                            : ''}
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6b4c43]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm bg-[#9e321c]" />
                          Consumido:{' '}
                          <strong className="text-[#2b1410] tabular-nums">
                            {formatBytes(dbUsage.database.usedBytes)}
                          </strong>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
                          Livre:{' '}
                          <strong className="text-emerald-800 tabular-nums">
                            {formatBytes(dbUsage.database.freeBytes)}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 border-t border-[#f1e7dc] pt-3 text-xs sm:grid-cols-3">
                      <div className="rounded-lg bg-[#faf6f0] p-2.5">
                        <div className="text-[11px] text-[#6b4c43]">Já consumido</div>
                        <div className="mt-0.5 font-bold text-[#9e321c] tabular-nums">
                          {formatBytes(dbUsage.database.usedBytes)}
                        </div>
                      </div>
                      <div className="rounded-lg bg-emerald-50/70 p-2.5">
                        <div className="text-[11px] text-emerald-900">Ainda livre</div>
                        <div className="mt-0.5 font-bold text-emerald-800 tabular-nums">
                          {formatBytes(dbUsage.database.freeBytes)}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-50 p-2.5">
                        <div className="text-[11px] text-slate-600">Capacidade total</div>
                        <div className="mt-0.5 font-bold text-slate-800 tabular-nums">
                          {formatBytes(dbUsage.database.quotaBytes)}
                        </div>
                      </div>
                    </div>

                    {!dbUsage.isLocalEstimate && (
                      <p className="text-[11px] leading-relaxed text-[#6b4c43]">
                        Dos <strong>{formatBytes(dbUsage.database.usedBytes)}</strong> atuais no
                        PostgreSQL, <strong>{formatBytes(dbUsage.database.appTablesBytes)}</strong>{' '}
                        são tabelas e índices da campanha e{' '}
                        <strong>{formatBytes(dbUsage.database.systemOverheadBytes)}</strong> são a
                        estrutura inicial do Supabase (autenticação, Realtime e catálogos).
                      </p>
                    )}
                  </div>

                  {/* Storage de Imagens e Anexos */}
                  <div className="space-y-4 rounded-xl border border-[#eadfd3] bg-white p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold tracking-wide text-[#b54128] uppercase">
                          Arquivos, Imagens e PDFs (Plano Free: 1 GB)
                        </span>
                        <h3 className="mt-0.5 text-lg font-bold text-[#2b1410] tabular-nums">
                          {dbUsage.storage.percentUsed.toFixed(2).replace('.', ',')}% consumido
                        </h3>
                      </div>
                      <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900 tabular-nums">
                        {dbUsage.storage.percentFree.toFixed(2).replace('.', ',')}% livre
                      </span>
                    </div>

                    <div>
                      <div className="flex h-6 w-full overflow-hidden rounded-full border border-[#eadfd3] bg-emerald-100">
                        <div
                          className="flex h-full items-center justify-center bg-[#d6942a] text-[10px] font-bold text-[#2b1410] transition-all duration-500"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(dbUsage.storage.percentUsed > 0 ? 2 : 0, dbUsage.storage.percentUsed),
                            )}%`,
                          }}
                          title={`Arquivos: ${formatBytes(dbUsage.storage.usedBytes)}`}
                        >
                          {dbUsage.storage.percentUsed >= 10
                            ? `${dbUsage.storage.percentUsed.toFixed(1).replace('.', ',')}%`
                            : ''}
                        </div>
                        <div className="flex flex-1 items-center justify-center text-[10px] font-bold text-emerald-900">
                          {dbUsage.storage.percentFree >= 15
                            ? `${dbUsage.storage.percentFree.toFixed(1).replace('.', ',')}% livre`
                            : ''}
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6b4c43]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm bg-[#d6942a]" />
                          Consumido:{' '}
                          <strong className="text-[#2b1410] tabular-nums">
                            {formatBytes(dbUsage.storage.usedBytes)}
                          </strong>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
                          Livre:{' '}
                          <strong className="text-emerald-800 tabular-nums">
                            {formatBytes(dbUsage.storage.freeBytes)}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 border-t border-[#f1e7dc] pt-3 text-xs sm:grid-cols-3">
                      <div className="rounded-lg bg-[#faf6f0] p-2.5">
                        <div className="text-[11px] text-[#6b4c43]">Imagens ({dbUsage.storage.imageCount})</div>
                        <div className="mt-0.5 font-bold text-[#9e321c] tabular-nums">
                          {formatBytes(dbUsage.storage.imageBytes)}
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#faf6f0] p-2.5">
                        <div className="text-[11px] text-[#6b4c43]">
                          PDFs/Outros ({dbUsage.storage.pdfCount + dbUsage.storage.otherCount})
                        </div>
                        <div className="mt-0.5 font-bold text-[#742010] tabular-nums">
                          {formatBytes(dbUsage.storage.pdfBytes + dbUsage.storage.otherBytes)}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-50 p-2.5">
                        <div className="text-[11px] text-slate-600">Limite Storage</div>
                        <div className="mt-0.5 font-bold text-slate-800 tabular-nums">
                          {formatBytes(dbUsage.storage.quotaBytes)}
                        </div>
                      </div>
                    </div>

                    <p className="text-[11px] leading-relaxed text-[#6b4c43]">
                      Fotos e comprovantes enviados nos lançamentos ficam no bucket privado{' '}
                      <code>comprovantes</code> (cota separada dos 500 MB do banco de dados).
                    </p>
                  </div>
                </div>

                {/* Discriminação: Com o que os dados estão sendo consumidos */}
                <div className="space-y-4 rounded-xl border border-[#eadfd3] bg-white p-5">
                  {(() => {
                    const totalCombined = Math.max(
                      1,
                      dbUsage.database.usedBytes + dbUsage.storage.usedBytes,
                    );
                    const sortedBreakdown = [...dbUsage.breakdown].sort(
                      (a, b) => b.bytes - a.bytes,
                    );
                    const topUserGenerated = sortedBreakdown
                      .filter((b) => b.id !== 'system_base')
                      .sort((a, b) => b.bytes - a.bytes)[0];

                    const styleFor = (id: string) => {
                      switch (id) {
                        case 'images':
                          return {
                            icon: ImageIcon,
                            bar: 'bg-sky-600',
                            badge: 'bg-sky-50 text-sky-900',
                          };
                        case 'pdfs':
                          return {
                            icon: FileText,
                            bar: 'bg-amber-600',
                            badge: 'bg-amber-50 text-amber-900',
                          };
                        case 'text_data':
                          return {
                            icon: FileText,
                            bar: 'bg-[#9e321c]',
                            badge: 'bg-[#fdf6dc] text-[#742010]',
                          };
                        case 'numeric_struct':
                          return {
                            icon: Hash,
                            bar: 'bg-[#d6942a]',
                            badge: 'bg-amber-50 text-[#742010]',
                          };
                        case 'audit_logs':
                          return {
                            icon: History,
                            bar: 'bg-violet-600',
                            badge: 'bg-violet-50 text-violet-900',
                          };
                        case 'indexes_tuples':
                          return {
                            icon: Layers,
                            bar: 'bg-emerald-600',
                            badge: 'bg-emerald-50 text-emerald-900',
                          };
                        default:
                          return {
                            icon: Server,
                            bar: 'bg-slate-500',
                            badge: 'bg-slate-100 text-slate-700',
                          };
                      }
                    };

                    return (
                      <>
                        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                          <div>
                            <h3 className="text-base font-semibold text-[#742010]">
                              Discriminação do Consumo: com o que o espaço está sendo gasto
                            </h3>
                            <p className="text-xs text-[#6b4c43]">
                              Soma combinada atual: <strong>{formatBytes(totalCombined)}</strong>{' '}
                              (Banco de Dados + Storage de Arquivos)
                            </p>
                          </div>
                          {topUserGenerated && topUserGenerated.bytes > 0 && (
                            <span className="rounded-lg border border-[#d6942a]/40 bg-[#fdf6dc] px-3 py-1.5 text-xs font-medium text-[#742010]">
                              Maior consumo da operação:{' '}
                              <strong>{topUserGenerated.label}</strong> (
                              {formatBytes(topUserGenerated.bytes)})
                            </span>
                          )}
                        </div>

                        <div className="space-y-3">
                          {sortedBreakdown.map((item) => {
                            const pctOfTotal = (item.bytes / totalCombined) * 100;
                            const st = styleFor(item.id);
                            const IconComp = st.icon;
                            return (
                              <div
                                key={item.id}
                                className="rounded-xl border border-[#f1e7dc] bg-[#faf6f0]/50 p-3.5"
                              >
                                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                                  <div className="flex items-start gap-2.5">
                                    <div className={`rounded-lg p-2 ${st.badge}`}>
                                      <IconComp className="h-4 w-4" />
                                    </div>
                                    <div>
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-bold text-[#2b1410] sm:text-sm">
                                          {item.label}
                                        </span>
                                        <span
                                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${st.badge}`}
                                        >
                                          {item.location}
                                        </span>
                                      </div>
                                      <p className="mt-0.5 text-[11px] text-[#6b4c43]">
                                        {item.description}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="shrink-0 text-left sm:text-right">
                                    <div className="tabular-nums text-sm font-bold text-[#2b1410]">
                                      {formatBytes(item.bytes)}
                                    </div>
                                    <div className="tabular-nums text-[11px] text-[#6b4c43]">
                                      {pctOfTotal.toFixed(2).replace('.', ',')}% do total
                                      {item.count > 0 ? ` · ${item.count} itens` : ''}
                                    </div>
                                  </div>
                                </div>

                                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#eadfd3]">
                                  <div
                                    className={`h-full rounded-full transition-all duration-500 ${st.bar}`}
                                    style={{
                                      width: `${Math.min(
                                        100,
                                        Math.max(item.bytes > 0 ? 1.2 : 0, pctOfTotal),
                                      )}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* Detalhamento Tabela a Tabela */}
                <div className="space-y-3 rounded-xl border border-[#eadfd3] bg-white p-5">
                  <div>
                    <h3 className="text-base font-semibold text-[#742010]">
                      Consumo por Tabela do Sistema
                    </h3>
                    <p className="text-xs text-[#6b4c43]">
                      Medição individual de cada módulo (dados gravados + índices de pesquisa).
                    </p>
                  </div>

                  {/* Mobile / Tablet cards (<768px) */}
                  <div className="space-y-2.5 md:hidden">
                    {dbUsage.tables.map((t) => (
                      <div
                        key={`card-tbl-${t.tableName}`}
                        className="rounded-xl border border-[#eadfd3] bg-[#faf6f0]/50 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#2b1410]">{t.label}</span>
                          <span className="tabular-nums font-bold text-[#9e321c]">
                            {formatBytes(t.totalBytes)}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-[#6b4c43]">
                          <span>{t.rowCount} registro(s)</span>
                          <span>Dados: {formatBytes(t.dataBytes)}</span>
                          <span>Índices: {formatBytes(t.indexBytes)}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#eadfd3] bg-[#faf6f0] text-[#6b4c43]">
                          <th className="px-3 py-2 font-semibold">Módulo / Tabela</th>
                          <th className="px-3 py-2 text-right font-semibold">Registros</th>
                          <th className="px-3 py-2 text-right font-semibold">Dados</th>
                          <th className="px-3 py-2 text-right font-semibold">Índices</th>
                          <th className="px-3 py-2 text-right font-semibold">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f1e7dc] tabular-nums">
                        {dbUsage.tables.map((t) => (
                          <tr key={t.tableName} className="hover:bg-[#faf6f0]/60">
                            <td className="px-3 py-2.5">
                              <div className="font-semibold text-[#2b1410]">{t.label}</div>
                              <div className="font-mono text-[10px] text-[#6b4c43]">
                                {t.tableName}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-right">{t.rowCount}</td>
                            <td className="px-3 py-2.5 text-right">{formatBytes(t.dataBytes)}</td>
                            <td className="px-3 py-2.5 text-right">{formatBytes(t.indexBytes)}</td>
                            <td className="px-3 py-2.5 text-right font-bold text-[#9e321c]">
                              {formatBytes(t.totalBytes)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )
          )}
        </div>
      )}

      {/* Modal de Confirmação para Excluir Conta */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#eadfd3] bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-rose-800">
                  Excluir conta de usuário
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Esta ação remove o login e o acesso deste usuário permanentemente.
                </p>
              </div>
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs text-[#2b1410]">
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
                <div className="font-semibold text-rose-950">
                  {deleteTarget.nome || deleteTarget.email.split('@')[0]}
                </div>
                <div className="mt-0.5 text-rose-800">{deleteTarget.email}</div>
              </div>
              <p className="text-[#6b4c43]">
                Os lançamentos financeiros já registrados no caixa e nos carnês serão preservados
                normalmente no sistema.
              </p>
            </div>

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => void handleConfirmDeleteUser()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deletingUser ? 'Excluindo...' : 'Confirmar exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

