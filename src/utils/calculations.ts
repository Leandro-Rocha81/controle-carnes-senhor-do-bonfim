import {
  CANAIS_EXTRA,
  CATEGORIAS_DESPESA,
  Campanha,
  Carne,
  CarneComputado,
  CategoriaDespesa,
  DespesaCategoriaStat,
  DespesaObra,
  ExcedentePix,
  FAIXAS_SUGERIDAS,
  FluxoCaixaMes,
  IngressoExtra,
  LancamentoCarne,
  ProjecaoMetaFinanceira,
  ResumoGeralComputado,
  SaudeCobrancaResumo,
  StatusCategoria,
} from '../types/domain';
import { daysBetweenISO, formatCarneNumber, todayISO } from './formatters';

const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

function extractMonthKey(isoDate: string): string | null {
  if (!isoDate || isoDate.length < 7) return null;
  const key = isoDate.slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(key)) return null;
  const month = Number(key.slice(5, 7));
  if (month < 1 || month > 12) return null;
  return key;
}

function formatMonthLabel(mesKey: string): string {
  const year = mesKey.slice(2, 4);
  const monthIdx = Number(mesKey.slice(5, 7)) - 1;
  return `${MESES_CURTOS[monthIdx] ?? 'Mês'}/${year}`;
}

function addMonthsToKey(mesKey: string, delta: number): string {
  const y = Number(mesKey.slice(0, 4));
  const m = Number(mesKey.slice(5, 7)) - 1 + delta;
  const targetYear = y + Math.floor(m / 12);
  const targetMonth = ((m % 12) + 12) % 12 + 1;
  return `${targetYear}-${String(targetMonth).padStart(2, '0')}`;
}

function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function classifyStatusCategoria(status: string): StatusCategoria {
  if (status === 'Disponível') return 'disponivel';
  if (status === 'Quitado (12/12)') return 'quitado';
  if (status === 'Faltando 1 Parcela (11/12)') return 'faltando_1';
  if (status === 'Entregue (Sem Pagto)') return 'sem_pagto';
  if (status.startsWith('Atrasado')) return 'atrasado';
  if (
    status.startsWith('Devolvido') ||
    status.startsWith('Desistência') ||
    status.startsWith('Cancelado')
  ) {
    return 'devolvido';
  }
  return 'parcial';
}

export function computeCarnes(
  carnes: Carne[],
  lancamentos: LancamentoCarne[],
  campanha: Campanha,
  referenceDateISO: string = todayISO(),
): CarneComputado[] {
  const lancByCarne = new Map<string, LancamentoCarne[]>();
  for (const item of lancamentos) {
    const bucket = lancByCarne.get(item.carneId);
    if (bucket) {
      bucket.push(item);
    } else {
      lancByCarne.set(item.carneId, [item]);
    }
  }

  return carnes
    .slice()
    .sort((a, b) => a.numero - b.numero)
    .map((carne) => {
      const parcelasValores = Array.from({ length: campanha.totalParcelas }, () => 0);
      const list = lancByCarne.get(carne.id) ?? [];
      let ultimoPagamento = '';

      for (const l of list) {
        if (l.numeroParcela >= 1 && l.numeroParcela <= campanha.totalParcelas) {
          parcelasValores[l.numeroParcela - 1] = roundMoney(
            parcelasValores[l.numeroParcela - 1] + l.valorPago,
          );
        }
        if (l.dataPagamento && (!ultimoPagamento || l.dataPagamento > ultimoPagamento)) {
          ultimoPagamento = l.dataPagamento;
        }
      }

      const totalPago = roundMoney(parcelasValores.reduce((acc, v) => acc + v, 0));
      const parcelasPagas = parcelasValores.filter((v) => v > 0).length;
      const previsao12x = roundMoney((carne.valorSugerido ?? 0) * campanha.totalParcelas);
      const diasSemPagar = ultimoPagamento
        ? daysBetweenISO(ultimoPagamento, referenceDateISO)
        : carne.dataEntrega
          ? daysBetweenISO(carne.dataEntrega, referenceDateISO)
          : null;

      let statusCalculado = '';
      const manual = carne.statusManual.trim();
      const nome = carne.contribuinteNome.trim();

      if (manual) {
        statusCalculado = manual;
      } else if (!nome) {
        statusCalculado = 'Disponível';
      } else if (parcelasPagas === campanha.totalParcelas) {
        statusCalculado = `Quitado (${campanha.totalParcelas}/${campanha.totalParcelas})`;
      } else if (parcelasPagas === 0) {
        if (diasSemPagar !== null && diasSemPagar > campanha.diasAlertaAtraso) {
          statusCalculado = 'Atrasado (Sem Pagto)';
        } else {
          statusCalculado = 'Entregue (Sem Pagto)';
        }
      } else if (parcelasPagas === campanha.totalParcelas - 1) {
        statusCalculado = `Faltando 1 Parcela (${parcelasPagas}/${campanha.totalParcelas})`;
      } else if (diasSemPagar !== null && diasSemPagar > campanha.diasAlertaAtraso) {
        statusCalculado = `Atrasado (Faltam ${campanha.totalParcelas - parcelasPagas} Parc.)`;
      } else {
        statusCalculado = `Parcial (Faltam ${campanha.totalParcelas - parcelasPagas} Parc.)`;
      }

      return {
        ...carne,
        numeroFormatado: formatCarneNumber(carne.numero),
        previsao12x,
        totalPago,
        parcelasPagas,
        parcelasValores,
        ultimoPagamento,
        diasSemPagar,
        statusCalculado,
        statusCategoria: classifyStatusCategoria(statusCalculado),
      };
    });
}

