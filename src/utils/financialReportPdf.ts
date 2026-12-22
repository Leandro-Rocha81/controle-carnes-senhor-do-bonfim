import { AppStateSnapshot } from '../types/domain';
import { formatCarneNumber, formatCurrency, formatDateBR, formatExtraId } from './formatters';
import { fromCents, toCents } from './pixPdfParser';

export interface FinancialReportParams {
  snapshot: AppStateSnapshot;
  dataInicial: string; // YYYY-MM-DD
  dataFinal: string; // YYYY-MM-DD
  actorEmail: string;
}

export interface FinancialReportLine {
  data: string;
  origem: string;
  descricao: string;
  repasse: string;
  valorCents: number;
}

export interface FinancialReportSummary {
  dataInicial: string;
  dataFinal: string;
  saldoInicialCents: number;
  totalEntradasCents: number;
  totalSaidasCents: number;
  saldoFinalCents: number;
  entradas: FinancialReportLine[];
  saidas: FinancialReportLine[];
  pixLiquidoPeriodoCents: number;
  dinheiroLiquidoPeriodoCents: number;
}

export function buildFinancialReportData(
  snapshot: AppStateSnapshot,
  dataInicial: string,
  dataFinal: string,
): FinancialReportSummary {
  const carneById = new Map(snapshot.carnes.map((c) => [c.id, c]));

  let saldoInicialCents = 0;
  let pixLiquidoPeriodoCents = 0;
  let dinheiroLiquidoPeriodoCents = 0;

  const entradas: FinancialReportLine[] = [];
  const saidas: FinancialReportLine[] = [];

  for (const l of snapshot.lancamentos) {
    const cents = toCents(l.valorPago);
    if (l.dataPagamento < dataInicial) {
      saldoInicialCents += cents;
    } else if (l.dataPagamento <= dataFinal) {
      const carne = carneById.get(l.carneId);
      const nome = carne?.contribuinteNome ? ` — ${carne.contribuinteNome}` : '';
      entradas.push({
        data: l.dataPagamento,
        origem: 'Carnê',
        descricao: `Carnê ${formatCarneNumber(l.numeroCarne)} · Parc. ${String(l.numeroParcela).padStart(2, '0')}${nome}`,
        repasse: l.formaRepasse,
        valorCents: cents,
      });
      if (l.formaRepasse === 'Pix') pixLiquidoPeriodoCents += cents;
      else dinheiroLiquidoPeriodoCents += cents;
    }
  }

  for (const e of snapshot.extras) {
    const cents = toCents(e.valor);
    if (e.dataEntrada < dataInicial) {
      saldoInicialCents += cents;
    } else if (e.dataEntrada <= dataFinal) {
      entradas.push({
        data: e.dataEntrada,
        origem: 'Extra-Carnê',
        descricao: `${formatExtraId(e.codigoSequencial)} · ${e.origemCanal}${e.doadorDescricao ? ` — ${e.doadorDescricao}` : ''}`,
        repasse: e.formaRepasse,
        valorCents: cents,
      });
      if (e.formaRepasse === 'Pix') pixLiquidoPeriodoCents += cents;
      else dinheiroLiquidoPeriodoCents += cents;
    }
  }

  for (const ex of snapshot.excedentes ?? []) {
    const cents = toCents(ex.valor);
    const signed = ex.tipoAjuste === 'entrada' ? cents : -cents;
    if (ex.dataAjuste < dataInicial) {
      saldoInicialCents += signed;
    } else if (ex.dataAjuste <= dataFinal) {
      if (ex.tipoAjuste === 'entrada') {
        entradas.push({
          data: ex.dataAjuste,
          origem: 'Excedente Pix',
          descricao: `EXC-${String(ex.codigoSequencial).padStart(3, '0')} · ${ex.motivo}`,
          repasse: 'Pix',
          valorCents: cents,
        });
        pixLiquidoPeriodoCents += cents;
      } else {
        saidas.push({
          data: ex.dataAjuste,
          origem: 'Excedente Pix (Ajuste)',
          descricao: `EXC-${String(ex.codigoSequencial).padStart(3, '0')} · ${ex.motivo}`,
          repasse: 'Pix',
          valorCents: cents,
        });
        pixLiquidoPeriodoCents -= cents;
      }
    }
  }

  for (const d of snapshot.despesas) {
    const cents = toCents(d.valor);
    if (d.dataDespesa < dataInicial) {
      saldoInicialCents -= cents;
    } else if (d.dataDespesa <= dataFinal) {
      saidas.push({
        data: d.dataDespesa,
        origem: d.categoria,
        descricao: `${d.descricao}${d.fornecedor ? ` (${d.fornecedor})` : ''}`,
        repasse: d.formaPagamento,
        valorCents: cents,
      });
      if (d.formaPagamento === 'Pix') pixLiquidoPeriodoCents -= cents;
      else if (d.formaPagamento === 'Dinheiro') dinheiroLiquidoPeriodoCents -= cents;
    }
  }

  entradas.sort((a, b) => a.data.localeCompare(b.data) || a.origem.localeCompare(b.origem));
  saidas.sort((a, b) => a.data.localeCompare(b.data) || a.origem.localeCompare(b.origem));

  const totalEntradasCents = entradas.reduce((s, r) => s + r.valorCents, 0);
  const totalSaidasCents = saidas.reduce((s, r) => s + r.valorCents, 0);
  const saldoFinalCents = saldoInicialCents + totalEntradasCents - totalSaidasCents;

  return {
    dataInicial,
    dataFinal,
    saldoInicialCents,
    totalEntradasCents,
    totalSaidasCents,
    saldoFinalCents,
    entradas,
    saidas,
    pixLiquidoPeriodoCents,
    dinheiroLiquidoPeriodoCents,
  };
}

