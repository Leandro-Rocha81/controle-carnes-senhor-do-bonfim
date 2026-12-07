import {
  CANAIS_EXTRA,
  Campanha,
  Carne,
  CarneComputado,
  DespesaObra,
  FAIXAS_SUGERIDAS,
  IngressoExtra,
  LancamentoCarne,
  ResumoGeralComputado,
  StatusCategoria,
} from '../types/domain';
import { daysBetweenISO, formatCarneNumber, todayISO } from './formatters';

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
): ResumoGeralComputado {
  let carnesPix = 0;
  let carnesDinheiro = 0;
  let dinheiroPendenteConferencia = 0;

  for (const l of lancamentos) {
    if (l.formaRepasse === 'Pix') {
      carnesPix += l.valorPago;
    } else {
      carnesDinheiro += l.valorPago;
      if (!l.conferidoTesouraria) {
        dinheiroPendenteConferencia += l.valorPago;
      }
    }
  }

  let extraPix = 0;
  let extraDinheiro = 0;
  const canalMap = new Map<
    string,
    { qtd: number; pix: number; dinheiro: number; total: number }
  >();
  for (const c of CANAIS_EXTRA) {
    canalMap.set(c, { qtd: 0, pix: 0, dinheiro: 0, total: 0 });
  }

  for (const e of extras) {
    if (e.formaRepasse === 'Pix') {
      extraPix += e.valor;
    } else {
      extraDinheiro += e.valor;
      if (!e.conferidoTesouraria) {
        dinheiroPendenteConferencia += e.valor;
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

  carnesPix = roundMoney(carnesPix);
  carnesDinheiro = roundMoney(carnesDinheiro);
  const carnesTotal = roundMoney(carnesPix + carnesDinheiro);
  extraPix = roundMoney(extraPix);
  extraDinheiro = roundMoney(extraDinheiro);
  const extraTotal = roundMoney(extraPix + extraDinheiro);
  const totalPixGeral = roundMoney(carnesPix + extraPix);
  const totalDinheiroGeral = roundMoney(carnesDinheiro + extraDinheiro);
  const totalGeralArrecadado = roundMoney(carnesTotal + extraTotal);
  const totalDespesas = roundMoney(despesas.reduce((acc, d) => acc + d.valor, 0));
  const saldoLiquido = roundMoney(totalGeralArrecadado - totalDespesas);
  const metaValor = roundMoney(campanha.metaValor);
  const faltaParaMeta = roundMoney(Math.max(0, metaValor - totalGeralArrecadado));
  const percentualMeta = metaValor > 0 ? totalGeralArrecadado / metaValor : 0;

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
    totalGeralArrecadado,
    totalDespesas,
    saldoLiquido,
    dinheiroPendenteConferencia: roundMoney(dinheiroPendenteConferencia),
    carnesEntregues,
    statusContagem,
    extraPorCanal,
    distribuicaoFaixas,
    arrecadacaoPorParcela,
  };
}

