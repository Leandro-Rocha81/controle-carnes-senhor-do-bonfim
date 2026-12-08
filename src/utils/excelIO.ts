import * as XLSX from 'xlsx';
import {
  AppStateSnapshot,
  CANAIS_EXTRA,
  CanalExtra,
  CarneComputado,
  FormaRepasse,
  ResumoGeralComputado,
} from '../types/domain';
import { ImportedExcelPayload } from '../services/repository';
import {
  formatCarneNumber,
  formatDateBR,
  formatExtraId,
  formatSeqId,
  todayISO,
} from './formatters';

function parseCellNumber(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'string') {
    const cleaned = raw
      .replace(/R\$/gi, '')
      .replace(/\s+/g, '')
      .trim();
    if (!cleaned || cleaned === '-') return null;
    // Detecta formato brasileiro (1.234,56) vs americano (1,234.56)
    if (cleaned.includes(',') && cleaned.includes('.')) {
      const lastComma = cleaned.lastIndexOf(',');
      const lastDot = cleaned.lastIndexOf('.');
      const normalized =
        lastComma > lastDot
          ? cleaned.replace(/\./g, '').replace(',', '.')
          : cleaned.replace(/,/g, '');
      const n = Number(normalized);
      return Number.isFinite(n) ? n : null;
    }
    if (cleaned.includes(',')) {
      const n = Number(cleaned.replace(',', '.'));
      return Number.isFinite(n) ? n : null;
    }
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function parseCellDateISO(raw: unknown): string {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  if (typeof raw === 'number' && raw > 20000 && raw < 90000) {
    const utcDays = Math.floor(raw - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(trimmed);
    if (br) return `${br[3]}-${br[2]}-${br[1]}`;
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  }
  return '';
}

function parseFormaRepasse(raw: unknown): FormaRepasse {
  const s = String(raw ?? '').trim().toLowerCase();
  return s.includes('dinheiro') || s.includes('esp') ? 'Dinheiro' : 'Pix';
}

function parseCanalExtra(raw: unknown): CanalExtra {
  const s = String(raw ?? '').trim();
  const exact = CANAIS_EXTRA.find((c) => c.toLowerCase() === s.toLowerCase());
  return exact ?? 'Outros';
}

export function parseWorkbookImport(buffer: ArrayBuffer): ImportedExcelPayload {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const payload: ImportedExcelPayload = {
    carnesUpdates: [],
    lancamentos: [],
    extras: [],
  };

  // 1_Resumo_Geral -> C4 (Meta do Projeto)
  const resumoSheet = wb.Sheets['1_Resumo_Geral'];
  if (resumoSheet) {
    const metaCell = resumoSheet['C4']?.v;
    const metaParsed = parseCellNumber(metaCell);
    if (metaParsed !== null && metaParsed > 0) {
      payload.metaValor = metaParsed;
    }
  }

  // 2_Controle_Carnes -> linhas 5 a 104 (1-based) => índice 4..103
  const controleSheet = wb.Sheets['2_Controle_Carnes'];
  if (controleSheet) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(controleSheet, {
      header: 1,
      defval: '',
    });
    for (let r = 4; r < rows.length; r++) {
      const row = rows[r];
      if (!row || row.length === 0) continue;
      const numRaw = String(row[0] ?? '').trim();
      if (!numRaw || numRaw.toUpperCase() === 'TOTAL') continue;
      const numero = parseInt(numRaw, 10);
      if (!Number.isFinite(numero) || numero < 1 || numero > 100) continue;

      const contribuinteNome = String(row[1] ?? '').trim();
      const telefone = String(row[2] ?? '').trim();
      const valorSugerido = parseCellNumber(row[3]);
      const statusManual = String(row[8] ?? '').trim();

      if (contribuinteNome || telefone || valorSugerido !== null || statusManual) {
        payload.carnesUpdates.push({
          numero,
          contribuinteNome,
          telefone,
          valorSugerido,
          dataEntrega: contribuinteNome ? todayISO() : '',
          statusManual,
          observacoes: '',
        });
      }
    }
  }

  // 3_Lancamentos_Carnes -> linha 6+ (índice 5+)
  const lancSheet = wb.Sheets['3_Lancamentos_Carnes'];
  if (lancSheet) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(lancSheet, {
      header: 1,
      defval: '',
    });
    for (let r = 5; r < rows.length; r++) {
      const row = rows[r];
      if (!row) continue;
      const numeroCarne = parseInt(String(row[2] ?? '').trim(), 10);
      const numeroParcela = parseInt(String(row[4] ?? '').trim(), 10);
      const valorPago = parseCellNumber(row[5]);
      if (
        !Number.isFinite(numeroCarne) ||
        numeroCarne < 1 ||
        !Number.isFinite(numeroParcela) ||
        numeroParcela < 1 ||
        numeroParcela > 12 ||
        valorPago === null ||
        valorPago <= 0
      ) {
        continue;
      }
      const dataPagamento = parseCellDateISO(row[1]) || todayISO();
      payload.lancamentos.push({
        numeroCarne,
        numeroParcela,
        dataPagamento,
        valorPago,
        formaRepasse: parseFormaRepasse(row[6]),
        comprovantePixId: String(row[7] ?? '').trim(),
        recebidoPor: '',
        observacoes: String(row[8] ?? '').trim(),
      });
    }
  }

  // 4_Extra_Carne -> linha 6+ (índice 5+)
  const extraSheet = wb.Sheets['4_Extra_Carne'];
  if (extraSheet) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(extraSheet, {
      header: 1,
      defval: '',
    });
    for (let r = 5; r < rows.length; r++) {
      const row = rows[r];
      if (!row) continue;
      const valor = parseCellNumber(row[4]);
      if (valor === null || valor <= 0) continue;
      const dataEntrada = parseCellDateISO(row[1]) || todayISO();
      payload.extras.push({
        dataEntrada,
        origemCanal: parseCanalExtra(row[2]),
        doadorDescricao: String(row[3] ?? '').trim(),
        valor,
        formaRepasse: parseFormaRepasse(row[5]),
        recebidoPor: String(row[6] ?? '').trim(),
        comprovantePixId: String(row[7] ?? '').trim(),
        observacoes: '',
      });
    }
  }

  return payload;
}

