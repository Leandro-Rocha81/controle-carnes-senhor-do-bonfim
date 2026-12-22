import {
  ArrowLeft,
  Eye,
  Lock,
  LogOut,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';

interface MaintenancePageProps {
  paroquiaNome: string;
  campanhaNome: string;
  subtituloLocal?: string;
  isSuperadminPreview?: boolean;
  blockedUserEmail?: string;
  onOpenSuperadminLogin?: () => void;
  onExitPreview?: () => void;
  onLogoutBlocked?: () => void | Promise<void>;
}

/**
 * Página exibida a todos os visitantes e usuários comuns quando o sistema está em manutenção.
 * O Superadministrador mantém acesso completo e pode pré-visualizar esta tela pelo painel.
 */
export function MaintenancePage({
  paroquiaNome,
  campanhaNome,
  subtituloLocal = 'Alto do Cruzeiro - Feira - BA',
  isSuperadminPreview = false,
  blockedUserEmail,
  onOpenSuperadminLogin,
  onExitPreview,
  onLogoutBlocked,
}: MaintenancePageProps) {
  return (
    <div
      className="relative flex min-h-dvh flex-col items-center justify-center overflow-x-hidden bg-[#7e2212] p-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:p-6"
      style={{
        backgroundImage:
          "radial-gradient(circle at 50% 45%, rgba(158, 50, 28, 0.38), rgba(74, 18, 8, 0.84)), url('/mosaico-carne.png')",
        backgroundRepeat: 'no-repeat, repeat',
        backgroundSize: 'cover, 240px auto',
        backgroundPosition: 'center, center',
      }}
    >
      {isSuperadminPreview && (
        <div className="relative z-20 mb-4 flex w-full max-w-xl flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f2cb16] bg-[#fdf6dc] px-4 py-3 text-xs text-[#742010] shadow-lg">
          <div className="flex items-center gap-2 font-semibold">
            <Eye className="h-4 w-4 shrink-0 text-[#9e321c]" />
            <span>
              Pré-visualização do Superadmin — É exatamente esta página que todos os demais
              usuários veem agora.
            </span>
          </div>
          {onExitPreview && (
            <button
              type="button"
              onClick={onExitPreview}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#9e321c] px-3 py-1.5 font-semibold text-white hover:bg-[#742010]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar ao Painel
            </button>
          )}
        </div>
      )}

      <div className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-[#f2cb16]/50 bg-white shadow-2xl">
        <div className="h-2 w-full bg-[#f2cb16]" />

        <div className="bg-[#9e321c] px-6 py-6 text-white sm:px-8">
          <div className="flex items-center gap-4">
            <img
              src="/logo-santuario.png"
              alt="Brasão Santuário Senhor do Bonfim"
              width={56}
              height={64}
              className="h-16 w-14 shrink-0 rounded-xl bg-white p-1 object-contain ring-2 ring-[#f2cb16] shadow-sm"
            />
            <div className="min-w-0">
              <div className="text-xs font-bold tracking-wide text-[#f2cb16] uppercase">
                {paroquiaNome}
              </div>
              {subtituloLocal && (
                <div className="mt-0.5 text-[11px] font-medium tracking-wider text-amber-100 uppercase">
                  {subtituloLocal}
                </div>
              )}
              <div className="font-display mt-1 text-lg font-bold leading-snug text-white sm:text-xl">
                {campanhaNome}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-5 p-6 sm:p-8">
          <div className="flex flex-col items-center text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#d6942a]/50 bg-[#fdf6dc] px-3.5 py-1 text-xs font-bold tracking-wide text-[#742010] uppercase">
              <span className="h-2 w-2 rounded-full bg-[#9e321c] animate-pulse" />
              Em manutenção programada
            </div>

            <div className="mt-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#faf6f0] text-[#9e321c] ring-1 ring-[#eadfd3]">
              <Wrench className="h-8 w-8" />
            </div>

            <h1 className="font-display mt-4 text-xl font-bold text-[#742010] sm:text-2xl">
              Estamos em manutenção para melhorar a sua experiência
            </h1>

            <p className="mt-2.5 max-w-md text-sm leading-relaxed text-[#6b4c43]">
              Nossa equipe está realizando atualizações estruturais de transparência, segurança,
              conciliação financeira e geração de relatórios. Assim que concluirmos os testes, o
              sistema voltará ao ar normalmente.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#eadfd3] bg-[#faf6f0] p-4 text-xs text-[#742010] sm:grid-cols-2">
            <div className="flex items-start gap-2">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#d6942a]" />
              <span>Novos recursos de transparência, conciliação e auditoria</span>
            </div>
            <div className="flex items-start gap-2">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#9e321c]" />
              <span>Alterações temporariamente bloqueadas para proteção dos dados</span>
            </div>
          </div>

          {blockedUserEmail && (
            <div className="space-y-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
              <p className="leading-relaxed">
                Você está conectado com <strong>{blockedUserEmail}</strong>, mas durante esta
                manutenção apenas o <strong>Superadministrador</strong> pode acessar o painel.
              </p>
              {onLogoutBlocked && (
                <button
                  type="button"
                  onClick={() => void onLogoutBlocked()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sair / Entrar como Superadmin
                </button>
              )}
            </div>
          )}

          {!blockedUserEmail && !isSuperadminPreview && onOpenSuperadminLogin && (
            <div className="border-t border-[#eadfd3] pt-4 text-center">
              <button
                type="button"
                onClick={onOpenSuperadminLogin}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#d6c5b3] bg-[#faf6f0] px-4 py-2 text-xs font-semibold text-[#742010] hover:bg-[#fdf6dc]"
              >
                <ShieldCheck className="h-4 w-4 text-[#9e321c]" />
                Acesso exclusivo do Superadministrador
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
