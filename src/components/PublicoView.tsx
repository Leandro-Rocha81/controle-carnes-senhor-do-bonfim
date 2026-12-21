import { useState } from 'react';
import { ArrowLeft, Check, Copy, Lock, Sun } from 'lucide-react';
import { Campanha, ResumoGeralComputado } from '../types/domain';
import { formatCurrency, formatPercent } from '../utils/formatters';

interface PublicoViewProps {
  campanha: Campanha;
  resumo: ResumoGeralComputado;
  isAuthenticated: boolean;
  onBackToTreasury: () => void;
}

export function PublicoView({
  campanha,
  resumo,
  isAuthenticated,
  onBackToTreasury,
}: PublicoViewProps) {
  const [copied, setCopied] = useState(false);
  const progressPct = Math.min(100, Math.max(0, resumo.percentualMeta * 100));
  const maxParcela = Math.max(
    1,
    ...resumo.arrecadacaoPorParcela.map((p) => p.valorArrecadado),
  );

  const handleCopyPix = async () => {
    if (!campanha.chavePixOficial) return;
    await navigator.clipboard.writeText(campanha.chavePixOficial);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="min-h-dvh bg-[#faf6f0] px-4 py-6 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-[calc(2rem+env(safe-area-inset-bottom,0px))] sm:py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBackToTreasury}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#d6c5b3] bg-white px-3 py-1.5 text-xs font-medium text-[#2b1410] hover:bg-[#fdf6dc]"
          >
            <ArrowLeft className="h-4 w-4" />
            {isAuthenticated ? 'Voltar para a Tesouraria' : 'Acesso da Tesouraria'}
          </button>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
            <Lock className="h-3.5 w-3.5" />
            Transparência pública (dados pessoais protegidos)
          </span>
        </div>

        <section className="overflow-hidden rounded-2xl border border-[#eadfd3] bg-white shadow-sm">
          <div className="h-2 w-full bg-[#f2cb16]" />
          <div className="bg-[#9e321c] px-6 py-7 text-white">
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
                    {campanha.paroquiaNome}
                  </span>
                </div>
                {campanha.subtituloLocal && (
                  <div className="mt-0.5 text-xs font-medium tracking-wider text-amber-100 uppercase">
                    {campanha.subtituloLocal}
                  </div>
                )}
                <h1 className="font-display mt-1.5 text-2xl font-bold text-[#f2cb16] sm:text-3xl">
                  {campanha.nome}
                </h1>
              </div>
            </div>
            {campanha.sloganCampanha && (
              <p className="mt-3 text-xs italic text-amber-50/90">
                “{campanha.sloganCampanha}”
              </p>
            )}
            <p className="mt-1.5 text-sm text-amber-100">
              Prestação de contas à comunidade: acompanhe em tempo real o andamento da nossa meta.
            </p>
          </div>

          <div className="space-y-4 p-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-[#6b4c43]">Total arrecadado</div>
                <div className="tabular-nums text-3xl font-bold text-[#742010]">
                  {formatCurrency(resumo.totalGeralArrecadado)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs font-medium text-[#6b4c43]">Meta da campanha</div>
                <div className="tabular-nums text-xl font-semibold text-[#9e321c]">
                  {formatCurrency(resumo.metaValor)}
                </div>
              </div>
            </div>

            <div className="h-4 w-full overflow-hidden rounded-full bg-[#eadfd3]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#9e321c] via-[#d6942a] to-[#f2cb16]"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#6b4c43]">
              <span className="tabular-nums font-semibold text-[#742010]">
                {formatPercent(resumo.percentualMeta)} da meta alcançada
              </span>
              <span className="tabular-nums">
                Faltam {formatCurrency(resumo.faltaParaMeta)}
              </span>
            </div>

            {campanha.chavePixOficial && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#d6942a]/50 bg-[#fdf6dc] px-4 py-3">
                <div>
                  <div className="text-xs font-medium text-[#742010]">
                    Deseja contribuir via Pix? Chave oficial do Santuário:
                  </div>
                  <div className="mt-0.5 font-semibold text-[#9e321c]">
                    {campanha.chavePixOficial}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyPix}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#9e321c] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#742010]"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copiada' : 'Copiar chave Pix'}
                </button>
              </div>
            )}
          </div>
        </section>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-[#eadfd3] bg-white p-4">
            <div className="text-xs text-[#6b4c43]">Carnês entregues</div>
            <div className="tabular-nums mt-1 text-2xl font-bold text-[#742010]">
              {resumo.carnesEntregues} / {campanha.qtdCarnes}
            </div>
          </div>
          <div className="rounded-xl border border-[#eadfd3] bg-white p-4">
            <div className="text-xs text-[#6b4c43]">Recebido via Pix</div>
            <div className="tabular-nums mt-1 text-2xl font-bold text-[#9e321c]">
              {formatCurrency(resumo.totalPixGeral)}
            </div>
          </div>
          <div className="rounded-xl border border-[#eadfd3] bg-white p-4">
            <div className="text-xs text-[#6b4c43]">Recebido em Dinheiro</div>
            <div className="tabular-nums mt-1 text-2xl font-bold text-emerald-800">
              {formatCurrency(resumo.totalDinheiroGeral)}
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-[#eadfd3] bg-white p-5">
          <h2 className="text-base font-semibold text-[#742010]">
            Evolução das 12 parcelas dos carnês
          </h2>
          <div className="mt-5">
            <div className="grid grid-cols-12 items-end gap-1 sm:gap-2" style={{ minHeight: 150 }}>
              {resumo.arrecadacaoPorParcela.map((item) => {
                const h =
                  item.valorArrecadado > 0
                    ? Math.max(8, (item.valorArrecadado / maxParcela) * 100)
                    : 4;
                return (
                  <div
                    key={item.parcela}
                    className="flex h-36 flex-col items-center justify-end gap-1"
                    title={`${item.label}: ${item.qtdPagas} pagas (${formatCurrency(item.valorArrecadado)})`}
                  >
                    <span className="tabular-nums text-[11px] text-[#6b4c43]">
                      {item.qtdPagas > 0 ? item.qtdPagas : ''}
                    </span>
                    <div className="flex w-full flex-1 items-end">
                      <div
                        className={`w-full rounded-t ${item.valorArrecadado > 0 ? 'bg-[#9e321c]' : 'bg-[#eadfd3]'}`}
                        style={{ height: `${h}%` }}
                      />
                    </div>
                    <span className="tabular-nums text-[11px] font-medium text-[#6b4c43] sm:text-xs">
                      {String(item.parcela).padStart(2, '0')}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