export function exportWorkbook(
  snapshot: AppStateSnapshot,
  carnesComputados: CarneComputado[],
  resumo: ResumoGeralComputado,
): void {
  const wb = XLSX.utils.book_new();

  // Aba 1: 1_Resumo_Geral
  const resumoRows: unknown[][] = [
    [`PAINEL DA TESOURARIA — ${snapshot.campanha.nome.toUpperCase()}`],
    [
      `Visão consolidada dos ${snapshot.campanha.qtdCarnes} carnês + Ingressos Extra-Carnê, com conciliação Pix vs. Dinheiro.`,
    ],
    [],
    ['META DO PROJETO (R$):', resumo.metaValor, '', 'FALTA P/ META:', resumo.faltaParaMeta],
    [],
    [
      'TOTAL GERAL ARRECADADO',
      'TOTAL EM CONTA (PIX)',
      'TOTAL EM CAIXA (DINHEIRO)',
      '% DA META ATINGIDA',
      `CARNÊS ENTREGUES / ${snapshot.campanha.qtdCarnes}`,
    ],
    [
      resumo.totalGeralArrecadado,
      resumo.totalPixGeral,
      resumo.totalDinheiroGeral,
      `${(resumo.percentualMeta * 100).toFixed(1)}%`,
      `${resumo.carnesEntregues} / ${snapshot.campanha.qtdCarnes}`,
    ],
    [],
    ['1. CONSOLIDAÇÃO GERAL'],
    ['Origem da Entrada', 'Pix (R$)', 'Dinheiro (R$)', 'Total Arrecadado', '% do Geral'],
    [
      `Carnês (001 a ${String(snapshot.campanha.qtdCarnes).padStart(3, '0')})`,
      resumo.carnesPix,
      resumo.carnesDinheiro,
      resumo.carnesTotal,
      resumo.totalGeralArrecadado > 0
        ? `${((resumo.carnesTotal / resumo.totalGeralArrecadado) * 100).toFixed(1)}%`
        : '0.0%',
    ],
    [
      'Ingressos Extra-Carnê',
      resumo.extraPix,
      resumo.extraDinheiro,
      resumo.extraTotal,
      resumo.totalGeralArrecadado > 0
        ? `${((resumo.extraTotal / resumo.totalGeralArrecadado) * 100).toFixed(1)}%`
        : '0.0%',
    ],
    ['TOTAL GERAL', resumo.totalPixGeral, resumo.totalDinheiroGeral, resumo.totalGeralArrecadado, '100.0%'],
    [],
    ['2. STATUS DOS CARNÊS'],
    ['Situação', 'Qtd. Carnês'],
    ['Quitado (12/12)', resumo.statusContagem.quitado],
    ['Faltando 1 Parcela (11/12)', resumo.statusContagem.faltando_1],
    ['Parcial (Em Pagamento)', resumo.statusContagem.parcial],
    ['Entregue (Sem Pagto)', resumo.statusContagem.sem_pagto],
    ['Atrasado (>35d)', resumo.statusContagem.atrasado],
    ['Devolvido / Cancelado', resumo.statusContagem.devolvido],
    ['Disponível (Não Entregue)', resumo.statusContagem.disponivel],
    [],
    ['3. DETALHAMENTO EXTRA-CARNÊ POR CANAL'],
    ['Origem / Canal', 'Qtd. Entradas', 'Pix (R$)', 'Dinheiro (R$)', 'Total (R$)'],
    ...resumo.extraPorCanal.map((c) => [c.canal, c.qtd, c.pix, c.dinheiro, c.total]),
    [],
    ['4. DISTRIBUIÇÃO POR FAIXA DE CONTRIBUIÇÃO'],
    ['Faixa Sugerida', 'Carnês Escolhidos', 'Parcelas Pagas', 'Valor Arrecadado', '% Carnês'],
    ...resumo.distribuicaoFaixas.map((f) => [
      f.label,
      f.carnesEscolhidos,
      f.parcelasPagas,
      f.valorArrecadado,
      `${(f.percentualCarnes * 100).toFixed(1)}%`,
    ]),
    [],
    ['5. ARRECADAÇÃO POR PARCELA (01 A 12)'],
    ['Parcela', 'Qtd. Pagas', 'Valor Arrecadado'],
    ...resumo.arrecadacaoPorParcela.map((p) => [p.label, p.qtdPagas, p.valorArrecadado]),
  ];
  const ws1 = XLSX.utils.aoa_to_sheet(resumoRows);
  XLSX.utils.book_append_sheet(wb, ws1, '1_Resumo_Geral');

  // Aba 2: 2_Controle_Carnes
  const controleRows: unknown[][] = [
    [`CONTROLE INDIVIDUAL DOS CARNÊS — ${snapshot.campanha.nome.toUpperCase()}`],
    ['Exportado diretamente pelo sistema da tesouraria.'],
    [],
    [
      'Nº Carnê',
      'Nome do Contribuinte',
      'Telefone / Contato',
      'Valor Sugerido (R$)',
      'Previsão 12x (R$)',
      'Total Pago (R$)',
      'Parcelas Pagas',
      'Status Carnê (Automático)',
      'Status Manual / Devolução',
      'Último Pagto',
      ...Array.from({ length: 12 }, (_, i) => `Parc. ${String(i + 1).padStart(2, '0')}`),
    ],
    ...carnesComputados.map((c) => [
      c.numeroFormatado,
      c.contribuinteNome,
      c.telefone,
      c.valorSugerido ?? '',
      c.previsao12x,
      c.totalPago,
      `${c.parcelasPagas} / ${snapshot.campanha.totalParcelas}`,
      c.statusCalculado,
      c.statusManual,
      c.ultimoPagamento ? formatDateBR(c.ultimoPagamento) : '',
      ...c.parcelasValores,
    ]),
  ];
  const ws2 = XLSX.utils.aoa_to_sheet(controleRows);
  XLSX.utils.book_append_sheet(wb, ws2, '2_Controle_Carnes');

  // Aba 3: 3_Lancamentos_Carnes
  const nomeByNumero = new Map(carnesComputados.map((c) => [c.numero, c.contribuinteNome]));
  const lancRows: unknown[][] = [
    ['DIÁRIO DE LANÇAMENTOS — PARCELAS DOS CARNÊS (001 A 100)'],
    ['Registros exportados do sistema web.'],
    [
      'RESUMO:',
      'Total Carnês:',
      resumo.carnesTotal,
      'Total Pix:',
      resumo.carnesPix,
      'Total Dinheiro:',
      resumo.carnesDinheiro,
    ],
    [],
    [
      'ID Lanç.',
      'Data Pagto',
      'Nº Carnê',
      'Contribuinte',
      'Nº Parcela',
      'Valor Pago (R$)',
      'Forma de Repasse',
      'Chave/ID Comprovante Pix',
      'Recebido por',
      'Observações',
    ],
    ...snapshot.lancamentos
      .slice()
      .sort((a, b) => a.codigoSequencial - b.codigoSequencial)
      .map((l) => [
        formatSeqId(l.codigoSequencial),
        formatDateBR(l.dataPagamento),
        formatCarneNumber(l.numeroCarne),
        nomeByNumero.get(l.numeroCarne) ?? '',
        l.numeroParcela,
        l.valorPago,
        l.formaRepasse,
        l.comprovantePixId,
        l.recebidoPor,
        l.observacoes,
      ]),
  ];
  const ws3 = XLSX.utils.aoa_to_sheet(lancRows);
  XLSX.utils.book_append_sheet(wb, ws3, '3_Lancamentos_Carnes');

  // Aba 4: 4_Extra_Carne
  const extraRows: unknown[][] = [
    ['INGRESSOS EXTRA-CARNÊ — CAIXINHA, DOAÇÕES AVULSAS & QR CODE'],
    ['Registros exportados do sistema web.'],
    [
      'RESUMO:',
      'Total Extra-Carnê:',
      resumo.extraTotal,
      'Extra (Pix):',
      resumo.extraPix,
      'Extra (Espécie):',
      resumo.extraDinheiro,
    ],
    [],
    [
      'ID Extra',
      'Data Entrada',
      'Origem / Canal',
      'Doador / Descrição (Opcional)',
      'Valor (R$)',
      'Forma de Repasse',
      'Recebido por',
      'ID Comprovante Pix / Observações',
    ],
    ...snapshot.extras
      .slice()
      .sort((a, b) => a.codigoSequencial - b.codigoSequencial)
      .map((e) => [
        formatExtraId(e.codigoSequencial),
        formatDateBR(e.dataEntrada),
        e.origemCanal,
        e.doadorDescricao,
        e.valor,
        e.formaRepasse,
        e.recebidoPor,
        [e.comprovantePixId, e.observacoes].filter(Boolean).join(' — '),
      ]),
  ];
  const ws4 = XLSX.utils.aoa_to_sheet(extraRows);
  XLSX.utils.book_append_sheet(wb, ws4, '4_Extra_Carne');

  // Aba 5 opcional: 5_Despesas_Obra
  if (snapshot.despesas.length > 0) {
    const despRows: unknown[][] = [
      ['DESPESAS DA OBRA — ENERGIA SOLAR & AR-CONDICIONADO'],
      [],
      ['Data', 'Categoria', 'Descrição', 'Fornecedor', 'Valor (R$)', 'Forma Pagamento', 'Observações'],
      ...snapshot.despesas.map((d) => [
        formatDateBR(d.dataDespesa),
        d.categoria,
        d.descricao,
        d.fornecedor,
        d.valor,
        d.formaPagamento,
        d.observacoes,
      ]),
    ];
    const ws5 = XLSX.utils.aoa_to_sheet(despRows);
    XLSX.utils.book_append_sheet(wb, ws5, '5_Despesas_Obra');
  }

  const stamp = todayISO();
  XLSX.writeFile(wb, `Controle_Carnes_Senhor_do_Bonfim_${stamp}.xlsx`);
}

