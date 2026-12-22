import { useMemo, useState } from 'react';
import { Lock, Search, ShieldCheck } from 'lucide-react';
import { AuditLog } from '../types/domain';
import { PageHeader } from './PageHeader';

interface LogsViewProps {
  auditLogs: AuditLog[];
}

function renderDiffPair(detalhes?: Record<string, unknown> | null) {
  if (!detalhes) return null;
  const anterior = detalhes.anterior as Record<string, unknown> | undefined;
  const novo = detalhes.novo as Record<string, unknown> | undefined;
  if (!anterior && !novo) return null;

  return (
    <div className="mt-2 grid grid-cols-1 gap-2 rounded-lg border border-[#eadfd3] bg-[#faf6f0] p-2.5 text-[11px] sm:grid-cols-2">
      <div>
        <div className="font-bold text-rose-800 uppercase">Anterior</div>
        <pre className="mt-0.5 whitespace-pre-wrap break-words font-mono text-[11px] text-[#4a2b24]">
          {anterior ? JSON.stringify(anterior, null, 2) : '—'}
        </pre>
      </div>
      <div>
        <div className="font-bold text-emerald-800 uppercase">Novo</div>
        <pre className="mt-0.5 whitespace-pre-wrap break-words font-mono text-[11px] text-[#2b1410]">
          {novo ? JSON.stringify(novo, null, 2) : '—'}
        </pre>
      </div>
    </div>
  );
}

export function LogsView({ auditLogs }: LogsViewProps) {
  const [busca, setBusca] = useState('');
  const [usuario, setUsuario] = useState('todos');
  const [acao, setAcao] = useState('todas');
  const [modulo, setModulo] = useState('todos');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const usuarios = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.actorEmail).filter(Boolean))).sort(),
    [auditLogs],
  );
  const acoes = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.acao).filter(Boolean))).sort(),
    [auditLogs],
  );
  const modulos = useMemo(
    () =>
      Array.from(
        new Set(auditLogs.map((l) => l.modulo || l.entidade).filter(Boolean)),
      ).sort(),
    [auditLogs],
  );

  const filtered = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return auditLogs.filter((l) => {
      if (usuario !== 'todos' && l.actorEmail !== usuario) return false;
      if (acao !== 'todas' && l.acao !== acao) return false;
      if (modulo !== 'todos' && (l.modulo || l.entidade) !== modulo) return false;
      const isoDay = l.createdAt.slice(0, 10);
      if (dataInicio && isoDay < dataInicio) return false;
      if (dataFim && isoDay > dataFim) return false;
      if (!q) return true;
      return (
        l.resumo.toLowerCase().includes(q) ||
        l.actorEmail.toLowerCase().includes(q) ||
        (l.actorNome ?? '').toLowerCase().includes(q) ||
        l.acao.toLowerCase().includes(q) ||
        (l.modulo || l.entidade).toLowerCase().includes(q)
      );
    });
  }, [auditLogs, busca, usuario, acao, modulo, dataInicio, dataFim]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Auditoria Imutável · Exclusivo Administrador"
        title="Logs de Auditoria"
        badge={
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
            <Lock className="h-3 w-3" />
            Somente leitura ({filtered.length})
          </span>
        }
        subtitle="Histórico permanente e protegido contra edição ou exclusão de todas as ações executadas no sistema."
      />

      {/* Filtros */}
      <section className="space-y-3 rounded-2xl border border-[#eadfd3] bg-white p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[#8a6d63]" />
          <input
            type="text"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por usuário, ação, módulo ou detalhe…"
            className="min-h-[42px] w-full rounded-lg border border-[#d6c5b3] py-2 pr-3 pl-9 text-sm focus:border-[#9e321c] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <select
            value={usuario}
            onChange={(e) => setUsuario(e.target.value)}
            aria-label="Filtrar por usuário"
            className="min-h-[40px] rounded-lg border border-[#d6c5b3] bg-white px-2.5 py-2 text-xs text-[#2b1410]"
          >
            <option value="todos">Todos os usuários</option>
            {usuarios.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          <select
            value={modulo}
            onChange={(e) => setModulo(e.target.value)}
            aria-label="Filtrar por módulo"
            className="min-h-[40px] rounded-lg border border-[#d6c5b3] bg-white px-2.5 py-2 text-xs text-[#2b1410]"
          >
            <option value="todos">Todos os módulos</option>
            {modulos.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            value={acao}
            onChange={(e) => setAcao(e.target.value)}
            aria-label="Filtrar por ação"
            className="min-h-[40px] rounded-lg border border-[#d6c5b3] bg-white px-2.5 py-2 text-xs text-[#2b1410]"
          >
            <option value="todas">Todas as ações</option>
            {acoes.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dataInicio}
            onChange={(e) => setDataInicio(e.target.value)}
            aria-label="Data inicial"
            className="min-h-[40px] rounded-lg border border-[#d6c5b3] px-2.5 py-2 text-xs text-[#2b1410]"
          />
          <input
            type="date"
            value={dataFim}
            onChange={(e) => setDataFim(e.target.value)}
            aria-label="Data final"
            className="min-h-[40px] rounded-lg border border-[#d6c5b3] px-2.5 py-2 text-xs text-[#2b1410]"
          />
        </div>
      </section>

      {/* Lista de Logs (somente leitura) */}
      <section className="rounded-2xl border border-[#eadfd3] bg-white p-4 sm:p-5">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-[#742010]">
          <ShieldCheck className="h-4 w-4 text-[#9e321c]" />
          Protegido por RLS e trigger PostgreSQL (sem opção de edição ou exclusão manual)
        </div>

        {filtered.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#d6c5b3] bg-[#faf6f0] p-8 text-center text-xs text-[#6b4c43]">
            Nenhum registro de auditoria encontrado para os filtros aplicados.
          </p>
        ) : (
          <div className="divide-y divide-[#f2eae0]">
            {filtered.map((log) => {
              const hasDiff = Boolean(
                log.detalhes && (log.detalhes.anterior || log.detalhes.novo),
              );
              const isOpen = expandedId === log.id;
              return (
                <div key={log.id} className="py-3 text-xs">
                  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-[#fdf6dc] border border-[#d6942a]/40 px-2 py-0.5 text-[11px] font-bold text-[#742010]">
                          {log.modulo || log.entidade}
                        </span>
                        <span className="rounded-md bg-[#f5efe6] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#4a2b24]">
                          {log.acao}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-[#2b1410]">
                        {log.resumo}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#6b4c43] break-all sm:break-normal">
                        Usuário:{' '}
                        <strong className="text-[#4a2b24]">
                          {log.actorNome ? `${log.actorNome} · ` : ''}
                          {log.actorEmail || 'Sistema'}
                        </strong>
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
                      <span className="tabular-nums text-[11px] font-medium text-[#8a6d63]">
                        {new Date(log.createdAt).toLocaleString('pt-BR')}
                      </span>
                      {hasDiff && (
                        <button
                          type="button"
                          onClick={() => setExpandedId(isOpen ? null : log.id)}
                          className="rounded-md border border-[#d6c5b3] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#742010] hover:bg-[#fdf6dc]"
                        >
                          {isOpen ? 'Ocultar detalhes' : 'Ver Anterior → Novo'}
                        </button>
                      )}
                    </div>
                  </div>
                  {isOpen && renderDiffPair(log.detalhes)}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
