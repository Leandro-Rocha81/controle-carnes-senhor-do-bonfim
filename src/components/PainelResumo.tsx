import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Edit3,
  Eye,
  Landmark,
  SlidersHorizontal,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  Campanha,
  ResumoGeralComputado,
  StatusCategoria,
} from '../types/domain';
import { formatCurrency, formatPercent } from '../utils/formatters';

interface PainelResumoProps {
  campanha: Campanha;
  resumo: ResumoGeralComputado;
  canEdit?: boolean;
  onUpdateMeta: (novaMeta: number) => Promise<void>;
  onUpdateCampanha?: (patch: Partial<Campanha>) => Promise<void>;
  onExportWorkbook?: () => void;
  onOpenExtratoPdf?: () => void;
  onNavigateCarnesWithFilter: (cat: StatusCategoria | 'todos') => void;
  onOpenPublicView: () => void;
}

const STATUS_ROWS: Array<{
  categoria: StatusCategoria;
  label: string;
  dotColor: string;
}> = [
  { categoria: 'quitado', label: 'Quitado (12/12)', dotColor: 'bg-emerald-600' },
  {
    categoria: 'faltando_1',
    label: 'Faltando 1 Parcela (11/12)',
    dotColor: 'bg-teal-600',
  },
  {
    categoria: 'parcial',
    label: 'Parcial (Em Pagamento)',
    dotColor: 'bg-sky-700',
  },
  {
    categoria: 'sem_pagto',
    label: 'Entregue (Sem Pagto)',
    dotColor: 'bg-amber-600',
  },
  {
    categoria: 'atrasado',
    label: 'Atrasado (>35 dias)',
    dotColor: 'bg-rose-600',
  },
  {
    categoria: 'devolvido',
    label: 'Devolvido / Cancelado',
    dotColor: 'bg-[#8a6d63]',
  },
  {
    categoria: 'disponivel',
    label: 'Disponível (Não Entregue)',
    dotColor: 'bg-[#e3d6c8]',
  },
];

