import { useEffect, useRef, useState } from 'react';
import { Users, WifiOff } from 'lucide-react';
import { OnlinePresenceUser, UserRole } from '../types/domain';

interface OnlinePresenceWidgetProps {
  isSupabaseActive: boolean;
  realtimeLive: boolean;
  onlineUsers: OnlinePresenceUser[];
  variant: 'sidebar-expanded' | 'sidebar-collapsed' | 'mobile-topbar';
}

const ROLE_META: Record<UserRole, { label: string; badgeClass: string }> = {
  superadmin: {
    label: 'Admin',
    badgeClass: 'border-[#ecd596] bg-[#fdf6dc] text-[#9a5b08]',
  },
  operador: {
    label: 'Operador',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  leitor: {
    label: 'Leitor',
    badgeClass: 'border-[#d6c5b3] bg-[#f5efe6] text-[#6b4c43]',
  },
};

function getInitials(nome: string, email: string): string {
  const source = (nome || email || '?').trim();
  const clean = source.includes('@') ? source.split('@')[0] : source;
  const parts = clean
    .split(/[\s._-]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatTimeHHMM(iso: string): string {
  if (!iso) return 'agora';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'agora';
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function OnlinePresenceWidget({
  isSupabaseActive,
  realtimeLive,
  onlineUsers,
  variant,
}: OnlinePresenceWidgetProps) {
  const [hoverOpen, setHoverOpen] = useState(false);
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const closeTimerRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const open = hoverOpen || pinnedOpen;
  const count = Math.max(1, onlineUsers.length);

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const handleMouseEnter = () => {
    clearCloseTimer();
    setHoverOpen(true);
  };

  const handleMouseLeave = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setHoverOpen(false);
    }, 160);
  };

  useEffect(() => {
    return () => clearCloseTimer();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHoverOpen(false);
        setPinnedOpen(false);
      }
    };
    const onPointerOutside = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        e.target instanceof Node &&
        !containerRef.current.contains(e.target)
      ) {
        setHoverOpen(false);
        setPinnedOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerOutside);
    document.addEventListener('touchstart', onPointerOutside, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerOutside);
      document.removeEventListener('touchstart', onPointerOutside);
    };
  }, [open]);

  const statusText = isSupabaseActive
    ? realtimeLive
      ? `Tempo real · ${count} online`
      : 'Supabase conectado'
    : 'Modo local';

  const statusDotClass = isSupabaseActive
    ? realtimeLive
      ? 'bg-emerald-400 animate-pulse'
      : 'bg-emerald-400'
    : 'bg-[#f2cb16]';

  const popoverPositionClass =
    variant === 'sidebar-expanded'
      ? 'bottom-full left-0 mb-2.5 w-72 origin-bottom-left'
      : variant === 'sidebar-collapsed'
        ? 'bottom-0 left-full ml-3 w-72 origin-bottom-left'
        : 'top-full right-0 mt-2 w-72 max-w-[calc(100vw-5.25rem)] origin-top-right';

  const arrowClass =
    variant === 'sidebar-expanded'
      ? ' -bottom-1.5 left-5 border-b border-r'
      : variant === 'sidebar-collapsed'
        ? ' bottom-3 -left-1.5 border-b border-l'
        : ' -top-1.5 right-4 border-t border-l';

  return (
    <div
      ref={containerRef}
      className="relative"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {variant === 'sidebar-expanded' && (
        <button
          type="button"
          onClick={() => setPinnedOpen((v) => !v)}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={`${statusText}. Ver pessoas online agora`}
          className="flex min-h-[34px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left text-xs text-amber-100 transition-colors duration-150 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#f2cb16]"
        >
          <span className="truncate font-medium">{statusText}</span>
          <span className="flex shrink-0 items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${statusDotClass}`} aria-hidden="true" />
          </span>
        </button>
      )}

      {variant === 'sidebar-collapsed' && (
        <button
          type="button"
          onClick={() => setPinnedOpen((v) => !v)}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={`${statusText}. Ver pessoas online agora`}
          className="relative mx-auto flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-amber-100 transition-colors duration-150 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#f2cb16]"
        >
          <span className={`h-2.5 w-2.5 rounded-full ${statusDotClass}`} aria-hidden="true" />
          {isSupabaseActive && (
            <span className="absolute right-0.5 bottom-0.5 min-w-[16px] rounded-full bg-[#f2cb16] px-1 text-center text-[11px] font-bold leading-tight tabular-nums text-[#2b1410]">
              {count}
            </span>
          )}
        </button>
      )}

      {variant === 'mobile-topbar' && (
        <button
          type="button"
          onClick={() => setPinnedOpen((v) => !v)}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={`${statusText}. Ver pessoas online agora`}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#742010] px-3 py-1 text-[11px] font-semibold text-amber-50 transition-colors duration-150 hover:bg-[#5c180a] focus-visible:outline-2 focus-visible:outline-[#f2cb16]"
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${statusDotClass}`} aria-hidden="true" />
          <span className="tabular-nums">{isSupabaseActive ? `${count} online` : 'Local'}</span>
        </button>
      )}

      {/* Balão flutuante com lista de pessoas online em tempo real */}
      <div
        role="dialog"
        aria-label="Pessoas online agora"
        aria-hidden={!open}
        className={`absolute z-50 rounded-2xl border border-[#eadfd3] bg-white text-[#2b1410] shadow-2xl transition-[opacity,transform] duration-150 ${popoverPositionClass} ${
          open
            ? 'pointer-events-auto scale-100 opacity-100'
            : 'pointer-events-none scale-95 opacity-0'
        }`}
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute h-3 w-3 rotate-45 border-[#eadfd3] bg-white ${arrowClass}`}
        />

        <div className="relative overflow-hidden rounded-2xl bg-white">
          <div className="h-1 w-full bg-gradient-to-r from-[#9e321c] via-[#d6942a] to-[#f2cb16]" />

          <div className="flex items-center justify-between gap-2 border-b border-[#eadfd3] px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <Users className="h-4 w-4 shrink-0 text-[#9e321c]" aria-hidden="true" />
              <span className="truncate text-xs font-bold text-[#742010]">
                Pessoas online agora
              </span>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#eadfd3] bg-[#faf6f0] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#742010]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isSupabaseActive && realtimeLive ? 'bg-emerald-500' : 'bg-[#d6942a]'
                }`}
                aria-hidden="true"
              />
              {count}
            </span>
          </div>

          {!isSupabaseActive ? (
            <div className="flex items-start gap-2.5 px-3.5 py-3 text-xs text-[#6b4c43]">
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-[#d6942a]" aria-hidden="true" />
              <p className="leading-relaxed">
                Modo local ativo neste navegador. Ao conectar ao Supabase, todas as pessoas
                online aparecerão aqui em tempo real.
              </p>
            </div>
          ) : (
            <div className="max-h-64 divide-y divide-[#f2eae0] overflow-y-auto px-3 py-1">
              {onlineUsers.map((user) => {
                const roleInfo = ROLE_META[user.role] ?? ROLE_META.operador;
                const initials = getInitials(user.nome, user.email);
                return (
                  <div
                    key={user.userId || user.email}
                    className="flex items-start gap-2.5 py-2.5"
                  >
                    <div className="relative shrink-0">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#fdf6dc] text-[11px] font-bold text-[#9e321c] ring-1 ring-[#ecd596]">
                        {initials}
                      </div>
                      <span
                        className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500"
                        aria-hidden="true"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-[#2b1410]">
                          {user.nome}
                        </span>
                        {user.isCurrentUser && (
                          <span className="rounded bg-[#fdf6dc] px-1.5 py-0.5 text-[11px] font-bold text-[#9e321c]">
                            Você
                          </span>
                        )}
                      </div>

                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full border px-1.5 py-0.25 text-[11px] font-semibold ${roleInfo.badgeClass}`}
                        >
                          {roleInfo.label}
                        </span>
                        <span className="truncate text-[11px] text-[#6b4c43]">
                          desde {formatTimeHHMM(user.onlineAt)}
                        </span>
                      </div>

                      <div className="mt-1 truncate text-[11px] text-[#4a2b24]">
                        Na aba: <strong className="font-semibold">{user.abaLabel}</strong>
                        {user.tabsCount > 1 && (
                          <span className="ml-1 text-[#8a6d63]">
                            ({user.tabsCount} abas)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="border-t border-[#f2eae0] bg-[#faf6f0] px-3.5 py-2 text-[11px] text-[#6b4c43]">
            {isSupabaseActive && realtimeLive
              ? 'Atualizado automaticamente ao vivo'
              : 'Sincronizando presença…'}
          </div>
        </div>
      </div>
    </div>
  );
}
