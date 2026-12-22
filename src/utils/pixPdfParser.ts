const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB

export function toCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function normalizePdfText(raw: string): string {
  return raw.replace(/[\u00a0\u2007\u202f\t]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function parsePtBrCurrencyToCents(raw: string): number | null {
  const cleaned = raw
    .replace(/R\$/gi, '')
    .replace(/[\u00a0\u2007\u202f\s]/g, '')
    .trim();
  if (!cleaned) return null;

  // Formato brasileiro: 7.727,30 ou 123,45 ou 1000,00
  const brMatch = cleaned.match(/^(-)?(\d{1,3}(?:\.\d{3})*|\d+),(\d{2})$/);
  if (brMatch) {
    const sign = brMatch[1] ? -1 : 1;
    const intPart = Number(brMatch[2].replace(/\./g, ''));
    const decPart = Number(brMatch[3]);
    if (!Number.isFinite(intPart) || !Number.isFinite(decPart)) return null;
    return sign * (intPart * 100 + decPart);
  }

  // Fallback inteiro sem centavos
  const intMatch = cleaned.match(/^(-)?(\d{1,3}(?:\.\d{3})*|\d+)$/);
  if (intMatch) {
    const sign = intMatch[1] ? -1 : 1;
    const intPart = Number(intMatch[2].replace(/\./g, ''));
    if (!Number.isFinite(intPart)) return null;
    return sign * intPart * 100;
  }

  return null;
}

export interface PdfTextItemLike {
  str?: string;
  transform?: number[];
}

/**
 * Reconstrói o texto da página na ordem visual de leitura (de cima para baixo,
 * da esquerda para a direita), corrigindo PDFs cujos streams internos gravam
 * colunas invertidas (ex.: valor "R$ 7.727,30" antes de "Total no período").
 */
export function reconstructVisualPageText(items: ReadonlyArray<PdfTextItemLike>): string {
  const lines: Array<{ y: number; cells: Array<{ x: number; text: string }> }> = [];

  for (const item of items) {
    const raw = typeof item.str === 'string' ? item.str : '';
    const text = normalizePdfText(raw);
    if (!text) continue;
    const x = Array.isArray(item.transform) ? (item.transform[4] ?? 0) : 0;
    const y = Array.isArray(item.transform) ? (item.transform[5] ?? 0) : 0;

    const existingLine = lines.find((line) => Math.abs(line.y - y) <= 3.5);
    if (existingLine) {
      existingLine.cells.push({ x, text });
    } else {
      lines.push({ y, cells: [{ x, text }] });
    }
  }

  lines.sort((a, b) => b.y - a.y);

  return lines
    .map((line) =>
      line.cells
        .sort((a, b) => a.x - b.x)
        .map((c) => c.text)
        .join(' '),
    )
    .join('\n');
}

export function extractTotalNoPeriodoFromText(rawText: string): number | null {
  const normalized = normalizePdfText(rawText);
  // Prioriza o padrão exato do extrato TheosPix ("Total no período R$ 7.727,30")
  const forwardRegex =
    /total\s+no\s+per[ií]odo\s*(?:R\$\s*)?(-?\d{1,3}(?:\.\d{3})*(?:,\d{2})|-?\d+(?:,\d{2}))/gi;
  let lastMatch: RegExpExecArray | null = null;
  let current: RegExpExecArray | null;
  while ((current = forwardRegex.exec(normalized)) !== null) {
    lastMatch = current;
  }
  if (lastMatch) {
    return parsePtBrCurrencyToCents(lastMatch[1]);
  }

  // Fallback caso o texto chegue sem ordenação de coordenadas (valor antes do rótulo)
  const reverseRegex =
    /(?:R\$\s*)?(-?\d{1,3}(?:\.\d{3})*,\d{2}|-?\d+,\d{2})\s+total\s+no\s+per[ií]odo/gi;
  let lastReverse: RegExpExecArray | null = null;
  while ((current = reverseRegex.exec(normalized)) !== null) {
    lastReverse = current;
  }
  if (lastReverse) {
    return parsePtBrCurrencyToCents(lastReverse[1]);
  }

  return null;
}

export function extractPeriodoFromText(rawText: string): string {
  const normalized = normalizePdfText(rawText);
  const match = normalized.match(
    /per[ií]odo\s+lan[cç]amento\s*:\s*(\d{2}\/\d{2}\/\d{4}\s*a\s*\d{2}\/\d{2}\/\d{4})/i,
  );
  return match ? match[1].trim() : '';
}

export interface PixReconciliationDecision {
  sistemaPixCents: number;
  extratoTotalCents: number;
  diferencaCents: number; // extrato - sistema
  tipoAjuste: 'entrada' | 'saida' | 'conciliado';
  valorAjusteAbsCents: number;
  saldoPosConciliacaoCents: number;
}

export function reconcilePixBalanceCents(
  sistemaPixCents: number,
  extratoTotalCents: number,
): PixReconciliationDecision {
  const sys = Math.round(sistemaPixCents);
  const pdf = Math.round(extratoTotalCents);
  const diff = pdf - sys;
  if (diff === 0) {
    return {
      sistemaPixCents: sys,
      extratoTotalCents: pdf,
      diferencaCents: 0,
      tipoAjuste: 'conciliado',
      valorAjusteAbsCents: 0,
      saldoPosConciliacaoCents: sys,
    };
  }
  return {
    sistemaPixCents: sys,
    extratoTotalCents: pdf,
    diferencaCents: diff,
    tipoAjuste: diff > 0 ? 'entrada' : 'saida',
    valorAjusteAbsCents: Math.abs(diff),
    saldoPosConciliacaoCents: sys + diff,
  };
}

export function validatePdfHeaderBytes(bytes: Uint8Array, fileName: string): void {
  if (!fileName.toLowerCase().endsWith('.pdf')) {
    throw new Error('Envie exclusivamente arquivos com extensão .pdf.');
  }
  if (bytes.byteLength < 8) {
    throw new Error('O arquivo PDF enviado está vazio ou corrompido.');
  }
  if (bytes.byteLength > MAX_PDF_BYTES) {
    throw new Error('O arquivo PDF excede o limite de segurança de 15 MB.');
  }
  const header = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4]);
  if (header !== '%PDF-') {
    throw new Error('Arquivo inválido: o conteúdo não corresponde a um documento PDF autêntico.');
  }
}

