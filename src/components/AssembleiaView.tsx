import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Coins,
  Maximize2,
  Minimize2,
  Moon,
  Presentation,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Campanha,
  CarneComputado,
  CategoriaDespesa,
  DespesaObra,
  IngressoExtra,
  LancamentoCarne,
  ResumoGeralComputado,
} from '../types/domain';
import { formatCurrency, formatPercent } from '../utils/formatters';

interface AssembleiaViewProps {
  campanha: Campanha;
  carnes: CarneComputado[];
  lancamentos: LancamentoCarne[];
  extras: IngressoExtra[];
  despesas: DespesaObra[];
  resumo: ResumoGeralComputado;
  onPresentationChange?: (active: boolean) => void;
}

type OrigemFilter = 'tudo' | 'carnes' | 'extra';
type DonutMode = 'origem' | 'repasse';

export function AssembleiaView({
  campanha,
  carnes,
  lancamentos,
  extras,
  despesas,
  resumo,
  onPresentationChange,
}: AssembleiaViewProps) {
  const [origemFilter, setOrigemFilter] = useState<OrigemFilter>('tudo');
  const [ateParcela, setAteParcela] = useState<number>(campanha.totalParcelas || 12);
  const [selectedParcela, setSelectedParcela] = useState<number | null>(null);
  const [donutMode, setDonutMode] = useState<DonutMode>('origem');
  const [hoveredSlice, setHoveredSlice] = useState<number | null>(null);
  const [presentationMode, setPresentationMode] = useState(false);
  const [projectionDark, setProjectionDark] = useState(false);
  const [selectedMesKey, setSelectedMesKey] = useState<string | null>(null);
  const [selectedCategoriaDespesa, setSelectedCategoriaDespesa] =
    useState<CategoriaDespesa | null>(null);

  const DESPESA_CORES: Record<CategoriaDespesa, string> = {
    'Energia Solar': '#d6942a',
    'Ar-Condicionado': '#0f766e',
    'Material Elétrico': '#9e321c',
    'Mão de Obra': '#742010',
    Outros: '#8a6d63',
  };

  const selectedMesData = useMemo(
    () => resumo.fluxoCaixaMensal.find((m) => m.mesKey === selectedMesKey) ?? null,
    [resumo.fluxoCaixaMensal, selectedMesKey],
  );

  const selectedCatData = useMemo(
    () =>
      resumo.despesasPorCategoria.find((d) => d.categoria === selectedCategoriaDespesa) ?? null,
    [resumo.despesasPorCategoria, selectedCategoriaDespesa],
  );

  const maxFluxoValor = useMemo(() => {
    const vals = [
      ...resumo.fluxoCaixaMensal.flatMap((m) => [m.totalEntradas, m.totalDespesas]),
      ...resumo.projecaoMeta.projecaoProximos3Meses.map((p) => p.entradaProjetada),
      1,
    ];
    return Math.max(...vals);
  }, [resumo.fluxoCaixaMensal, resumo.projecaoMeta.projecaoProximos3Meses]);

  // Saldo disponível do lote para leitura executiva
  const disponiveisCount = resumo.statusContagem.disponivel;

  useEffect(() => {
    const handleFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      setPresentationMode(active);
      onPresentationChange?.(active);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      onPresentationChange?.(false);
    };
  }, [onPresentationChange]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setPresentationMode(true);
        onPresentationChange?.(true);
      } else {
        await document.exitFullscreen();
        setPresentationMode(false);
        onPresentationChange?.(false);
      }
    } catch {
      setPresentationMode((prev) => {
        const next = !prev;
        onPresentationChange?.(next);
        return next;
      });
    }
  };

  // Parcelas filtradas dinamicamente até `ateParcela`
  const lancamentosRecortados = useMemo(
    () => lancamentos.filter((l) => l.numeroParcela <= ateParcela),
    [lancamentos, ateParcela],
  );

  const metricsFiltradas = useMemo(() => {
    const carnesPix =
      origemFilter === 'extra'
        ? 0
        : lancamentosRecortados
            .filter((l) => l.formaRepasse === 'Pix')
            .reduce((s, l) => s + l.valorPago, 0);
    const carnesDin =
      origemFilter === 'extra'
        ? 0
        : lancamentosRecortados
            .filter((l) => l.formaRepasse === 'Dinheiro')
            .reduce((s, l) => s + l.valorPago, 0);

    const extraPix =
      origemFilter === 'carnes'
        ? 0
        : extras
            .filter((e) => e.formaRepasse === 'Pix')
            .reduce((s, e) => s + e.valor, 0);
    const extraDin =
      origemFilter === 'carnes'
        ? 0
        : extras
            .filter((e) => e.formaRepasse === 'Dinheiro')
            .reduce((s, e) => s + e.valor, 0);

    const totalCarnes = carnesPix + carnesDin;
    const totalExtra = extraPix + extraDin;
    const totalPix = carnesPix + extraPix;
    const totalDin = carnesDin + extraDin;
    const totalArrecadado = totalCarnes + totalExtra;
    const totalDespesas = despesas.reduce((s, d) => s + d.valor, 0);
    const meta = campanha.metaValor;
    const faltaMeta = Math.max(0, meta - totalArrecadado);
    const pctMeta = meta > 0 ? totalArrecadado / meta : 0;

    return {
      totalCarnes,
      totalExtra,
      totalPix,
      totalDin,
      totalArrecadado,
      totalDespesas,
      saldoLiquido: totalArrecadado - totalDespesas,
      faltaMeta,
      pctMeta,
    };
  }, [lancamentosRecortados, extras, despesas, origemFilter, campanha.metaValor]);

  // Série mensal/parcelas 1..totalParcelas com acumulado para o gráfico dinâmico
  const serieParcelas = useMemo(() => {
    const totalP = campanha.totalParcelas || 12;
    let acumulado = 0;
    return Array.from({ length: totalP }, (_, idx) => {
      const parcela = idx + 1;
      const inRange = parcela <= ateParcela && origemFilter !== 'extra';
      const rows = inRange
        ? lancamentos.filter((l) => l.numeroParcela === parcela)
        : [];
      const valor = rows.reduce((s, l) => s + l.valorPago, 0);
      const qtdPagas = new Set(rows.map((r) => r.carneId)).size;
      acumulado += valor;
      return {
        parcela,
        label: `P${String(parcela).padStart(2, '0')}`,
        valor,
        qtdPagas,
        acumulado,
        emRecorte: parcela <= ateParcela,
      };
    });
  }, [lancamentos, campanha.totalParcelas, ateParcela, origemFilter]);

  const maxValorParcela = Math.max(1, ...serieParcelas.map((s) => s.valor));
  const maxAcumuladoOuMeta = Math.max(
    1,
    campanha.metaValor,
    ...serieParcelas.map((s) => s.acumulado),
  );

  // Potencial já contratado nos carnês ativos (não devolvidos/desistência)
  const potencialAtivos = useMemo(() => {
    const ativos = carnes.filter(
      (c) =>
        Boolean(c.contribuinteNome.trim()) &&
        !c.statusManual.trim(),
    );
    const mensalContratado = ativos.reduce(
      (s, c) => s + (c.valorSugerido ?? 0),
      0,
    );
    const total12xContratado = ativos.reduce((s, c) => s + c.previsao12x, 0);
    const jaPagoDosAtivos = ativos.reduce((s, c) => s + c.totalPago, 0);
    const faltaReceberDosAtivos = Math.max(0, total12xContratado - jaPagoDosAtivos);

    return {
      qtdAtivos: ativos.length,
      mensalContratado,
      total12xContratado,
      jaPagoDosAtivos,
      faltaReceberDosAtivos,
    };
  }, [carnes]);

  // Donut data
  const donutSlices = useMemo(() => {
    if (donutMode === 'origem') {
      const total = Math.max(1, metricsFiltradas.totalArrecadado);
      return [
        {
          label: 'Carnês dos Contribuintes',
          valor: metricsFiltradas.totalCarnes,
          pct: metricsFiltradas.totalCarnes / total,
          color: '#9e321c',
        },
        {
          label: 'Ingressos Extra-Carnê',
          valor: metricsFiltradas.totalExtra,
          pct: metricsFiltradas.totalExtra / total,
          color: '#d6942a',
        },
      ];
    }
    const total = Math.max(1, metricsFiltradas.totalArrecadado);
    return [
      {
        label: 'Transferências Pix',
        valor: metricsFiltradas.totalPix,
        pct: metricsFiltradas.totalPix / total,
        color: '#9e321c',
      },
      {
        label: 'Dinheiro em Espécie',
        valor: metricsFiltradas.totalDin,
        pct: metricsFiltradas.totalDin / total,
        color: '#f2cb16',
      },
    ];
  }, [donutMode, metricsFiltradas]);

  // Parcelas destacadas no gráfico (hover/click ou última com movimento)
  const parcelaEmFoco = useMemo(() => {
    if (selectedParcela !== null) {
      return serieParcelas.find((s) => s.parcela === selectedParcela) ?? null;
    }
    const reversed = [...serieParcelas].reverse();
    return reversed.find((s) => s.valor > 0) ?? serieParcelas[0] ?? null;
  }, [selectedParcela, serieParcelas]);

  // Segmentos da barra da meta
  const metaDenominator = Math.max(1, campanha.metaValor);
  const pctBarraCarnes = Math.min(
    100,
    (metricsFiltradas.totalCarnes / metaDenominator) * 100,
  );
  const pctBarraExtra = Math.min(
    100 - pctBarraCarnes,
    (metricsFiltradas.totalExtra / metaDenominator) * 100,
  );

  // Cálculo de arcos SVG para Donut
  const radius = 56;
  const circumference = 2 * Math.PI * radius;

  const pctCarnesVendidos =
    campanha.qtdCarnes > 0 ? resumo.carnesEntregues / campanha.qtdCarnes : 0;

  // Análise de dados para tomada de decisão na Assembleia (ritmo, ticket médio e cobertura real)
  const analiseDados = useMemo(() => {
    const ativos = carnes.filter(
      (c) => Boolean(c.contribuinteNome.trim()) && !c.statusManual.trim(),
    );
    const parcelasEsperadasAteCorte = ativos.length * Math.max(1, ateParcela);
    const parcelasPagasAteCorte = lancamentosRecortados.length;
    const adimplenciaCorte =
      parcelasEsperadasAteCorte > 0
        ? Math.min(1, parcelasPagasAteCorte / parcelasEsperadasAteCorte)
        : 0;
    const ticketMedioMensal =
      potencialAtivos.qtdAtivos > 0
        ? potencialAtivos.mensalContratado / potencialAtivos.qtdAtivos
        : 0;
    const mediaArrecadadoPorAtivo =
      potencialAtivos.qtdAtivos > 0
        ? potencialAtivos.jaPagoDosAtivos / potencialAtivos.qtdAtivos
        : 0;
    const melhorParcela = serieParcelas
      .filter((s) => s.emRecorte && s.valor > 0)
      .reduce<(typeof serieParcelas)[number] | null>(
        (best, curr) => (!best || curr.valor > best.valor ? curr : best),
        null,
      );
    const lacunaAposAtivos = Math.max(
      0,
      metricsFiltradas.faltaMeta - potencialAtivos.faltaReceberDosAtivos,
    );
    const folgaAposAtivos = Math.max(
      0,
      potencialAtivos.faltaReceberDosAtivos - metricsFiltradas.faltaMeta,
    );
    const novosCarnes50 = lacunaAposAtivos > 0 ? Math.ceil(lacunaAposAtivos / 600) : 0;
    const novosCarnes100 = lacunaAposAtivos > 0 ? Math.ceil(lacunaAposAtivos / 1200) : 0;

    return {
      adimplenciaCorte,
      parcelasPagasAteCorte,
      parcelasEsperadasAteCorte,
      ticketMedioMensal,
      mediaArrecadadoPorAtivo,
      melhorParcela,
      lacunaAposAtivos,
      folgaAposAtivos,
      novosCarnes50,
      novosCarnes100,
    };
  }, [
    carnes,
    lancamentosRecortados,
    ateParcela,
    potencialAtivos,
    serieParcelas,
    metricsFiltradas.faltaMeta,
  ]);

  return (
    <div
      data-projection-dark={projectionDark ? 'true' : undefined}
      className={`space-y-6 transition-colors duration-200 ${
        presentationMode
          ? 'min-h-dvh rounded-2xl p-4 sm:p-6'
          : projectionDark
            ? 'rounded-2xl p-4 sm:p-6'
            : ''
      } ${!projectionDark && presentationMode ? 'bg-[#faf6f0]' : ''}`}
    >
      {/* Cabeçalho Executivo para Assembleia */}
      <section className="overflow-hidden rounded-2xl border border-[#eadfd3] bg-white shadow-sm">
        <div className="h-2 w-full bg-[#f2cb16]" />
        <div className="bg-[#9e321c] px-6 py-5 text-white">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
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
                  <Presentation className="h-5 w-5" />
                  <span className="text-xs font-bold tracking-wider uppercase">
                    Painel Dinâmico para Assembleia — {campanha.paroquiaNome}
                  </span>
                </div>
                <h1 className="font-display mt-1 text-2xl font-bold text-white sm:text-3xl">
                  {campanha.nome}
                </h1>
                <p className="mt-1 text-xs text-amber-100 sm:text-sm">
                  Indicadores executivos em tempo real para prestação de contas (sem exposição de
                  nomes ou telefones pessoais).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setProjectionDark((v) => !v)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-white/30 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"
                title="Alternar alto contraste para projetor/TV"
              >
                {projectionDark ? (
                  <>
                    <Sun className="h-4 w-4 text-[#f2cb16]" />
                    Modo Claro
                  </>
                ) : (
                  <>
                    <Moon className="h-4 w-4 text-[#f2cb16]" />
                    Modo Projeção Escuro
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#f2cb16] px-4 py-2 text-xs font-bold text-[#2b1410] hover:bg-[#e5be10]"
              >
                {presentationMode ? (
                  <>
                    <Minimize2 className="h-4 w-4" />
                    Sair do Modo Apresentação
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-4 w-4" />
                    Projetar em Tela Cheia
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Barra de Filtros Dinâmicos */}
        <div className="flex flex-col gap-3 border-t border-[#eadfd3] bg-[#faf6f0] px-6 py-3.5 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#742010]">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Recorte:
            </span>
            {(
              [
                { id: 'tudo', label: 'Visão Completa' },
                { id: 'carnes', label: 'Somente Carnês' },
                { id: 'extra', label: 'Somente Extra-Carnê' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setOrigemFilter(opt.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  origemFilter === opt.id
                    ? 'bg-[#9e321c] text-white'
                    : 'border border-[#d6c5b3] bg-white text-[#2b1410] hover:bg-[#fdf6dc]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <label className="text-xs font-medium text-[#6b4c43]">
              Considerar até a parcela:
            </label>
            <input
              type="range"
              min={1}
              max={campanha.totalParcelas || 12}
              value={ateParcela}
              onChange={(e) => {
                setAteParcela(Number(e.target.value));
                setSelectedParcela(null);
              }}
              className="w-28 accent-[#9e321c]"
            />
            <span className="rounded-md bg-[#9e321c] px-2.5 py-1 text-xs font-bold text-white tabular-nums">
              {String(ateParcela).padStart(2, '0')}/{campanha.totalParcelas}
            </span>
          </div>
        </div>
      </section>

      {/* Banner de Cross-Filter Ativo */}
      {(selectedMesData || selectedCatData || selectedParcela !== null) && (
        <div className="anim-fade-in flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6942a] bg-[#fdf6dc] px-4 py-2.5 text-xs text-[#742010]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold uppercase tracking-wide">Filtro ativo:</span>
            {selectedMesData && (
              <span className="rounded-full bg-[#9e321c] px-2.5 py-0.5 font-semibold text-white">
                Mês {selectedMesData.label} · Entradas {formatCurrency(selectedMesData.totalEntradas)} · Saldo {formatCurrency(selectedMesData.saldoMes)}
              </span>
            )}
            {selectedCatData && (
              <span className="rounded-full bg-[#742010] px-2.5 py-0.5 font-semibold text-white">
                Despesa: {selectedCatData.categoria} ({formatCurrency(selectedCatData.valor)})
              </span>
            )}
            {selectedParcela !== null && (
              <span className="rounded-full bg-[#d6942a] px-2.5 py-0.5 font-semibold text-[#2b1410]">
                Parcela {String(selectedParcela).padStart(2, '0')}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedMesKey(null);
              setSelectedCategoriaDespesa(null);
              setSelectedParcela(null);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[#d6c5b3] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#742010] hover:bg-[#faf6f0]"
          >
            <X className="h-3.5 w-3.5" />
            Limpar filtro
          </button>
        </div>
      )}

      {/* 4 KPIs Principais para a Assembleia */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* 1. Carnês vendidos */}
        <div className="rounded-xl border border-[#eadfd3] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#6b4c43] uppercase">
              Carnês Já Vendidos
            </span>
            <BookOpen className="h-4 w-4 text-[#9e321c]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums text-3xl font-bold text-[#742010]">
              {resumo.carnesEntregues}
            </span>
            <span className="text-sm font-medium text-[#6b4c43]">
              de {campanha.qtdCarnes} ({formatPercent(pctCarnesVendidos)})
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#eadfd3]">
            <div
              className="h-full rounded-full bg-[#9e321c] transition-[width] duration-300"
              style={{ width: `${Math.min(100, pctCarnesVendidos * 100)}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-[#6b4c43]">
            <strong className="text-[#9e321c]">{disponiveisCount} disponíveis</strong> para novos
            fiéis · {resumo.statusContagem.quitado} quitados
          </p>
        </div>

        {/* 2. Total arrecadado */}
        <div className="rounded-xl border border-[#eadfd3] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#6b4c43] uppercase">
              Total Já Arrecadado
            </span>
            <Coins className="h-4 w-4 text-[#d6942a]" />
          </div>
          <p className="tabular-nums mt-2 text-3xl font-bold text-[#9e321c]">
            {formatCurrency(metricsFiltradas.totalArrecadado)}
          </p>
          <p className="mt-2 text-xs text-[#6b4c43]">
            Pix:{' '}
            <strong className="text-[#2b1410]">
              {formatCurrency(metricsFiltradas.totalPix)}
            </strong>{' '}
            · Dinheiro:{' '}
            <strong className="text-[#2b1410]">
              {formatCurrency(metricsFiltradas.totalDin)}
            </strong>
          </p>
          <p className="mt-1 text-xs text-emerald-800 font-medium">
            Saldo líquido (após {formatCurrency(metricsFiltradas.totalDespesas)} de despesas):{' '}
            <span className="tabular-nums font-bold">
              {formatCurrency(metricsFiltradas.saldoLiquido)}
            </span>
          </p>
        </div>

        {/* 3. Quanto falta para a meta */}
        <div className="rounded-xl border border-[#eadfd3] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#6b4c43] uppercase">
              Falta para Atingir a Meta
            </span>
            <Target className="h-4 w-4 text-[#9e321c]" />
          </div>
          <p
            className={`tabular-nums mt-2 text-3xl font-bold ${
              metricsFiltradas.faltaMeta <= 0 ? 'text-emerald-700' : 'text-[#b92b1d]'
            }`}
          >
            {metricsFiltradas.faltaMeta <= 0
              ? 'Meta atingida!'
              : formatCurrency(metricsFiltradas.faltaMeta)}
          </p>
          <p className="mt-2 text-xs text-[#6b4c43]">
            Meta desejada:{' '}
            <strong className="tabular-nums text-[#2b1410]">
              {formatCurrency(campanha.metaValor)}
            </strong>
          </p>
          <p className="mt-1 text-xs font-semibold text-[#742010]">
            Progresso atual: {formatPercent(metricsFiltradas.pctMeta)} concluído
          </p>
        </div>

        {/* 4. Potencial contratado dos carnês já vendidos */}
        <div className="rounded-xl border border-[#eadfd3] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#6b4c43] uppercase">
              A Receber dos Carnês Ativos
            </span>
            <TrendingUp className="h-4 w-4 text-[#d6942a]" />
          </div>
          <p className="tabular-nums mt-2 text-3xl font-bold text-[#742010]">
            {formatCurrency(potencialAtivos.faltaReceberDosAtivos)}
          </p>
          <p className="mt-2 text-xs text-[#6b4c43]">
            Previsão 12x dos {potencialAtivos.qtdAtivos} carnês ativos:{' '}
            <strong className="tabular-nums text-[#2b1410]">
              {formatCurrency(potencialAtivos.total12xContratado)}
            </strong>
          </p>
          <p className="mt-1 text-xs text-[#6b4c43]">
            Entrada mensal prevista:{' '}
            <strong className="tabular-nums text-[#9e321c]">
              {formatCurrency(potencialAtivos.mensalContratado)}/mês
            </strong>
          </p>
        </div>
      </section>

      {/* Termômetro Segmentado da Meta */}
      <section className="rounded-xl border border-[#eadfd3] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#742010]">
              Composição Rumo à Meta Desejada ({formatCurrency(campanha.metaValor)})
            </h2>
            <p className="text-xs text-[#6b4c43]">
              Veja quanto da meta já foi coberto por Carnês, quanto veio de Extra-Carnê e o saldo
              restante.
            </p>
          </div>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#2b1410]">
                <span className="h-3 w-3 rounded-sm bg-[#9e321c]" />
                Carnês ({formatCurrency(metricsFiltradas.totalCarnes)})
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[#2b1410]">
                <span className="h-3 w-3 rounded-sm bg-[#d6942a]" />
                Extra-Carnê ({formatCurrency(metricsFiltradas.totalExtra)})
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[#6b4c43]">
                <span className="h-3 w-3 rounded-sm bg-[#eadfd3]" />
                Restante ({formatCurrency(metricsFiltradas.faltaMeta)})
              </span>
            </div>
          </div>

          <div className="mt-4 flex h-6 w-full overflow-hidden rounded-full bg-[#eadfd3]">
            <div
              className="flex items-center justify-center bg-[#9e321c] text-[11px] font-bold text-white transition-[width] duration-500"
              style={{ width: `${pctBarraCarnes}%` }}
              title={`Carnês: ${formatCurrency(metricsFiltradas.totalCarnes)}`}
            >
              {pctBarraCarnes >= 8 ? `${pctBarraCarnes.toFixed(0)}%` : ''}
            </div>
            <div
              className="flex items-center justify-center bg-[#d6942a] text-[11px] font-bold text-[#2b1410] transition-[width] duration-500"
              style={{ width: `${pctBarraExtra}%` }}
              title={`Extra-Carnê: ${formatCurrency(metricsFiltradas.totalExtra)}`}
            >
              {pctBarraExtra >= 8 ? `${pctBarraExtra.toFixed(0)}%` : ''}
            </div>
          </div>
      </section>

      {/* Análise de Dados & Projeções Executivas */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-[#eadfd3] bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#6b4c43] uppercase">
              Adimplência e Ticket Médio
            </span>
            <Activity className="h-4 w-4 text-[#9e321c]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums text-2xl font-bold text-[#742010]">
              {formatPercent(analiseDados.adimplenciaCorte)}
            </span>
            <span className="text-xs text-[#6b4c43]">
              ({analiseDados.parcelasPagasAteCorte}/{analiseDados.parcelasEsperadasAteCorte} parc.
              até P{String(ateParcela).padStart(2, '0')})
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#6b4c43]">
            Ticket mensal médio:{' '}
            <strong className="tabular-nums text-[#9e321c]">
              {formatCurrency(analiseDados.ticketMedioMensal)}
            </strong>{' '}
            · Recebido/carnê:{' '}
            <strong className="tabular-nums text-[#2b1410]">
              {formatCurrency(analiseDados.mediaArrecadadoPorAtivo)}
            </strong>
          </p>
        </div>

        <div className="rounded-xl border border-[#eadfd3] bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#6b4c43] uppercase">
              Melhor Parcela do Recorte
            </span>
            <BarChart3 className="h-4 w-4 text-[#d6942a]" />
          </div>
          {analiseDados.melhorParcela ? (
            <>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="tabular-nums text-2xl font-bold text-[#9e321c]">
                  {formatCurrency(analiseDados.melhorParcela.valor)}
                </span>
                <span className="rounded-md bg-[#fdf6dc] px-2 py-0.5 text-xs font-bold text-[#742010]">
                  Parcela {String(analiseDados.melhorParcela.parcela).padStart(2, '0')}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[#6b4c43]">
                Pico com{' '}
                <strong className="text-[#2b1410]">
                  {analiseDados.melhorParcela.qtdPagas} carnê(s)
                </strong>{' '}
                contribuindo no mês.
              </p>
            </>
          ) : (
            <p className="mt-2 text-xs text-[#6b4c43]">
              Aguardando os primeiros lançamentos neste recorte de parcelas.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-[#eadfd3] bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#6b4c43] uppercase">
              Cobertura Contratada vs Meta
            </span>
            <Target className="h-4 w-4 text-[#9e321c]" />
          </div>
          {metricsFiltradas.faltaMeta <= 0 ? (
            <p className="mt-2 text-sm font-bold text-emerald-700">
              Meta 100% superada neste recorte!
            </p>
          ) : analiseDados.lacunaAposAtivos <= 0 ? (
            <>
              <p className="mt-2 text-sm font-bold text-emerald-800">
                Os carnês ativos já cobrem a meta!
              </p>
              <p className="mt-1.5 text-xs text-[#6b4c43]">
                Quitando as parcelas restantes dos carnês atuais, projeta-se folga de{' '}
                <strong className="tabular-nums text-emerald-800">
                  {formatCurrency(analiseDados.folgaAposAtivos)}
                </strong>
                .
              </p>
            </>
          ) : (
            <>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="tabular-nums text-2xl font-bold text-[#b92b1d]">
                  {formatCurrency(analiseDados.lacunaAposAtivos)}
                </span>
                <span className="text-xs text-[#6b4c43]">além dos ativos</span>
              </div>
              <p className="mt-1.5 text-xs text-[#6b4c43]">
                Equivale a aprox.{' '}
                <strong className="text-[#742010]">{analiseDados.novosCarnes50} carnês</strong> de
                R$ 50/mês ou{' '}
                <strong className="text-[#742010]">{analiseDados.novosCarnes100}</strong> de R$
                100/mês (ou extra-carnê).
              </p>
            </>
          )}
        </div>
      </section>

      {/* Linha Principal de Gráficos Dinâmicos */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Gráfico 1: Evolução por Parcela + Linha Acumulada vs Meta (SVG Interativo) */}
        <div className="rounded-xl border border-[#eadfd3] bg-white p-4 sm:p-5 lg:col-span-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-[#742010]">
                <BarChart3 className="h-5 w-5 text-[#9e321c]" />
                Evolução Dinâmica por Parcela e Curva Acumulada vs Meta
              </h2>
              <p className="text-xs text-[#6b4c43]">
                Passe o mouse ou clique em qualquer parcela para detalhar o mês na Assembleia.
              </p>
            </div>
            {parcelaEmFoco && (
              <div className="rounded-lg border border-[#d6942a]/50 bg-[#fdf6dc] px-3 py-1.5 text-xs text-[#742010]">
                <strong>Parcela {String(parcelaEmFoco.parcela).padStart(2, '0')}:</strong>{' '}
                {parcelaEmFoco.qtdPagas} carnês ·{' '}
                <strong className="tabular-nums">{formatCurrency(parcelaEmFoco.valor)}</strong>{' '}
                (Acum.: <strong className="tabular-nums">{formatCurrency(parcelaEmFoco.acumulado)}</strong>)
              </div>
            )}
          </div>

          <div className="mt-5">
            <div className="relative w-full">
              {/* Linha da Meta no topo proporcional */}
              <svg
                viewBox="0 0 600 185"
                className="h-auto w-full overflow-visible"
                preserveAspectRatio="xMidYMid meet"
                role="img"
                aria-label="Gráfico de evolução da arrecadação por parcela e linha acumulada até a meta"
              >
                {/* Linha tracejada indicando Meta proporcional */}
                {(() => {
                  const metaY =
                    160 - (campanha.metaValor / maxAcumuladoOuMeta) * 140;
                  return (
                    <g>
                      <line
                        x1="0"
                        y1={metaY}
                        x2="600"
                        y2={metaY}
                        stroke="#b92b1d"
                        strokeDasharray="5 5"
                        strokeWidth="1.5"
                      />
                      <text
                        x="596"
                        y={Math.max(12, metaY - 5)}
                        textAnchor="end"
                        fill="#b92b1d"
                        fontSize="10"
                        fontWeight="bold"
                      >
                        Meta: {formatCurrency(campanha.metaValor)}
                      </text>
                    </g>
                  );
                })()}

                {/* Barras das Parcelas */}
                {serieParcelas.map((item, idx) => {
                  const colW = 600 / serieParcelas.length;
                  const barW = Math.min(28, colW * 0.56);
                  const x = idx * colW + (colW - barW) / 2;
                  const barH =
                    item.valor > 0
                      ? Math.max(6, (item.valor / maxValorParcela) * 120)
                      : 3;
                  const y = 160 - barH;
                  const isFocused = parcelaEmFoco?.parcela === item.parcela;

                  return (
                    <g
                      key={item.parcela}
                      role="button"
                      tabIndex={0}
                      aria-label={`Parcela ${String(item.parcela).padStart(2, '0')}: ${formatCurrency(item.valor)}`}
                      className="cursor-pointer focus:outline-none"
                      onMouseEnter={() => setSelectedParcela(item.parcela)}
                      onFocus={() => setSelectedParcela(item.parcela)}
                      onClick={() => setSelectedParcela(item.parcela)}
                    >
                      <rect
                        x={idx * colW}
                        y={0}
                        width={colW}
                        height={180}
                        fill="transparent"
                      />
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={barH}
                        rx="4"
                        fill={
                          !item.emRecorte
                            ? '#eadfd3'
                            : isFocused
                              ? '#9e321c'
                              : item.valor > 0
                                ? '#d6942a'
                                : '#eadfd3'
                        }
                      />
                      <text
                        x={x + barW / 2}
                        y="175"
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight={isFocused ? 'bold' : 'normal'}
                        fill={isFocused ? '#742010' : '#6b4c43'}
                      >
                        {String(item.parcela).padStart(2, '0')}
                      </text>
                    </g>
                  );
                })}

                {/* Linha Curva Acumulada (Dourado/Carmim forte) */}
                {(() => {
                  const activePoints = serieParcelas.filter((s) => s.emRecorte);
                  if (activePoints.length < 2) return null;
                  const colW = 600 / serieParcelas.length;
                  const pointsStr = activePoints
                    .map((item, idx) => {
                      const cx = idx * colW + colW / 2;
                      const cy = 160 - (item.acumulado / maxAcumuladoOuMeta) * 140;
                      return `${cx},${cy}`;
                    })
                    .join(' ');
                  return (
                    <>
                      <polyline
                        fill="none"
                        stroke="#742010"
                        strokeWidth="2.5"
                        strokeLinejoin="round"
                        points={pointsStr}
                      />
                      {activePoints.map((item, idx) => {
                        const cx = idx * colW + colW / 2;
                        const cy = 160 - (item.acumulado / maxAcumuladoOuMeta) * 140;
                        const isFocused = parcelaEmFoco?.parcela === item.parcela;
                        return (
                          <circle
                            key={item.parcela}
                            cx={cx}
                            cy={cy}
                            r={isFocused ? 5 : 3.2}
                            fill={isFocused ? '#f2cb16' : '#742010'}
                            stroke="#ffffff"
                            strokeWidth="1.5"
                            className="cursor-pointer"
                            onMouseEnter={() => setSelectedParcela(item.parcela)}
                            onClick={() => setSelectedParcela(item.parcela)}
                          />
                        );
                      })}
                    </>
                  );
                })()}
              </svg>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-5 text-[11px] text-[#6b4c43]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#d6942a]" /> Arrecadado na parcela
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-[#742010]" /> Linha acumulada
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 border-b border-dashed border-[#b92b1d]" /> Meta da
                campanha
              </span>
            </div>
          </div>
        </div>

        {/* Gráfico 2: Donut Interativo (Origem & Pix vs Dinheiro) */}
        <div className="flex flex-col justify-between rounded-xl border border-[#eadfd3] bg-white p-5 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#742010]">Distribuição</h2>
            <div className="inline-flex rounded-lg border border-[#d6c5b3] bg-[#faf6f0] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setDonutMode('origem');
                  setHoveredSlice(null);
                }}
                className={`rounded-md px-2.5 py-1 font-semibold ${
                  donutMode === 'origem' ? 'bg-[#9e321c] text-white' : 'text-[#6b4c43]'
                }`}
              >
                Origem
              </button>
              <button
                type="button"
                onClick={() => {
                  setDonutMode('repasse');
                  setHoveredSlice(null);
                }}
                className={`rounded-md px-2.5 py-1 font-semibold ${
                  donutMode === 'repasse' ? 'bg-[#9e321c] text-white' : 'text-[#6b4c43]'
                }`}
              >
                Pix / Dinheiro
              </button>
            </div>
          </div>

          <div className="my-4 flex flex-col items-center">
            <div className="relative h-40 w-40">
              <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#eadfd3"
                  strokeWidth="18"
                />
                {(() => {
                  let accumulatedLen = 0;
                  return donutSlices.map((slice, idx) => {
                    const segLen = slice.pct * circumference;
                    const dashArray = `${segLen} ${circumference}`;
                    const dashOffset = -accumulatedLen;
                    accumulatedLen += segLen;
                    const active = hoveredSlice === idx;
                    return (
                      <circle
                        key={slice.label}
                        cx="70"
                        cy="70"
                        r={radius}
                        fill="none"
                        stroke={slice.color}
                        strokeWidth={active ? 22 : 18}
                        strokeDasharray={dashArray}
                        strokeDashoffset={dashOffset}
                        className="cursor-pointer transition-[stroke-width] duration-300"
                        onMouseEnter={() => setHoveredSlice(idx)}
                        onMouseLeave={() => setHoveredSlice(null)}
                      />
                    );
                  });
                })()}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[11px] font-medium text-[#6b4c43]">
                  {hoveredSlice !== null ? donutSlices[hoveredSlice]?.label : 'Total no filtro'}
                </span>
                <span className="tabular-nums text-sm font-bold text-[#742010]">
                  {hoveredSlice !== null
                    ? formatPercent(donutSlices[hoveredSlice]?.pct ?? 0)
                    : formatCurrency(metricsFiltradas.totalArrecadado)}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {donutSlices.map((slice, idx) => (
              <button
                key={slice.label}
                type="button"
                onMouseEnter={() => setHoveredSlice(idx)}
                onMouseLeave={() => setHoveredSlice(null)}
                onClick={() => setHoveredSlice((prev) => (prev === idx ? null : idx))}
                className={`flex w-full cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                  hoveredSlice === idx
                    ? 'border-[#9e321c] bg-[#fdf6dc]'
                    : 'border-[#eadfd3] bg-[#faf6f0]'
                }`}
              >
                <span className="flex items-center gap-2 font-medium text-[#2b1410]">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: slice.color }}
                  />
                  {slice.label}
                </span>
                <span className="tabular-nums font-bold text-[#742010]">
                  {formatCurrency(slice.valor)} ({formatPercent(slice.pct)})
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Segunda Linha: Faixas de Carnês + Situação do Talão + Síntese Rápida */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Faixas de contribuição + Saúde do talão */}
        <div className="space-y-5 rounded-xl border border-[#eadfd3] bg-white p-5 lg:col-span-6">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#742010]">
              <Award className="h-5 w-5 text-[#d6942a]" />
              Adesão por Faixa de Valor Mensal
            </h2>
            <p className="text-xs text-[#6b4c43]">
              Quantos carnês foram assumidos em cada faixa e o quanto já renderam.
            </p>
          </div>

          <div className="space-y-3">
            {resumo.distribuicaoFaixas.map((f) => {
              const barPct =
                resumo.carnesEntregues > 0
                  ? (f.carnesEscolhidos / resumo.carnesEntregues) * 100
                  : 0;
              return (
                <div key={f.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#2b1410]">{f.label}</span>
                    <span className="tabular-nums text-[#6b4c43]">
                      <strong className="text-[#742010]">{f.carnesEscolhidos} carnês</strong> ·{' '}
                      {f.parcelasPagas} parc. ·{' '}
                      <strong className="text-[#9e321c]">
                        {formatCurrency(f.valorArrecadado)}
                      </strong>
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#eadfd3]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#9e321c] to-[#d6942a]"
                      style={{ width: `${Math.min(100, barPct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Situação resumida dos 100 carnês */}
          <div className="border-t border-[#eadfd3] pt-4">
            <h3 className="mb-2.5 text-xs font-bold tracking-wide text-[#742010] uppercase">
              Situação dos {campanha.qtdCarnes} Carnês na Comunidade
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
              {[
                { label: 'Quitados (12/12)', val: resumo.statusContagem.quitado, tone: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
                { label: 'Faltando 1 parcela', val: resumo.statusContagem.faltando_1, tone: 'bg-amber-50 text-amber-900 border-amber-200' },
                { label: 'Em andamento', val: resumo.statusContagem.parcial, tone: 'bg-[#fdf6dc] text-[#742010] border-[#d6942a]/40' },
                { label: 'Sem pagamento', val: resumo.statusContagem.sem_pagto, tone: 'bg-[#faf6f0] text-[#2b1410] border-[#eadfd3]' },
                { label: 'Com atraso (+' + campanha.diasAlertaAtraso + 'd)', val: resumo.statusContagem.atrasado, tone: 'bg-rose-50 text-rose-900 border-rose-200' },
                { label: 'Disponíveis p/ venda', val: resumo.statusContagem.disponivel, tone: 'bg-[#faf6f0] text-[#9e321c] border-[#eadfd3]' },
              ].map((s) => (
                <div key={s.label} className={`rounded-lg border px-3 py-2 ${s.tone}`}>
                  <div className="text-[11px] opacity-85">{s.label}</div>
                  <div className="tabular-nums text-lg font-bold">{s.val}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Síntese Rápida para Leitura Executiva na Assembleia */}
        <div className="lg:col-span-6">
          <div className="flex h-full flex-col justify-between rounded-xl border border-[#eadfd3] bg-white p-5 space-y-4">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-base font-semibold text-[#742010]">
                <Sparkles className="h-5 w-5 text-[#d6942a]" />
                Síntese Rápida para Leitura na Assembleia
              </div>
              <ul className="space-y-3 text-xs leading-relaxed text-[#2b1410] sm:text-sm">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#9e321c]" />
                  <span>
                    Dos <strong>{campanha.qtdCarnes} carnês</strong> disponíveis,{' '}
                    <strong>{resumo.carnesEntregues} já foram adquiridos</strong> pelos paroquianos (
                    {formatPercent(pctCarnesVendidos)}), restando{' '}
                    <strong>{disponiveisCount} carnês</strong> para entrega hoje.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#9e321c]" />
                  <span>
                    Já arrecadamos{' '}
                    <strong>{formatCurrency(resumo.totalGeralArrecadado)}</strong> no total (sendo{' '}
                    <strong>{formatCurrency(resumo.carnesTotal)}</strong> via carnês e{' '}
                    <strong>{formatCurrency(resumo.extraTotal)}</strong> via caixinha, QR Code e
                    doações avulsas).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#9e321c]" />
                  <span>
                    Considerando nossa meta de{' '}
                    <strong>{formatCurrency(campanha.metaValor)}</strong>,{' '}
                    {resumo.faltaParaMeta <= 0 ? (
                      <strong>a meta já foi alcançada!</strong>
                    ) : (
                      <>
                        faltam <strong>{formatCurrency(resumo.faltaParaMeta)}</strong> (
                        {formatPercent(resumo.percentualMeta)} concluído). Os carnês ativos já
                        contratam mais{' '}
                        <strong>{formatCurrency(potencialAtivos.faltaReceberDosAtivos)}</strong> até
                        a 12ª parcela.
                      </>
                    )}
                  </span>
                </li>
              </ul>
            </div>

            {despesas.length > 0 && (
              <div className="rounded-xl border border-[#eadfd3] bg-[#faf6f0] p-3.5 text-xs text-[#6b4c43]">
                Despesas já executadas na obra:{' '}
                <strong className="text-[#742010]">{formatCurrency(resumo.totalDespesas)}</strong> · Saldo
                líquido disponível em caixa:{' '}
                <strong className="text-emerald-800">{formatCurrency(resumo.saldoLiquido)}</strong>.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Fluxo de Caixa Mensal (YYYY-MM) + Projeção + DRE de Despesas por Categoria */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-2xl border border-[#eadfd3] bg-white p-5 xl:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#9e321c]">
                Fluxo de Caixa Mensal & Projeção (3 Meses)
              </h2>
              <p className="mt-0.5 text-xs text-[#6b4c43]">
                Entradas reais (Carnês + Extra) vs Despesas por mês do calendário. Clique em um mês para destacar.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-[#6b4c43]">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#9e321c]" />
                Entradas
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#6b4c43]">
                <span className="h-2.5 w-2.5 rounded-sm bg-rose-600" />
                Despesas
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#6b4c43]">
                <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-[#d6942a] bg-[#f2cb16]/40" />
                Projeção
              </span>
            </div>
          </div>

          {resumo.fluxoCaixaMensal.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-[#d6c5b3] bg-[#faf6f0] p-6 text-center text-xs text-[#6b4c43]">
              Ainda não há lançamentos datados suficientes para traçar o fluxo mensal de caixa.
            </div>
          ) : (
            <div className="mt-5 overflow-x-auto pb-2">
              <div className="flex min-w-[420px] items-end gap-2 sm:gap-3" style={{ minHeight: 196 }}>
                {resumo.fluxoCaixaMensal.map((m) => {
                  const hEnt = m.totalEntradas > 0 ? Math.max(8, (m.totalEntradas / maxFluxoValor) * 100) : 2;
                  const hDes = m.totalDespesas > 0 ? Math.max(8, (m.totalDespesas / maxFluxoValor) * 100) : 2;
                  const active = selectedMesKey === m.mesKey;
                  return (
                    <button
                      key={m.mesKey}
                      type="button"
                      onClick={() =>
                        setSelectedMesKey((prev) => (prev === m.mesKey ? null : m.mesKey))
                      }
                      className={`flex flex-1 min-w-[48px] flex-col items-center gap-1.5 rounded-xl p-1.5 transition ${
                        active
                          ? 'bg-[#fdf6dc] ring-2 ring-[#d6942a]'
                          : 'hover:bg-[#faf6f0]'
                      }`}
                      title={`${m.label}: Entradas ${formatCurrency(m.totalEntradas)} · Despesas ${formatCurrency(m.totalDespesas)} · Acumulado ${formatCurrency(m.saldoAcumulado)}`}
                    >
                      <div className="flex h-36 w-full items-end justify-center gap-1">
                        <div
                          className="w-3.5 rounded-t-md bg-[#9e321c] sm:w-4"
                          style={{ height: `${hEnt}%` }}
                        />
                        <div
                          className="w-3.5 rounded-t-md bg-rose-600/85 sm:w-4"
                          style={{ height: `${hDes}%` }}
                        />
                      </div>
                      <span className="tabular-nums text-[11px] font-semibold text-[#4a2b24]">
                        {m.label}
                      </span>
                    </button>
                  );
                })}

                {resumo.projecaoMeta.mediaMensal3m > 0 &&
                  resumo.projecaoMeta.projecaoProximos3Meses.map((p) => {
                    const hProj = Math.max(
                      8,
                      (p.entradaProjetada / maxFluxoValor) * 100,
                    );
                    return (
                      <div
                        key={p.mesKey}
                        className="flex flex-1 min-w-[48px] flex-col items-center gap-1.5 rounded-xl p-1.5 opacity-85"
                        title={`Projeção ${p.label}: ${formatCurrency(p.entradaProjetada)} · Acumulado est. ${formatCurrency(p.acumuladoProjetado)}`}
                      >
                        <div className="flex h-36 w-full items-end justify-center">
                          <div
                            className="w-5 rounded-t-md border-2 border-dashed border-[#d6942a] bg-[#f2cb16]/35 sm:w-6"
                            style={{ height: `${hProj}%` }}
                          />
                        </div>
                        <span className="tabular-nums text-[11px] font-medium text-[#6b4c43]">
                          {p.label}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-xl border border-[#eadfd3] bg-[#faf6f0] p-3">
              <div className="text-[11px] font-semibold uppercase text-[#6b4c43]">
                Média Mensal (3M)
              </div>
              <div className="tabular-nums mt-1 text-base font-bold text-[#742010]">
                {formatCurrency(resumo.projecaoMeta.mediaMensal3m)}
              </div>
            </div>
            <div className="rounded-xl border border-[#eadfd3] bg-[#faf6f0] p-3">
              <div className="text-[11px] font-semibold uppercase text-[#6b4c43]">
                Previsão da Meta
              </div>
              <div className="tabular-nums mt-1 text-base font-bold text-[#9e321c]">
                {resumo.projecaoMeta.mesesEstimadosRestantes === 0
                  ? 'Alcançada!'
                  : resumo.projecaoMeta.mesesEstimadosRestantes !== null
                    ? `${resumo.projecaoMeta.mesesEstimadosRestantes} mês(es) · ${resumo.projecaoMeta.dataEstimadaConclusao}`
                    : '—'}
              </div>
            </div>
            <div className="rounded-xl border border-[#eadfd3] bg-[#faf6f0] p-3">
              <div className="text-[11px] font-semibold uppercase text-[#6b4c43]">
                Ritmo +25%
              </div>
              <div className="tabular-nums mt-1 text-base font-bold text-emerald-800">
                {resumo.projecaoMeta.ritmoAceleradoMeses === 0
                  ? 'Concluída'
                  : resumo.projecaoMeta.ritmoAceleradoMeses !== null
                    ? `${resumo.projecaoMeta.ritmoAceleradoMeses} mês(es)`
                    : '—'}
              </div>
            </div>
          </div>
        </div>

        {/* DRE Resumida: Despesas por Categoria */}
        <div className="rounded-2xl border border-[#eadfd3] bg-white p-5 xl:col-span-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#9e321c]">
                Despesas da Obra por Categoria
              </h2>
              <p className="mt-0.5 text-xs text-[#6b4c43]">
                Execução orçamentária de Energia Solar & Refrigeração
              </p>
            </div>
            <span className="tabular-nums text-xs font-bold text-[#742010]">
              {formatCurrency(resumo.totalDespesas)}
            </span>
          </div>

          <div className="mt-4 flex h-4 w-full overflow-hidden rounded-full bg-[#efe6da]">
            {resumo.totalDespesas > 0 &&
              resumo.despesasPorCategoria
                .filter((d) => d.valor > 0)
                .map((d) => (
                  <div
                    key={d.categoria}
                    style={{
                      width: `${d.percentualDespesas * 100}%`,
                      backgroundColor: DESPESA_CORES[d.categoria],
                    }}
                    title={`${d.categoria}: ${formatCurrency(d.valor)} (${formatPercent(d.percentualDespesas)})`}
                  />
                ))}
          </div>

          <div className="mt-4 space-y-2">
            {resumo.despesasPorCategoria.map((d) => {
              const active = selectedCategoriaDespesa === d.categoria;
              return (
                <button
                  key={d.categoria}
                  type="button"
                  onClick={() =>
                    setSelectedCategoriaDespesa((prev) =>
                      prev === d.categoria ? null : d.categoria,
                    )
                  }
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                    active
                      ? 'border-[#d6942a] bg-[#fdf6dc]'
                      : 'border-[#eadfd3] bg-[#faf6f0]/60 hover:border-[#d6942a]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm"
                      style={{ backgroundColor: DESPESA_CORES[d.categoria] }}
                    />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[#2b1410]">
                        {d.categoria}
                      </div>
                      <div className="text-[11px] text-[#6b4c43]">
                        {d.qtd} lançamento(s) · {formatPercent(d.percentualMeta)} da meta
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <div className="font-bold text-[#742010]">{formatCurrency(d.valor)}</div>
                    <div className="text-[11px] text-[#6b4c43]">
                      {formatPercent(d.percentualDespesas)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}

