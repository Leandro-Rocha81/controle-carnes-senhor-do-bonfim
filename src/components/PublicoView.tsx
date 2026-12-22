import { ArrowLeft, CheckCircle2, Lock, ShieldCheck, Sun } from 'lucide-react';
import { PublicoResumoSeguro } from '../types/domain';

interface PublicoViewProps {
  dados: PublicoResumoSeguro;
  isAuthenticated: boolean;
  onBackToTreasury: () => void;
}

/**
 * Painel Público de Transparência Percentual.
 * Não recebe nem exibe nenhum valor monetário em R$ — somente o percentual
 * calculado no servidor em relação à meta da campanha.
 */
export function PublicoView({
  dados,
  isAuthenticated,
  onBackToTreasury,
}: PublicoViewProps) {
  const rawPct = Number.isFinite(dados.percentualMeta) ? Math.max(0, dados.percentualMeta) : 0;
  const clampedBarPct = Math.min(100, rawPct);
  const formattedPct = `${rawPct.toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  })}%`;

  const milestones = [
    { pct: 25, label: '25%' },
    { pct: 50, label: '50%' },
    { pct: 75, label: '75%' },
    { pct: 100, label: '100%' },
  ];

  return (
    <div className="min-h-dvh bg-[#faf6f0] px-4 py-6 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-[calc(2rem+env(safe-area-inset-bottom,0px))] sm:py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBackToTreasury}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#d6c5b3] bg-white px-3.5 py-2 text-xs font-semibold text-[#2b1410] hover:bg-[#fdf6dc]"
          >
            <ArrowLeft className="h-4 w-4" />
            {isAuthenticated ? 'Voltar para a Tesouraria' : 'Acesso da Tesouraria'}
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
            <Lock className="h-3.5 w-3.5" />
            Transparência pública · Valores protegidos
          </span>
        </div>

        <section className="overflow-hidden rounded-2xl border border-[#eadfd3] bg-white shadow-sm">
          <div className="h-2 w-full bg-[#f2cb16]" />

          <div className="bg-[#9e321c] px-6 py-7 text-white sm:px-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <img
                src="/logo-santuario.png"
                alt="Brasão Santuário Senhor do Bonfim"
                width={64}
                height={80}
                className="h-20 w-16 shrink-0 rounded-xl bg-white p-1 object-contain ring-2 ring-[#f2cb16] shadow-sm"
              />
              <div>
                <div className="flex items-center gap-2 text-[#f2cb16]">
                  <Sun className="h-5 w-5" />
                  <span className="text-sm font-bold tracking-wide uppercase">
                    {dados.campanha.paroquiaNome}
                  </span>
                </div>
                {dados.campanha.subtituloLocal && (
                  <div className="mt-0.5 text-xs font-medium tracking-wider text-amber-100 uppercase">
                    {dados.campanha.subtituloLocal}
                  </div>
                )}
                <h1 className="font-display mt-1.5 text-2xl font-bold text-[#f2cb16] sm:text-3xl">
                  {dados.campanha.nome}
                </h1>
              </div>
            </div>
            {dados.campanha.sloganCampanha && (
              <p className="mt-3 text-xs italic text-amber-50/90">
                “{dados.campanha.sloganCampanha}”
              </p>
            )}
          </div>

          <div className="space-y-6 p-6 sm:p-10">
            <div className="text-center">
              <p className="text-xs font-semibold tracking-[0.1em] text-[#9e321c] uppercase">
                Progresso da nossa campanha comunitária
              </p>
              <div className="font-display tabular-nums mt-2 text-5xl font-bold tracking-tight text-[#742010] sm:text-7xl">
                {formattedPct}
              </div>
              <p className="mt-2 text-sm text-[#6b4c43]">
                {dados.metaAtingida
                  ? 'Meta comunitária alcançada! Muito obrigado pela generosidade de todos.'
                  : 'percentual já alcançado em relação à meta da campanha'}
              </p>
            </div>

            <div className="space-y-2.5">
              <div
                className="relative h-7 w-full overflow-hidden rounded-full border border-[#d6c5b3] bg-[#efe6da] shadow-inner"
                role="progressbar"
                aria-valuenow={Math.round(clampedBarPct)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Percentual arrecadado em relação à meta"
              >
                <div
                  className="flex h-full items-center justify-end rounded-full bg-gradient-to-r from-[#9e321c] via-[#d6942a] to-[#f2cb16] pr-3 transition-[width] duration-700 ease-out"
                  style={{ width: `${Math.max(clampedBarPct > 0 ? 4 : 0, clampedBarPct)}%` }}
                >
                  {clampedBarPct >= 16 && (
                    <span className="tabular-nums text-xs font-bold text-[#2b1410]">
                      {formattedPct}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-4 text-center text-[11px] font-semibold">
                {milestones.map((m) => {
                  const reached = rawPct >= m.pct;
                  return (
                    <div
                      key={m.pct}
                      className={`flex flex-col items-center gap-0.5 tabular-nums ${
                        reached ? 'text-emerald-800' : 'text-[#8a6d63]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {reached && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />}
                        {m.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-[#eadfd3] bg-[#faf6f0] p-4 text-xs leading-relaxed text-[#6b4c43]">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#9e321c]" />
                <div>
                  <strong className="text-[#742010]">Privacidade e segurança da comunidade:</strong>{' '}
                  este painel público exibe exclusivamente a evolução percentual da campanha, sem
                  divulgar valores monetários absolutos, nomes ou dados de contato. O cálculo é
                  realizado diretamente no servidor a cada atualização da tesouraria.
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