export function PainelResumo({
  campanha,
  resumo,
  canEdit = true,
  onUpdateMeta,
  onUpdateCampanha,
  onExportWorkbook,
  onOpenExtratoPdf,
  onNavigateCarnesWithFilter,
  onOpenPublicView,
}: PainelResumoProps) {
  const [editingMeta, setEditingMeta] = useState(false);
  const [metaDraft, setMetaDraft] = useState(String(campanha.metaValor));
  const [savingMeta, setSavingMeta] = useState(false);
  const [metaError, setMetaError] = useState('');

  // Modal de edição operacional (Meta, Dias atraso, Chave Pix) para Operador e Superadmin
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [cfgNome, setCfgNome] = useState(campanha.nome);
  const [cfgMeta, setCfgMeta] = useState(String(campanha.metaValor));
  const [cfgDias, setCfgDias] = useState(String(campanha.diasAlertaAtraso));
  const [cfgPix, setCfgPix] = useState(campanha.chavePixOficial);
  const [cfgPublico, setCfgPublico] = useState(campanha.painelPublicoAtivo);
  const [savingCfg, setSavingCfg] = useState(false);

  const progressPct = Math.min(100, Math.max(0, resumo.percentualMeta * 100));
  const maxParcelaValor = Math.max(
    1,
    ...resumo.arrecadacaoPorParcela.map((p) => p.valorArrecadado),
  );

  const carnesRatio =
    resumo.totalGeralArrecadado > 0
      ? (resumo.carnesTotal / resumo.totalGeralArrecadado) * 100
      : 0;
  const extraRatio =
    resumo.totalGeralArrecadado > 0
      ? (resumo.extraTotal / resumo.totalGeralArrecadado) * 100
      : 0;

  const handleSaveMeta = async () => {
    const val = Number(metaDraft.replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0) return;
    setSavingMeta(true);
    setMetaError('');
    try {
      await onUpdateMeta(val);
      setEditingMeta(false);
    } catch (err) {
      setMetaError(err instanceof Error ? err.message : 'Erro ao atualizar meta.');
    } finally {
      setSavingMeta(false);
    }
  };

  const openConfigModal = () => {
    setCfgNome(campanha.nome);
    setCfgMeta(String(campanha.metaValor));
    setCfgDias(String(campanha.diasAlertaAtraso));
    setCfgPix(campanha.chavePixOficial);
    setCfgPublico(campanha.painelPublicoAtivo);
    setMetaError('');
    setConfigModalOpen(true);
  };

  const handleSaveOperacionalConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateCampanha) return;
    setSavingCfg(true);
    setMetaError('');
    try {
      await onUpdateCampanha({
        nome: cfgNome.trim() || campanha.nome,
        metaValor: Number(cfgMeta) > 0 ? Number(cfgMeta) : campanha.metaValor,
        diasAlertaAtraso: Number(cfgDias) > 0 ? Number(cfgDias) : campanha.diasAlertaAtraso,
        chavePixOficial: cfgPix.trim(),
        painelPublicoAtivo: cfgPublico,
      });
      setConfigModalOpen(false);
    } catch (err) {
      setMetaError(err instanceof Error ? err.message : 'Erro ao salvar ajustes.');
    } finally {
      setSavingCfg(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Banner / Termômetro Principal da Campanha */}
      <section className="overflow-hidden rounded-xl border border-[#eadfd3] bg-white">
        <div className="h-1.5 w-full bg-[#f2cb16]" />
        <div className="bg-[#9e321c] px-6 py-5 text-white">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="flex items-start gap-4">
              <img
                src="/logo-santuario.png"
                alt="Brasão Santuário Senhor do Bonfim"
                width={56}
                height={64}
                className="hidden h-16 w-14 shrink-0 rounded-xl bg-white p-1 object-contain ring-2 ring-[#f2cb16] shadow-sm sm:block"
              />
              <div>
                <div className="flex items-center gap-2 text-[#f2cb16]">
                  <Sun className="h-4 w-4" />
                  <span className="text-xs font-bold tracking-wide uppercase">
                    {campanha.paroquiaNome}
                    {campanha.subtituloLocal ? ` — ${campanha.subtituloLocal}` : ''}
                  </span>
                </div>
                <h1 className="font-display mt-1 text-2xl font-semibold tracking-tight text-[#f2cb16]">
                  {campanha.nome}
                </h1>
                <p className="mt-1 text-sm text-amber-50">
                  {campanha.sloganCampanha
                    ? `“${campanha.sloganCampanha}” · `
                    : ''}
                  Consolidação dos {campanha.qtdCarnes} carnês e ingressos extra-carnê
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {canEdit && onUpdateCampanha && (
                <button
                  type="button"
                  onClick={openConfigModal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#f2cb16] px-3.5 py-2 text-xs font-bold text-[#2b1410] hover:bg-[#e5be10]"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  Ajustar meta &amp; Pix
                </button>
              )}
              {onOpenExtratoPdf && (
                <button
                  type="button"
                  onClick={onOpenExtratoPdf}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/20"
                >
                  <Download className="h-4 w-4" />
                  Extrato PDF
                </button>
              )}
              {onExportWorkbook && (
                <button
                  type="button"
                  onClick={onExportWorkbook}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/20"
                >
                  <Download className="h-4 w-4" />
                  Baixar Excel
                </button>
              )}
              <button
                type="button"
                onClick={onOpenPublicView}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/20"
              >
                <Eye className="h-4 w-4" />
                Visão pública de transparência
              </button>
            </div>
          </div>
        </div>

        <div className="border-t border-[#eadfd3] bg-[#faf6f0] px-6 py-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-medium text-[#6b4c43]">Meta do projeto:</span>
              {editingMeta ? (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="100"
                    min="1"
                    value={metaDraft}
                    onChange={(e) => setMetaDraft(e.target.value)}
                    className="tabular-nums w-36 rounded-md border border-[#d6c5b3] px-2.5 py-1 text-sm font-semibold text-[#9e321c]"
                  />
                  <button
                    type="button"
                    disabled={savingMeta}
                    onClick={handleSaveMeta}
                    className="inline-flex items-center gap-1 rounded-md bg-[#9e321c] px-2.5 py-1 text-xs font-medium text-white"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Salvar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMetaDraft(String(campanha.metaValor));
                      setEditingMeta(false);
                    }}
                    className="text-xs text-[#6b4c43] hover:text-[#4a2b24]"
                  >
                    Cancelar
                  </button>
                </div>
              ) : canEdit ? (
                <button
                  type="button"
                  onClick={() => {
                    setMetaDraft(String(campanha.metaValor));
                    setEditingMeta(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2.5 py-1 text-sm font-bold text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100"
                >
                  <span className="tabular-nums">{formatCurrency(resumo.metaValor)}</span>
                  <Edit3 className="h-3.5 w-3.5 text-amber-700" />
                </button>
              ) : (
                <span className="tabular-nums rounded-md bg-amber-50 px-2.5 py-1 text-sm font-bold text-amber-900 ring-1 ring-amber-200">
                  {formatCurrency(resumo.metaValor)}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-sm">
              <span className="text-[#6b4c43]">
                Falta para meta:{' '}
                <strong className="tabular-nums text-rose-700">
                  {formatCurrency(resumo.faltaParaMeta)}
                </strong>
              </span>
              <span className="rounded-md bg-[#9e321c]/10 px-2.5 py-0.5 text-xs font-semibold text-[#9e321c] tabular-nums">
                {formatPercent(resumo.percentualMeta)} atingido
              </span>
            </div>
          </div>

          <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-[#efe6da]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#9e321c] via-[#d6942a] to-[#f2cb16] transition-[width] duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          {metaError && (
            <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {metaError}
            </div>
          )}
        </div>
      </section>

      {/* 4 KPIs principais + Alerta de caixa pendente */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#eadfd3] bg-white p-4">
          <div className="flex items-center justify-between text-[#6b4c43]">
            <span className="text-xs font-medium">Total geral arrecadado</span>
            <Sun className="h-4 w-4 text-[#d6942a]" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-[#9e321c]">
            {formatCurrency(resumo.totalGeralArrecadado)}
          </p>
          {resumo.totalDespesas > 0 ? (
            <p className="mt-1 text-xs text-[#6b4c43] tabular-nums">
              Saldo líquido após despesas: {formatCurrency(resumo.saldoLiquido)}
            </p>
          ) : (
            <p className="mt-1 text-xs text-[#6b4c43]">
              Carnês + ingressos extra-carnê
            </p>
          )}
        </div>

        <div className="rounded-xl border border-[#eadfd3] bg-white p-4">
          <div className="flex items-center justify-between text-[#6b4c43]">
            <span className="text-xs font-medium">Total em conta (Pix)</span>
            <Landmark className="h-4 w-4 text-[#b54128]" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-[#b54128]">
            {formatCurrency(resumo.totalPixGeral)}
          </p>
          <p className="mt-1 text-xs text-[#6b4c43] tabular-nums">
            {resumo.totalGeralArrecadado > 0
              ? `${formatPercent(resumo.totalPixGeral / resumo.totalGeralArrecadado)} do arrecadado`
              : '0,0% do arrecadado'}
          </p>
        </div>

        <div className="rounded-xl border border-[#eadfd3] bg-white p-4">
          <div className="flex items-center justify-between text-[#6b4c43]">
            <span className="text-xs font-medium">Total em caixa (Dinheiro)</span>
            <Wallet className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-emerald-800">
            {formatCurrency(resumo.totalDinheiroGeral)}
          </p>
          {resumo.dinheiroPendenteConferencia > 0 ? (
            <p className="mt-1 flex items-center gap-1 text-xs font-medium text-amber-700 tabular-nums">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {formatCurrency(resumo.dinheiroPendenteConferencia)} aguardando conferência
            </p>
          ) : (
            <p className="mt-1 text-xs text-[#6b4c43]">Tudo conferido no caixa</p>
          )}
        </div>

        <div className="rounded-xl border border-[#eadfd3] bg-white p-4">
          <div className="flex items-center justify-between text-[#6b4c43]">
            <span className="text-xs font-medium">Carnês entregues</span>
            <Users className="h-4 w-4 text-[#9e321c]" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-[#9e321c]">
            {resumo.carnesEntregues} <span className="text-base font-normal text-[#6b4c43]">/ {campanha.qtdCarnes}</span>
          </p>
          <p className="mt-1 text-xs text-[#6b4c43] tabular-nums">
            {resumo.statusContagem.atrasado > 0
              ? `${resumo.statusContagem.atrasado} com alerta de atraso (> ${campanha.diasAlertaAtraso}d)`
              : `${resumo.statusContagem.disponivel} disponíveis para entrega`}
          </p>
        </div>
      </section>

      {/* Consolidação Geral + Status dos 100 Carnês */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-[#eadfd3] bg-white p-4 sm:p-5 lg:col-span-7">
          <h2 className="text-base font-semibold text-[#9e321c]">
            Consolidação Geral (Carnês + Extra-Carnê)
          </h2>

          {/* Visão em cards no celular (<640px) para leitura sem rolagem horizontal */}
          <div className="mt-4 space-y-2.5 sm:hidden">
            {[
              {
                titulo: `Carnês (001 a ${String(campanha.qtdCarnes || 100).padStart(3, '0')})`,
                pix: resumo.carnesPix,
                dinheiro: resumo.carnesDinheiro,
                total: resumo.carnesTotal,
                tone: 'border-[#eadfd3] bg-[#faf6f0]/60 text-[#9e321c]',
              },
              {
                titulo: 'Ingressos Extra-Carnê',
                pix: resumo.extraPix,
                dinheiro: resumo.extraDinheiro,
                total: resumo.extraTotal,
                tone: 'border-teal-200 bg-teal-50/40 text-teal-900',
              },
            ].map((item) => {
              const pct =
                resumo.totalGeralArrecadado > 0
                  ? formatPercent(item.total / resumo.totalGeralArrecadado)
                  : '0,0%';
              return (
                <div key={item.titulo} className={`rounded-xl border p-3 ${item.tone}`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-bold">{item.titulo}</span>
                    <span className="tabular-nums text-sm font-bold">{formatCurrency(item.total)}</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#6b4c43] tabular-nums">
                    <span>Pix: {formatCurrency(item.pix)}</span>
                    <span>Din.: {formatCurrency(item.dinheiro)}</span>
                    <span className="font-semibold">{pct}</span>
                  </div>
                </div>
              );
            })}
            <div className="rounded-xl border border-[#9e321c]/30 bg-[#fdf6dc]/70 p-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-bold text-[#9e321c]">Total Geral</span>
                <span className="tabular-nums text-base font-bold text-[#9e321c]">
                  {formatCurrency(resumo.totalGeralArrecadado)}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px] text-[#742010] tabular-nums">
                <span>Pix: {formatCurrency(resumo.totalPixGeral)}</span>
                <span>Din.: {formatCurrency(resumo.totalDinheiroGeral)}</span>
                <span className="font-semibold">
                  {resumo.totalGeralArrecadado > 0 ? '100,0%' : '0,0%'}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 hidden overflow-x-auto sm:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#eadfd3] text-xs font-medium text-[#6b4c43]">
                  <th className="py-2 pr-3">Origem da Entrada</th>
                  <th className="px-3 py-2 text-right">Pix (R$)</th>
                  <th className="px-3 py-2 text-right">Dinheiro (R$)</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="py-2 pl-3 text-right">% Geral</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2eae0] tabular-nums">
                <tr>
                  <td className="py-2.5 pr-3 font-medium text-[#2b1410]">
                    Carnês (001 a {String(campanha.qtdCarnes || 100).padStart(3, '0')})
                  </td>
                  <td className="px-3 py-2.5 text-right">{formatCurrency(resumo.carnesPix)}</td>
                  <td className="px-3 py-2.5 text-right">{formatCurrency(resumo.carnesDinheiro)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-[#9e321c]">
                    {formatCurrency(resumo.carnesTotal)}
                  </td>
                  <td className="py-2.5 pl-3 text-right text-[#6b4c43]">
                    {resumo.totalGeralArrecadado > 0
                      ? formatPercent(resumo.carnesTotal / resumo.totalGeralArrecadado)
                      : '0,0%'}
                  </td>
                </tr>
                <tr className="bg-teal-50/40">
                  <td className="py-2.5 pr-3 font-medium text-teal-900">
                    Ingressos Extra-Carnê
                  </td>
                  <td className="px-3 py-2.5 text-right">{formatCurrency(resumo.extraPix)}</td>
                  <td className="px-3 py-2.5 text-right">{formatCurrency(resumo.extraDinheiro)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-teal-900">
                    {formatCurrency(resumo.extraTotal)}
                  </td>
                  <td className="py-2.5 pl-3 text-right text-teal-800">
                    {resumo.totalGeralArrecadado > 0
                      ? formatPercent(resumo.extraTotal / resumo.totalGeralArrecadado)
                      : '0,0%'}
                  </td>
                </tr>
                <tr className="border-t-2 border-[#eadfd3] bg-[#faf6f0] font-semibold">
                  <td className="py-2.5 pr-3 text-[#9e321c]">Total Geral</td>
                  <td className="px-3 py-2.5 text-right">{formatCurrency(resumo.totalPixGeral)}</td>
                  <td className="px-3 py-2.5 text-right">{formatCurrency(resumo.totalDinheiroGeral)}</td>
                  <td className="px-3 py-2.5 text-right text-[#9e321c]">
                    {formatCurrency(resumo.totalGeralArrecadado)}
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    {resumo.totalGeralArrecadado > 0 ? '100,0%' : '0,0%'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Barra visual proporcional Origem: Carnês vs Extra-Carnê */}
          <div className="mt-5 rounded-lg border border-[#eadfd3] bg-[#faf6f0] p-3.5">
            <div className="flex items-center justify-between text-xs font-medium text-[#6b4c43]">
              <span>Proporção por origem</span>
              <span className="tabular-nums">
                Carnês {carnesRatio.toFixed(1).replace('.', ',')}% vs. Extra-Carnê{' '}
                {extraRatio.toFixed(1).replace('.', ',')}%
              </span>
            </div>
            <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-[#efe6da]">
              <div
                className="bg-[#9e321c] transition-[width] duration-300"
                style={{ width: `${carnesRatio}%` }}
              />
              <div
                className="bg-[#d6942a] transition-[width] duration-300"
                style={{ width: `${extraRatio}%` }}
              />
            </div>
          </div>
        </div>

        {/* Status dos 100 Carnês */}
        <div className="rounded-xl border border-[#eadfd3] bg-white p-4 sm:p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#9e321c]">
              Status dos {campanha.qtdCarnes} Carnês
            </h2>
            <span className="text-xs text-[#6b4c43]">Toque para filtrar</span>
          </div>
          <div className="mt-3 divide-y divide-[#f2eae0]">
            {STATUS_ROWS.map((row) => {
              const count = resumo.statusContagem[row.categoria];
              const pct = campanha.qtdCarnes > 0 ? count / campanha.qtdCarnes : 0;
              return (
                <button
                  key={row.categoria}
                  type="button"
                  onClick={() => onNavigateCarnesWithFilter(row.categoria)}
                  className="flex w-full items-center justify-between py-2 text-left text-sm hover:bg-[#faf6f0]"
                >
                  <span className="flex items-center gap-2 text-[#4a2b24]">
                    <span className={`h-2.5 w-2.5 rounded-full ${row.dotColor}`} />
                    {row.label}
                  </span>
                  <span className="tabular-nums flex items-center gap-3">
                    <strong className="text-[#9e321c]">{count}</strong>
                    <span className="w-12 text-right text-xs text-[#6b4c43]">
                      {formatPercent(pct)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Saúde da Cobrança & Ritmo Mensal / Previsão da Meta */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#eadfd3] bg-white p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#9e321c]">
                Saúde da Cobrança & Ação Rápida
              </h2>
              <p className="mt-0.5 text-xs text-[#6b4c43]">
                Potencial financeiro imediato nos carnês em atenção e reta final
              </p>
            </div>
            <span className="shrink-0 rounded-full border border-[#eadfd3] bg-[#faf6f0] px-2.5 py-1 text-[11px] font-semibold text-[#742010] tabular-nums">
              Adimplência {formatPercent(resumo.saudeCobranca.taxaAdimplencia)}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col justify-between rounded-xl border border-rose-200 bg-rose-50/70 p-3.5">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-rose-800">
                  Atrasados (&gt;{campanha.diasAlertaAtraso} dias)
                </div>
                <div className="tabular-nums mt-1 text-2xl font-bold text-rose-900">
                  {resumo.saudeCobranca.carnesAtrasadosQtd}
                </div>
                <p className="mt-1 text-xs text-rose-800">
                  Potencial de recuperação:{' '}
                  <strong className="tabular-nums">
                    {formatCurrency(resumo.saudeCobranca.potencialRecuperacaoAtrasados)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateCarnesWithFilter('atrasado')}
                className="mt-3 min-h-[40px] w-full rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-900 hover:bg-rose-100"
              >
                Cobrar atrasados
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-teal-200 bg-teal-50/70 p-3.5">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-teal-800">
                  Faltando 1 Parcela (11/12)
                </div>
                <div className="tabular-nums mt-1 text-2xl font-bold text-teal-900">
                  {resumo.saudeCobranca.carnesFaltando1Qtd}
                </div>
                <p className="mt-1 text-xs text-teal-800">
                  Quitação imediata:{' '}
                  <strong className="tabular-nums">
                    {formatCurrency(resumo.saudeCobranca.potencialQuitacaoFaltando1)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateCarnesWithFilter('faltando_1')}
                className="mt-3 min-h-[40px] w-full rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100"
              >
                Ver carnês na reta final
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-[#eadfd3] bg-white p-4 sm:p-5">
          <div>
            <h2 className="text-base font-semibold text-[#9e321c]">
              Ritmo Mensal & Previsão da Meta
            </h2>
            <p className="mt-0.5 text-xs text-[#6b4c43]">
              Baseada na média móvel dos últimos {resumo.projecaoMeta.mesesConsiderados || 0} mês(es) com entradas reais
            </p>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#eadfd3] bg-[#faf6f0] p-3.5">
              <div className="text-[11px] font-semibold text-[#6b4c43] uppercase">
                Média Mensal (3M)
              </div>
              <div className="tabular-nums mt-1 text-xl font-bold text-[#742010]">
                {formatCurrency(resumo.projecaoMeta.mediaMensal3m)}
              </div>
              <div className="mt-1 text-xs text-[#6b4c43]">
                {resumo.projecaoMeta.mesesEstimadosRestantes === 0
                  ? 'Meta da campanha já atingida!'
                  : resumo.projecaoMeta.mesesEstimadosRestantes !== null
                    ? `Previsão: ${resumo.projecaoMeta.mesesEstimadosRestantes} mês(es) (${resumo.projecaoMeta.dataEstimadaConclusao})`
                    : 'Aguardando lançamentos para projetar'}
              </div>
            </div>

            {(() => {
              const maiorDespesa = resumo.despesasPorCategoria
                .slice()
                .sort((a, b) => b.valor - a.valor)[0];
              return (
                <div className="rounded-xl border border-[#eadfd3] bg-[#faf6f0] p-3.5">
                  <div className="text-[11px] font-semibold text-[#6b4c43] uppercase">
                    Maior Categoria de Despesa
                  </div>
                  <div className="mt-1 text-base font-bold text-[#2b1410]">
                    {maiorDespesa && maiorDespesa.valor > 0
                      ? maiorDespesa.categoria
                      : 'Sem despesas'}
                  </div>
                  <div className="tabular-nums mt-1 text-xs text-[#6b4c43]">
                    {maiorDespesa && maiorDespesa.valor > 0
                      ? `${formatCurrency(maiorDespesa.valor)} (${formatPercent(maiorDespesa.percentualDespesas)} do gasto)`
                      : 'Nenhum gasto da obra lançado ainda'}
                  </div>
                </div>
              );
            })()}
          </div>

          {resumo.projecaoMeta.ritmoAceleradoMeses !== null &&
            resumo.projecaoMeta.ritmoAceleradoMeses > 0 && (
              <p className="mt-3 rounded-lg border border-[#d6942a]/35 bg-[#fdf6dc] px-3 py-2 text-xs text-[#742010]">
                Com ritmo 25% acima da média atual, a meta é concluída em cerca de{' '}
                <strong className="tabular-nums">
                  {resumo.projecaoMeta.ritmoAceleradoMeses} mês(es)
                </strong>
                .
              </p>
            )}
        </div>
      </section>

      {/* Detalhamento Extra-Carnê + Faixas de Contribuição */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#eadfd3] bg-white p-4 sm:p-5">
          <h2 className="text-base font-semibold text-[#9e321c]">
            Ingressos Extra-Carnê por Canal
          </h2>

          <div className="mt-4 space-y-2 sm:hidden">
            {resumo.extraPorCanal.map((row) => (
              <div
                key={row.canal}
                className="rounded-lg border border-[#eadfd3] bg-[#faf6f0]/50 p-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#2b1410]">
                    {row.canal} <span className="text-[#6b4c43] font-normal">({row.qtd})</span>
                  </span>
                  <span className="tabular-nums font-bold text-[#b54128]">
                    {formatCurrency(row.total)}
                  </span>
                </div>
                <div className="mt-1 flex justify-between text-[11px] text-[#6b4c43] tabular-nums">
                  <span>Pix: {formatCurrency(row.pix)}</span>
                  <span>Dinheiro: {formatCurrency(row.dinheiro)}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 hidden overflow-x-auto sm:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#eadfd3] text-xs font-medium text-[#6b4c43]">
                  <th className="py-2 pr-2">Origem / Canal</th>
                  <th className="px-2 py-2 text-right">Qtd.</th>
                  <th className="px-2 py-2 text-right">Pix</th>
                  <th className="px-2 py-2 text-right">Dinheiro</th>
                  <th className="py-2 pl-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2eae0] tabular-nums">
                {resumo.extraPorCanal.map((row) => (
                  <tr key={row.canal}>
                    <td className="py-2 pr-2 font-medium text-[#4a2b24]">{row.canal}</td>
                    <td className="px-2 py-2 text-right text-[#6b4c43]">{row.qtd}</td>
                    <td className="px-2 py-2 text-right">{formatCurrency(row.pix)}</td>
                    <td className="px-2 py-2 text-right">{formatCurrency(row.dinheiro)}</td>
                    <td className="py-2 pl-2 text-right font-semibold text-[#b54128]">
                      {formatCurrency(row.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-[#eadfd3] bg-white p-4 sm:p-5">
          <h2 className="text-base font-semibold text-[#9e321c]">
            Distribuição por Faixa de Contribuição (Carnês)
          </h2>
          <p className="mt-0.5 text-xs text-[#6b4c43]">
            Calculada pela faixa mensal definida em cada carnê
          </p>

          <div className="mt-3 space-y-2 sm:hidden">
            {resumo.distribuicaoFaixas.map((f) => (
              <div
                key={f.label}
                className="rounded-lg border border-[#eadfd3] bg-[#faf6f0]/50 p-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#2b1410]">{f.label}</span>
                  <span className="tabular-nums font-bold text-[#9e321c]">
                    {formatCurrency(f.valorArrecadado)}
                  </span>
                </div>
                <div className="mt-1 flex justify-between text-[11px] text-[#6b4c43] tabular-nums">
                  <span>
                    {f.carnesEscolhidos} carnês · {f.parcelasPagas} parc. pagas
                  </span>
                  <span>{formatPercent(f.percentualCarnes)}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3 hidden overflow-x-auto sm:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#eadfd3] text-xs font-medium text-[#6b4c43]">
                  <th className="py-2 pr-2">Faixa Sugerida</th>
                  <th className="px-2 py-2 text-right">Carnês</th>
                  <th className="px-2 py-2 text-right">Parc. Pagas</th>
                  <th className="px-2 py-2 text-right">Arrecadado</th>
                  <th className="py-2 pl-2 text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2eae0] tabular-nums">
                {resumo.distribuicaoFaixas.map((f) => (
                  <tr key={f.label}>
                    <td className="py-2 pr-2 font-medium text-[#4a2b24]">{f.label}</td>
                    <td className="px-2 py-2 text-right">{f.carnesEscolhidos}</td>
                    <td className="px-2 py-2 text-right">{f.parcelasPagas}</td>
                    <td className="px-2 py-2 text-right font-semibold text-[#9e321c]">
                      {formatCurrency(f.valorArrecadado)}
                    </td>
                    <td className="py-2 pl-2 text-right text-[#6b4c43]">
                      {formatPercent(f.percentualCarnes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Arrecadação por Parcela (01 a 12) */}
      <section className="rounded-xl border border-[#eadfd3] bg-white p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-[#9e321c]">
              Arrecadação por Parcela (01 a 12)
            </h2>
            <p className="text-xs text-[#6b4c43]">
              Acompanhamento mês a mês da adimplência ao longo das 12 parcelas
            </p>
          </div>
        </div>

        <div className="mt-5">
          <div className="grid grid-cols-12 items-end gap-1 sm:gap-3" style={{ minHeight: 168 }}>
            {resumo.arrecadacaoPorParcela.map((item) => {
              const heightPct =
                item.valorArrecadado > 0
                  ? Math.max(8, (item.valorArrecadado / maxParcelaValor) * 100)
                  : 4;
              return (
                <div
                  key={item.parcela}
                  className="flex h-40 flex-col items-center justify-end gap-1.5"
                  title={`${item.label}: ${item.qtdPagas} pagas (${formatCurrency(item.valorArrecadado)})`}
                >
                  <span className="tabular-nums text-[11px] font-medium text-[#6b4c43]">
                    {item.qtdPagas > 0 ? item.qtdPagas : ''}
                  </span>
                  <div className="flex w-full flex-1 items-end">
                    <div
                      className={`w-full rounded-t-md transition-[height] duration-300 ${
                        item.valorArrecadado > 0 ? 'bg-[#9e321c]' : 'bg-[#efe6da]'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="tabular-nums text-xs font-medium text-[#6b4c43]">
                    {String(item.parcela).padStart(2, '0')}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#f2eae0] pt-4 text-xs sm:grid-cols-4 lg:grid-cols-6">
          {resumo.arrecadacaoPorParcela.map((p) => (
            <div
              key={p.parcela}
              className="flex items-center justify-between rounded-md bg-[#faf6f0] px-2.5 py-1.5 tabular-nums"
            >
              <span className="font-medium text-[#6b4c43]">{p.label}</span>
              <span className="font-semibold text-[#9e321c]">
                {formatCurrency(p.valorArrecadado)}
              </span>
            </div>
          ))}
        </div>
      </section>

      {configModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !savingCfg && setConfigModalOpen(false)}
        >
          <div
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-[#eadfd3] bg-white pb-[env(safe-area-inset-bottom,0px)] shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-[#9e321c] px-5 py-4 text-white">
              <h2 className="font-display text-lg font-bold">
                Ajustes Operacionais da Campanha
              </h2>
              <button
                type="button"
                onClick={() => setConfigModalOpen(false)}
                className="rounded p-1 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveOperacionalConfig} className="space-y-3.5 p-5">
              {metaError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {metaError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                  Nome da Campanha
                </label>
                <input
                  type="text"
                  value={cfgNome}
                  onChange={(e) => setCfgNome(e.target.value)}
                  className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                    Meta do projeto (R$)
                  </label>
                  <input
                    type="number"
                    min={100}
                    step="100"
                    value={cfgMeta}
                    onChange={(e) => setCfgMeta(e.target.value)}
                    className="tabular-nums w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                    Dias p/ atraso
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={cfgDias}
                    onChange={(e) => setCfgDias(e.target.value)}
                    className="tabular-nums w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                  Chave Pix Oficial da Campanha
                </label>
                <input
                  type="text"
                  value={cfgPix}
                  onChange={(e) => setCfgPix(e.target.value)}
                  placeholder="CNPJ, e-mail ou telefone Pix"
                  className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[#2b1410]">
                <input
                  type="checkbox"
                  checked={cfgPublico}
                  onChange={(e) => setCfgPublico(e.target.checked)}
                  className="rounded border-[#d6c5b3]"
                />
                Exibir painel público de transparência (?publico=1)
              </label>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setConfigModalOpen(false)}
                  className="rounded-lg border border-[#d6c5b3] px-4 py-2 text-xs font-semibold text-[#2b1410]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingCfg}
                  className="rounded-lg bg-[#9e321c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
                >
                  {savingCfg ? 'Salvando…' : 'Salvar Alterações'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