async function fetchLogoDataUrl(): Promise<string | null> {
  try {
    const resp = await fetch('/logo-santuario.png');
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function generateFinancialReportPdf(
  params: FinancialReportParams,
): Promise<FinancialReportSummary> {
  const { snapshot, dataInicial, dataFinal, actorEmail } = params;
  if (!dataInicial || !dataFinal || dataInicial > dataFinal) {
    throw new Error('Período inválido: a data inicial deve ser menor ou igual à data final.');
  }

  const report = buildFinancialReportData(snapshot, dataInicial, dataFinal);
  const [{ jsPDF }, { default: autoTable }, logoDataUrl] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    fetchLogoDataUrl(),
  ]);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const emissionText = new Date().toLocaleString('pt-BR');

  // Cabeçalho Institucional
  doc.setFillColor(158, 50, 28); // #9e321c
  doc.rect(0, 0, pageWidth, 30, 'F');
  doc.setFillColor(242, 203, 22); // #f2cb16
  doc.rect(0, 30, pageWidth, 2, 'F');

  if (logoDataUrl) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin, 5, 18, 20, 2, 2, 'F');
      doc.addImage(logoDataUrl, 'PNG', margin + 1.5, 6, 15, 18);
    } catch {
      // ignora erro de imagem preservando texto
    }
  }

  const textX = logoDataUrl ? margin + 22 : margin;
  doc.setTextColor(242, 203, 22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(snapshot.campanha.paroquiaNome.toUpperCase(), textX, 11);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text('Extrato e Relatório Financeiro', textX, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `${snapshot.campanha.nome} · Período: ${formatDateBR(dataInicial)} a ${formatDateBR(dataFinal)}`,
    textX,
    24,
  );

  // Quadro Resumo Consolidado
  let cursorY = 39;
  doc.setTextColor(43, 20, 16);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Resumo Consolidado do Período', margin, cursorY);
  cursorY += 3;

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    theme: 'grid',
    head: [['Saldo Inicial', 'Total de Entradas', 'Total de Saídas', 'Saldo Final do Período']],
    body: [
      [
        formatCurrency(fromCents(report.saldoInicialCents)),
        formatCurrency(fromCents(report.totalEntradasCents)),
        formatCurrency(fromCents(report.totalSaidasCents)),
        formatCurrency(fromCents(report.saldoFinalCents)),
      ],
    ],
    headStyles: {
      fillColor: [116, 32, 16],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'right',
    },
    bodyStyles: {
      fontSize: 10,
      fontStyle: 'bold',
      halign: 'right',
      textColor: [43, 20, 16],
      fillColor: [250, 246, 240],
    },
  });

  // @ts-expect-error lastAutoTable é injetado pelo plugin jspdf-autotable
  cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 18) + 8;

  // Entradas discriminadas
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(20, 122, 85);
  doc.text(`Entradas Financeiras (${report.entradas.length})`, margin, cursorY);
  cursorY += 2.5;

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    theme: 'striped',
    head: [['Data', 'Origem', 'Descrição', 'Meio', 'Valor']],
    body:
      report.entradas.length === 0
        ? [['—', '—', 'Nenhuma entrada registrada neste período.', '—', 'R$ 0,00']]
        : report.entradas.map((r) => [
            formatDateBR(r.data),
            r.origem,
            r.descricao,
            r.repasse,
            formatCurrency(fromCents(r.valorCents)),
          ]),
    foot: [['', '', 'Total de Entradas no Período', '', formatCurrency(fromCents(report.totalEntradasCents))]],
    headStyles: { fillColor: [20, 122, 85], fontSize: 8, textColor: [255, 255, 255] },
    bodyStyles: { fontSize: 7.5, textColor: [43, 20, 16] },
    footStyles: { fillColor: [236, 253, 245], textColor: [6, 95, 70], fontStyle: 'bold', fontSize: 8 },
    columnStyles: {
      0: { cellWidth: 22 },
      1: { cellWidth: 26 },
      3: { cellWidth: 20 },
      4: { cellWidth: 26, halign: 'right' },
    },
  });

  // @ts-expect-error lastAutoTable é injetado pelo plugin jspdf-autotable
  cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 20) + 8;

  // Saídas discriminadas
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(158, 50, 28);
  doc.text(`Saídas e Ajustes de Redução (${report.saidas.length})`, margin, cursorY);
  cursorY += 2.5;

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    theme: 'striped',
    head: [['Data', 'Categoria / Origem', 'Descrição', 'Meio', 'Valor']],
    body:
      report.saidas.length === 0
        ? [['—', '—', 'Nenhuma saída registrada neste período.', '—', 'R$ 0,00']]
        : report.saidas.map((r) => [
            formatDateBR(r.data),
            r.origem,
            r.descricao,
            r.repasse,
            formatCurrency(fromCents(r.valorCents)),
          ]),
    foot: [['', '', 'Total de Saídas no Período', '', formatCurrency(fromCents(report.totalSaidasCents))]],
    headStyles: { fillColor: [158, 50, 28], fontSize: 8, textColor: [255, 255, 255] },
    bodyStyles: { fontSize: 7.5, textColor: [43, 20, 16] },
    footStyles: { fillColor: [254, 242, 242], textColor: [127, 29, 29], fontStyle: 'bold', fontSize: 8 },
    columnStyles: {
      0: { cellWidth: 22 },
      1: { cellWidth: 32 },
      3: { cellWidth: 20 },
      4: { cellWidth: 26, halign: 'right' },
    },
  });

  // @ts-expect-error lastAutoTable é injetado pelo plugin jspdf-autotable
  cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 20) + 8;

  // Nota técnica de fechamento Pix vs Dinheiro no período
  if (cursorY > doc.internal.pageSize.getHeight() - 32) {
    doc.addPage();
    cursorY = 20;
  }
  doc.setFillColor(253, 246, 220);
  doc.setDrawColor(214, 148, 42);
  doc.roundedRect(margin, cursorY, pageWidth - margin * 2, 16, 2, 2, 'FD');
  doc.setTextColor(116, 32, 16);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Movimentação Líquida por Meio (no período selecionado):', margin + 4, cursorY + 6);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Conta Pix: ${formatCurrency(fromCents(report.pixLiquidoPeriodoCents))}   |   Dinheiro/Espécie: ${formatCurrency(fromCents(report.dinheiroLiquidoPeriodoCents))}   |   Emitido por: ${actorEmail || 'Tesouraria'}`,
    margin + 4,
    cursorY + 11.5,
  );

  // Rodapé com paginação X de Y
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    const h = doc.internal.pageSize.getHeight();
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 76, 67);
    doc.text(
      `${snapshot.campanha.paroquiaNome} · Emitido em ${emissionText}`,
      margin,
      h - 8,
    );
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - margin, h - 8, { align: 'right' });
  }

  doc.save(`Extrato_Financeiro_${dataInicial}_a_${dataFinal}.pdf`);
  return report;
}