export interface ParsedPixPdfResult {
  arquivoNome: string;
  totalPaginas: number;
  periodoExtrato: string;
  valorExtrato: number;
  valorExtratoCents: number;
  trechoUltimaPagina: string;
}

export async function parsePixStatementPdf(file: File): Promise<ParsedPixPdfResult> {
  if (file.type && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('Tipo de arquivo não permitido. Selecione um extrato em PDF.');
  }
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  validatePdfHeaderBytes(bytes, file.name);

  const pdfjsLib = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

  const loadingTask = pdfjsLib.getDocument({
    data: bytes.slice(),
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;
  try {
    if (pdf.numPages < 1) {
      throw new Error('O PDF enviado não contém páginas legíveis.');
    }

    const extractPageText = async (pageNum: number): Promise<string> => {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      return reconstructVisualPageText(
        content.items as ReadonlyArray<PdfTextItemLike>,
      );
    };

    const firstPageText = await extractPageText(1);
    const lastPageText =
      pdf.numPages === 1 ? firstPageText : await extractPageText(pdf.numPages);

    const periodoExtrato = extractPeriodoFromText(firstPageText);
    const totalCents = extractTotalNoPeriodoFromText(lastPageText);

    if (totalCents === null) {
      throw new Error(
        `Não foi possível localizar o campo "Total no período" na última página (${pdf.numPages}/${pdf.numPages}) do PDF. Verifique se este é o extrato oficial Pix (TheosPix).`,
      );
    }

    const normalizedLast = normalizePdfText(lastPageText);
    const idx = normalizedLast.toLowerCase().lastIndexOf('total no per');
    const trecho =
      idx >= 0
        ? normalizedLast.slice(Math.max(0, idx - 40), Math.min(normalizedLast.length, idx + 80))
        : normalizedLast.slice(-120);

    return {
      arquivoNome: file.name,
      totalPaginas: pdf.numPages,
      periodoExtrato,
      valorExtrato: fromCents(totalCents),
      valorExtratoCents: totalCents,
      trechoUltimaPagina: trecho,
    };
  } finally {
    await loadingTask.destroy();
  }
}