export function computeResumoGeral(
  campanha: Campanha,
  carnesComputados: CarneComputado[],
  lancamentos: LancamentoCarne[],
  extras: IngressoExtra[],
  despesas: DespesaObra[],
  excedentes: ExcedentePix[] = [],
): ResumoGeralComputado {
  let carnesPixCents = 0;
  let carnesDinheiroCents = 0;
  let dinheiroPendenteCents = 0;

  for (const l of lancamentos) {
    const cents = Math.round((l.valorPago + Number.EPSILON) * 100);
    if (l.formaRepasse === 'Pix') {
      carnesPixCents += cents;
    } else {
      carnesDinheiroCents += cents;
      if (!l.conferidoTesouraria) {
        dinheiroPendenteCents += cents;
      }
    }
  }

  let extraPixCents = 0;
  let extraDinheiroCents = 0;
  const canalMap = new Map<
    string,
    { qtd: number; pix: number; dinheiro: number; total: number }
  >();
  for (const c of CANAIS_EXTRA) {
    canalMap.set(c, { qtd: 0, pix: 0, dinheiro: 0, total: 0 });
  }

  for (const e of extras) {
    const cents = Math.round((e.valor + Number.EPSILON) * 100);
    if (e.formaRepasse === 'Pix') {
      extraPixCents += cents;
    } else {
      extraDinheiroCents += cents;
      if (!e.conferidoTesouraria) {
        dinheiroPendenteCents += cents;
      }
    }
    const bucket = canalMap.get(e.origemCanal) ?? {
      qtd: 0,
      pix: 0,
      dinheiro: 0,
      total: 0,
    };
    bucket.qtd += 1;
    if (e.formaRepasse === 'Pix') bucket.pix = roundMoney(bucket.pix + e.valor);
    else bucket.dinheiro = roundMoney(bucket.dinheiro + e.valor);
    bucket.total = roundMoney(bucket.pix + bucket.dinheiro);
    canalMap.set(e.origemCanal, bucket);
  }

  let excedenteEntradasCents = 0;
  let excedenteSaidasCents = 0;
  for (const ex of excedentes) {
    const cents = Math.round((ex.valor + Number.EPSILON) * 100);
    if (ex.tipoAjuste === 'entrada') excedenteEntradasCents += cents;
    else excedenteSaidasCents += cents;
  }
  const excedenteLiquidoCents = excedenteEntradasCents - excedenteSaidasCents;

  const carnesPix = carnesPixCents / 100;
  const carnesDinheiro = carnesDinheiroCents / 100;
  const carnesTotal = (carnesPixCents + carnesDinheiroCents) / 100;
  const extraPix = extraPixCents / 100;
  const extraDinheiro = extraDinheiroCents / 100;
  const extraTotal = (extraPixCents + extraDinheiroCents) / 100;
  const excedenteEntradas = excedenteEntradasCents / 100;
  const excedenteSaidas = excedenteSaidasCents / 100;
  const excedenteLiquido = excedenteLiquidoCents / 100;
  const totalPixGeral = (carnesPixCents + extraPixCents + excedenteLiquidoCents) / 100;
  const saldoContaPix = totalPixGeral;
  const totalDinheiroGeral = (carnesDinheiroCents + extraDinheiroCents) / 100;
  const totalGeralArrecadado =
    (carnesPixCents + carnesDinheiroCents + extraPixCents + extraDinheiroCents + excedenteLiquidoCents) / 100;
  const totalDespesas = roundMoney(despesas.reduce((acc, d) => acc + d.valor, 0));
  const saldoLiquido = roundMoney(totalGeralArrecadado - totalDespesas);
  const metaValor = roundMoney(campanha.metaValor);
  const faltaParaMeta = roundMoney(Math.max(0, metaValor - totalGeralArrecadado));
  const percentualMeta = metaValor > 0 ? Math.max(0, totalGeralArrecadado) / metaValor : 0;
  const dinheiroPendenteConferencia = dinheiroPendenteCents / 100;

  const statusContagem: Record<StatusCategoria, number> = {
    quitado: 0,
    faltando_1: 0,
    parcial: 0,
    sem_pagto: 0,
    atrasado: 0,
    devolvido: 0,
    disponivel: 0,
  };

  let carnesEntregues = 0;
  for (const c of carnesComputados) {
    statusContagem[c.statusCategoria] += 1;
    if (c.contribuinteNome.trim() && c.statusCategoria !== 'devolvido') {
      carnesEntregues += 1;
    }
  }

  // Distribuição por faixa baseada no valorSugerido real do carnê (corrige distorção do Excel)
  const faixaStats = new Map<
    string,
    { label: string; faixaValor: number | null; carnesEscolhidos: number; parcelasPagas: number; valorArrecadado: number }
  >();
  for (const val of FAIXAS_SUGERIDAS) {
    faixaStats.set(String(val), {
      label: `R$ ${val.toFixed(2).replace('.', ',')}`,
      faixaValor: val,
      carnesEscolhidos: 0,
      parcelasPagas: 0,
      valorArrecadado: 0,
    });
  }
  faixaStats.set('outros', {
    label: 'Outros Valores',
    faixaValor: null,
    carnesEscolhidos: 0,
    parcelasPagas: 0,
    valorArrecadado: 0,
  });

  for (const c of carnesComputados) {
    if (c.valorSugerido === null && c.totalPago === 0) continue;
    const key =
      c.valorSugerido !== null && FAIXAS_SUGERIDAS.includes(c.valorSugerido as 30 | 50 | 100 | 150)
        ? String(c.valorSugerido)
        : 'outros';
    const entry = faixaStats.get(key)!;
    if (c.valorSugerido !== null && c.valorSugerido > 0) {
      entry.carnesEscolhidos += 1;
    }
    entry.parcelasPagas += c.parcelasPagas;
    entry.valorArrecadado = roundMoney(entry.valorArrecadado + c.totalPago);
  }

  const totalArrecadadoFaixas = Array.from(faixaStats.values()).reduce(
    (acc, f) => acc + f.valorArrecadado,
    0,
  );

  const distribuicaoFaixas = Array.from(faixaStats.values()).map((f) => ({
    ...f,
    percentualCarnes: totalArrecadadoFaixas > 0 ? f.valorArrecadado / totalArrecadadoFaixas : 0,
  }));

  const arrecadacaoPorParcela = Array.from({ length: campanha.totalParcelas }, (_, idx) => {
    const pNum = idx + 1;
    let qtdPagas = 0;
    let valorArrecadado = 0;
    for (const c of carnesComputados) {
      const val = c.parcelasValores[idx] ?? 0;
      if (val > 0) {
        qtdPagas += 1;
        valorArrecadado = roundMoney(valorArrecadado + val);
      }
    }
    return {
      parcela: pNum,
      label: `Parcela ${String(pNum).padStart(2, '0')}`,
      qtdPagas,
      valorArrecadado,
    };
  });

  const extraPorCanal = CANAIS_EXTRA.map((canal) => ({
    canal,
    ...(canalMap.get(canal) ?? { qtd: 0, pix: 0, dinheiro: 0, total: 0 }),
  }));

  // Fluxo de caixa real agrupado por mês do calendário (YYYY-MM)
  const monthlyMap = new Map<
    string,
    { entradasCarnes: number; entradasExtras: number; totalDespesas: number }
  >();
  const ensureMonth = (key: string) => {
    let bucket = monthlyMap.get(key);
    if (!bucket) {
      bucket = { entradasCarnes: 0, entradasExtras: 0, totalDespesas: 0 };
      monthlyMap.set(key, bucket);
    }
    return bucket;
  };

  for (const l of lancamentos) {
    const key = extractMonthKey(l.dataPagamento);
    if (key) {
      const b = ensureMonth(key);
      b.entradasCarnes = roundMoney(b.entradasCarnes + l.valorPago);
    }
  }
  for (const e of extras) {
    const key = extractMonthKey(e.dataEntrada);
    if (key) {
      const b = ensureMonth(key);
      b.entradasExtras = roundMoney(b.entradasExtras + e.valor);
    }
  }
  for (const d of despesas) {
    const key = extractMonthKey(d.dataDespesa);
    if (key) {
      const b = ensureMonth(key);
      b.totalDespesas = roundMoney(b.totalDespesas + d.valor);
    }
  }
  for (const ex of excedentes) {
    const key = extractMonthKey(ex.dataAjuste);
    if (key) {
      const b = ensureMonth(key);
      if (ex.tipoAjuste === 'entrada') {
        b.entradasExtras = roundMoney(b.entradasExtras + ex.valor);
      } else {
        b.totalDespesas = roundMoney(b.totalDespesas + ex.valor);
      }
    }
  }

  let runningBalance = 0;
  const fluxoCaixaMensal: FluxoCaixaMes[] = Array.from(monthlyMap.keys())
    .sort()
    .map((mesKey) => {
      const b = monthlyMap.get(mesKey)!;
      const totalEntradas = roundMoney(b.entradasCarnes + b.entradasExtras);
      const saldoMes = roundMoney(totalEntradas - b.totalDespesas);
      runningBalance = roundMoney(runningBalance + saldoMes);
      return {
        mesKey,
        label: formatMonthLabel(mesKey),
        entradasCarnes: b.entradasCarnes,
        entradasExtras: b.entradasExtras,
        totalEntradas,
        totalDespesas: b.totalDespesas,
        saldoMes,
        saldoAcumulado: runningBalance,
      };
    });

  // DRE resumida de despesas por categoria
  const despesaCatMap = new Map<CategoriaDespesa, { qtd: number; valor: number }>();
  for (const cat of CATEGORIAS_DESPESA) {
    despesaCatMap.set(cat, { qtd: 0, valor: 0 });
  }
  for (const d of despesas) {
    const bucket = despesaCatMap.get(d.categoria) ?? { qtd: 0, valor: 0 };
    bucket.qtd += 1;
    bucket.valor = roundMoney(bucket.valor + d.valor);
    despesaCatMap.set(d.categoria, bucket);
  }
  const despesasPorCategoria: DespesaCategoriaStat[] = CATEGORIAS_DESPESA.map((categoria) => {
    const b = despesaCatMap.get(categoria) ?? { qtd: 0, valor: 0 };
    return {
      categoria,
      qtd: b.qtd,
      valor: b.valor,
      percentualDespesas: totalDespesas > 0 ? b.valor / totalDespesas : 0,
      percentualMeta: metaValor > 0 ? b.valor / metaValor : 0,
    };
  });

  // Projeção financeira baseada na média móvel dos últimos até 3 meses com entradas
  const mesesComEntrada = fluxoCaixaMensal.filter((m) => m.totalEntradas > 0);
  const janela = mesesComEntrada.slice(-3);
  const mesesConsiderados = janela.length;
  const mediaMensal3m =
    mesesConsiderados > 0
      ? roundMoney(janela.reduce((acc, m) => acc + m.totalEntradas, 0) / mesesConsiderados)
      : 0;

  const baseMonthKey =
    fluxoCaixaMensal.length > 0
      ? fluxoCaixaMensal[fluxoCaixaMensal.length - 1].mesKey
      : todayISO().slice(0, 7);

  let mesesEstimadosRestantes: number | null = null;
  let dataEstimadaConclusao: string | null = null;
  let ritmoAceleradoMeses: number | null = null;

  if (faltaParaMeta <= 0) {
    mesesEstimadosRestantes = 0;
    ritmoAceleradoMeses = 0;
    const [yr, mo] = baseMonthKey.split('-');
    dataEstimadaConclusao = `${mo}/${yr}`;
  } else if (mediaMensal3m > 0) {
    mesesEstimadosRestantes = Math.ceil(faltaParaMeta / mediaMensal3m);
    ritmoAceleradoMeses = Math.ceil(faltaParaMeta / (mediaMensal3m * 1.25));
    const etaKey = addMonthsToKey(baseMonthKey, mesesEstimadosRestantes);
    const [yr, mo] = etaKey.split('-');
    dataEstimadaConclusao = `${mo}/${yr}`;
  }

  let runningProjetado = totalGeralArrecadado;
  const projecaoProximos3Meses = [1, 2, 3].map((step) => {
    const mesKey = addMonthsToKey(baseMonthKey, step);
    runningProjetado = roundMoney(runningProjetado + mediaMensal3m);
    return {
      mesKey,
      label: formatMonthLabel(mesKey),
      entradaProjetada: mediaMensal3m,
      acumuladoProjetado: runningProjetado,
    };
  });

  const projecaoMeta: ProjecaoMetaFinanceira = {
    mediaMensal3m,
    mesesConsiderados,
    mesesEstimadosRestantes,
    dataEstimadaConclusao,
    ritmoAceleradoMeses,
    projecaoProximos3Meses,
  };

  // Saúde da carteira e potencial imediato de recuperação
  let potencialRecuperacaoAtrasados = 0;
  let potencialQuitacaoFaltando1 = 0;
  let valorPrevistoCarteiraAtiva = 0;
  let adimplentesCount = 0;

  for (const c of carnesComputados) {
    const ativo = Boolean(c.contribuinteNome.trim()) && c.statusCategoria !== 'devolvido';
    if (!ativo) continue;
    valorPrevistoCarteiraAtiva = roundMoney(valorPrevistoCarteiraAtiva + c.previsao12x);
    if (
      c.statusCategoria === 'quitado' ||
      c.statusCategoria === 'faltando_1' ||
      c.statusCategoria === 'parcial'
    ) {
      adimplentesCount += 1;
    }
    if (c.statusCategoria === 'atrasado') {
      const restante = c.previsao12x > 0
        ? Math.max(0, c.previsao12x - c.totalPago)
        : (c.valorSugerido ?? 0);
      potencialRecuperacaoAtrasados = roundMoney(potencialRecuperacaoAtrasados + restante);
    } else if (c.statusCategoria === 'faltando_1') {
      const valorParcela =
        c.valorSugerido !== null && c.valorSugerido > 0
          ? c.valorSugerido
          : c.parcelasPagas > 0
            ? c.totalPago / c.parcelasPagas
            : 0;
      potencialQuitacaoFaltando1 = roundMoney(potencialQuitacaoFaltando1 + valorParcela);
    }
  }

  const saudeCobranca: SaudeCobrancaResumo = {
    carnesAtrasadosQtd: statusContagem.atrasado,
    carnesFaltando1Qtd: statusContagem.faltando_1,
    potencialRecuperacaoAtrasados,
    potencialQuitacaoFaltando1,
    valorPrevistoCarteiraAtiva,
    taxaAdimplencia: carnesEntregues > 0 ? adimplentesCount / carnesEntregues : 0,
  };

  return {
    metaValor,
    faltaParaMeta,
    percentualMeta,
    carnesPix,
    carnesDinheiro,
    carnesTotal,
    extraPix,
    extraDinheiro,
    extraTotal,
    totalPixGeral,
    totalDinheiroGeral,
    excedenteEntradas,
    excedenteSaidas,
    excedenteLiquido,
    saldoContaPix,
    totalGeralArrecadado,
    totalDespesas,
    saldoLiquido,
    dinheiroPendenteConferencia: roundMoney(dinheiroPendenteConferencia),
    carnesEntregues,
    statusContagem,
    extraPorCanal,
    distribuicaoFaixas,
    arrecadacaoPorParcela,
    fluxoCaixaMensal,
    despesasPorCategoria,
    projecaoMeta,
    saudeCobranca,
  };
}

