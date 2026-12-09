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
import { todayISO } from './formatters';

const S_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';

const REQUIRED_SHEETS = [
  '1_Resumo_Geral',
  '2_Controle_Carnes',
  '3_Lancamentos_Carnes',
  '4_Extra_Carne',
] as const;

const EXPECTED_CONTROLE_HEADERS = [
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
  'Parc. 01',
  'Parc. 02',
  'Parc. 03',
  'Parc. 04',
  'Parc. 05',
  'Parc. 06',
  'Parc. 07',
  'Parc. 08',
  'Parc. 09',
  'Parc. 10',
  'Parc. 11',
  'Parc. 12',
] as const;

const EXPECTED_LANCAMENTOS_HEADERS = [
  'ID Lanç.',
  'Data Pagto',
  'Nº Carnê',
  'Contribuinte (Automático)',
  'Nº Parcela',
  'Valor Pago (R$)',
  'Forma de Repasse',
  'Chave/ID Comprovante Pix',
  'Observações',
] as const;

const EXPECTED_EXTRA_HEADERS = [
  'ID Extra',
  'Data Entrada',
  'Origem / Canal',
  'Doador / Descrição (Opcional)',
  'Valor (R$)',
  'Forma de Repasse',
  'Recebido por',
  'ID Comprovante Pix / Observações',
] as const;

export class ExcelLayoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExcelLayoutError';
  }
}

function normHeader(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function validateHeaderRow(
  sheetName: string,
  row: unknown[] | undefined,
  rowNumber1Based: number,
  expectedHeaders: readonly string[],
): void {
  if (!row || row.length < expectedHeaders.length) {
    throw new ExcelLayoutError(
      `Layout incompatível na aba "${sheetName}": a linha ${rowNumber1Based} deve conter exatamente as ${expectedHeaders.length} colunas do modelo oficial.`,
    );
  }
  for (let i = 0; i < expectedHeaders.length; i++) {
    const actual = normHeader(row[i]);
    const expected = normHeader(expectedHeaders[i]);
    if (actual !== expected) {
      const colLetter = colIndexToLetter(i);
      throw new ExcelLayoutError(
        `Layout incompatível na aba "${sheetName}" (célula ${colLetter}${rowNumber1Based}): esperado "${expectedHeaders[i]}", encontrado "${String(row[i] ?? '').trim() || '(vazio)'}". Use exatamente o modelo oficial v4.`,
      );
    }
  }
  const hasUnexpectedExtraCols = row
    .slice(expectedHeaders.length)
    .some((cell) => normHeader(cell) !== '');
  if (hasUnexpectedExtraCols) {
    throw new ExcelLayoutError(
      `Layout incompatível na aba "${sheetName}": foram detectadas colunas extras além do padrão oficial (${expectedHeaders.length} colunas).`,
    );
  }
}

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

function dateISOToExcelSerial(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? '').trim());
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (!Number.isFinite(ms)) return null;
  return Math.round(ms / 86400000) + 25569;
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

function extractRecebidoPorFromObs(rawObs: string): {
  recebidoPor: string;
  observacoes: string;
} {
  const trimmed = rawObs.trim();
  const m = /^\[Recebido por:\s*([^\]]+)\]\s*(.*)$/i.exec(trimmed);
  if (m) {
    return {
      recebidoPor: m[1].trim(),
      observacoes: m[2].trim(),
    };
  }
  return { recebidoPor: '', observacoes: trimmed };
}

function formatObsWithRecebidoPor(observacoes: string, recebidoPor: string): string {
  const rec = recebidoPor.trim();
  const obs = observacoes.trim();
  if (!rec) return obs;
  if (obs.toLowerCase().includes(`[recebido por: ${rec.toLowerCase()}]`)) {
    return obs;
  }
  return obs ? `[Recebido por: ${rec}] ${obs}` : `[Recebido por: ${rec}]`;
}

/**
 * Valida estritamente se o arquivo .xlsx segue fielmente o layout oficial v4
 * (4 abas exatas e cabeçalhos originais) antes de extrair os dados.
 */
export function parseWorkbookImport(
  buffer: ArrayBuffer,
  fileName?: string,
): ImportedExcelPayload {
  if (fileName && !fileName.toLowerCase().endsWith('.xlsx')) {
    throw new ExcelLayoutError(
      'Formato inválido: envie exclusivamente uma planilha .xlsx seguindo o modelo oficial do Santuário.',
    );
  }

  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  } catch {
    throw new ExcelLayoutError(
      'Não foi possível abrir o arquivo enviado. Verifique se ele é um arquivo .xlsx válido.',
    );
  }

  const missingSheets = REQUIRED_SHEETS.filter((name) => !wb.SheetNames.includes(name));
  const extraSheets = wb.SheetNames.filter(
    (name) => !(REQUIRED_SHEETS as readonly string[]).includes(name),
  );

  if (missingSheets.length > 0 || extraSheets.length > 0) {
    const parts: string[] = [];
    if (missingSheets.length > 0) {
      parts.push(`abas ausentes (${missingSheets.join(', ')})`);
    }
    if (extraSheets.length > 0) {
      parts.push(`abas não reconhecidas (${extraSheets.join(', ')})`);
    }
    throw new ExcelLayoutError(
      `Planilha rejeitada por layout diferente do modelo oficial: ${parts.join('; ')}. Baixe o modelo atualizado na seção ao lado e utilize exatamente as 4 abas padrão.`,
    );
  }

  const payload: ImportedExcelPayload = {
    carnesUpdates: [],
    lancamentos: [],
    extras: [],
  };

  // 1_Resumo_Geral -> Validação âncora + C4 (Meta do Projeto)
  const resumoSheet = wb.Sheets['1_Resumo_Geral'];
  const resumoRows = XLSX.utils.sheet_to_json<unknown[]>(resumoSheet, {
    header: 1,
    defval: '',
  });
  const a4Label = normHeader(resumoRows[3]?.[0]);
  const a11Label = normHeader(resumoRows[10]?.[0]);
  const g11Label = normHeader(resumoRows[10]?.[6]);
  if (
    !a4Label.includes('meta do projeto') ||
    a11Label !== 'origem da entrada' ||
    g11Label !== 'situação do carnê'
  ) {
    throw new ExcelLayoutError(
      'Layout incompatível na aba "1_Resumo_Geral": estrutura dos blocos ou rótulos principais (A4, A11, G11) não corresponde ao modelo oficial v4.',
    );
  }

  const metaCell = resumoSheet['C4']?.v ?? resumoRows[3]?.[2];
  const metaParsed = parseCellNumber(metaCell);
  if (metaParsed === null || metaParsed <= 0) {
    throw new ExcelLayoutError(
      'Valor inválido em "1_Resumo_Geral" (célula C4): informe um valor numérico positivo para a Meta do Projeto.',
    );
  }
  payload.metaValor = metaParsed;

  // 2_Controle_Carnes -> linha 4 (cabeçalhos) e linhas 5+
  const controleSheet = wb.Sheets['2_Controle_Carnes'];
  const controleRows = XLSX.utils.sheet_to_json<unknown[]>(controleSheet, {
    header: 1,
    defval: '',
  });
  validateHeaderRow('2_Controle_Carnes', controleRows[3], 4, EXPECTED_CONTROLE_HEADERS);

  for (let r = 4; r < controleRows.length; r++) {
    const row = controleRows[r];
    if (!row || row.length === 0) continue;
    const numRaw = String(row[0] ?? '').trim();
    if (!numRaw) {
      const hasAnyData = row.slice(1, 10).some((cell) => String(cell ?? '').trim() !== '');
      if (hasAnyData) {
        throw new ExcelLayoutError(
          `Linha ${r + 1} da aba "2_Controle_Carnes" possui dados sem Nº Carnê na coluna A.`,
        );
      }
      continue;
    }
    if (numRaw.toUpperCase() === 'TOTAL') continue;

    if (!/^\d+$/.test(numRaw)) {
      throw new ExcelLayoutError(
        `Linha ${r + 1} da aba "2_Controle_Carnes": Nº Carnê inválido ("${numRaw}").`,
      );
    }
    const numero = parseInt(numRaw, 10);
    if (!Number.isFinite(numero) || numero < 1 || numero > 5000) {
      throw new ExcelLayoutError(
        `Linha ${r + 1} da aba "2_Controle_Carnes": Nº Carnê fora da faixa permitida (${numero}).`,
      );
    }

    const contribuinteNome = String(row[1] ?? '').trim();
    const telefone = String(row[2] ?? '').trim();
    const valorRaw = String(row[3] ?? '').trim();
    const valorSugerido = parseCellNumber(row[3]);
    if (valorRaw !== '' && (valorSugerido === null || valorSugerido < 0)) {
      throw new ExcelLayoutError(
        `Linha ${r + 1} da aba "2_Controle_Carnes" (Carnê ${numero}): Valor Sugerido inválido ("${valorRaw}").`,
      );
    }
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

  // 3_Lancamentos_Carnes -> linha 5 (9 cabeçalhos) e linhas 6+
  const lancSheet = wb.Sheets['3_Lancamentos_Carnes'];
  const lancRows = XLSX.utils.sheet_to_json<unknown[]>(lancSheet, {
    header: 1,
    defval: '',
  });
  validateHeaderRow('3_Lancamentos_Carnes', lancRows[4], 5, EXPECTED_LANCAMENTOS_HEADERS);

  for (let r = 5; r < lancRows.length; r++) {
    const row = lancRows[r];
    if (!row) continue;

    // Colunas de entrada real: B (1), C (2), E (4), F (5), G (6), H (7), I (8)
    const hasManualInput = [row[1], row[2], row[4], row[5], row[6], row[7], row[8]].some(
      (v) => String(v ?? '').trim() !== '',
    );
    if (!hasManualInput) continue;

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
      throw new ExcelLayoutError(
        `Linha ${r + 1} da aba "3_Lancamentos_Carnes" está incompleta ou com valores inválidos (verifique Nº Carnê, Nº Parcela de 1 a 12 e Valor Pago).`,
      );
    }

    const rawDate = String(row[1] ?? '').trim();
    const parsedDate = parseCellDateISO(row[1]);
    if (rawDate && !parsedDate) {
      throw new ExcelLayoutError(
        `Linha ${r + 1} da aba "3_Lancamentos_Carnes": Data Pagto inválida ("${rawDate}").`,
      );
    }
    const { recebidoPor, observacoes } = extractRecebidoPorFromObs(
      String(row[8] ?? ''),
    );

    payload.lancamentos.push({
      numeroCarne,
      numeroParcela,
      dataPagamento: parsedDate || todayISO(),
      valorPago,
      formaRepasse: parseFormaRepasse(row[6]),
      comprovantePixId: String(row[7] ?? '').trim(),
      recebidoPor,
      observacoes,
    });
  }

  // 4_Extra_Carne -> linha 5 (8 cabeçalhos) e linhas 6+
  const extraSheet = wb.Sheets['4_Extra_Carne'];
  const extraRows = XLSX.utils.sheet_to_json<unknown[]>(extraSheet, {
    header: 1,
    defval: '',
  });
  validateHeaderRow('4_Extra_Carne', extraRows[4], 5, EXPECTED_EXTRA_HEADERS);

  for (let r = 5; r < extraRows.length; r++) {
    const row = extraRows[r];
    if (!row) continue;

    const hasManualInput = [
      row[1],
      row[2],
      row[3],
      row[4],
      row[5],
      row[6],
      row[7],
    ].some((v) => String(v ?? '').trim() !== '');
    if (!hasManualInput) continue;

    const valor = parseCellNumber(row[4]);
    if (valor === null || valor <= 0) {
      throw new ExcelLayoutError(
        `Linha ${r + 1} da aba "4_Extra_Carne" possui informações sem um Valor (R$) válido maior que zero.`,
      );
    }

    const rawDate = String(row[1] ?? '').trim();
    const parsedDate = parseCellDateISO(row[1]);
    if (rawDate && !parsedDate) {
      throw new ExcelLayoutError(
        `Linha ${r + 1} da aba "4_Extra_Carne": Data Entrada inválida ("${rawDate}").`,
      );
    }

    payload.extras.push({
      dataEntrada: parsedDate || todayISO(),
      origemCanal: parseCanalExtra(row[2]),
      doadorDescricao: String(row[3] ?? '').trim(),
      valor,
      formaRepasse: parseFormaRepasse(row[5]),
      recebidoPor: String(row[6] ?? '').trim(),
      comprovantePixId: String(row[7] ?? '').trim(),
      observacoes: '',
    });
  }

  return payload;
}

// ---------- Helpers OOXML para geração fiel baseada no modelo v4 ----------

function colIndexToLetter(index0: number): string {
  let n = index0 + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function colLetterToIndex(col: string): number {
  let acc = 0;
  for (let i = 0; i < col.length; i++) {
    acc = acc * 26 + (col.charCodeAt(i) - 64);
  }
  return acc - 1;
}

function sanitizeXmlText(text: string): string {
  // Remove caracteres de controle inválidos em XML 1.0
  // eslint-disable-next-line no-control-regex
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

function parseXmlDocument(xmlText: string): Document {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('Erro interno ao processar XML da planilha modelo.');
  }
  return doc;
}

function serializeXmlDocument(doc: Document): string {
  const xml = new XMLSerializer().serializeToString(doc);
  if (xml.startsWith('<?xml')) return xml;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n${xml}`;
}

function clearCellChildren(cell: Element): void {
  while (cell.firstChild) {
    cell.removeChild(cell.firstChild);
  }
}

function createStyledCell(doc: Document, ref: string, styleId: string): Element {
  const c = doc.createElementNS(S_NS, 'c');
  c.setAttribute('r', ref);
  c.setAttribute('s', styleId);
  return c;
}

function setCellNumber(cell: Element, num: number): void {
  cell.removeAttribute('t');
  clearCellChildren(cell);
  const v = cell.ownerDocument.createElementNS(S_NS, 'v');
  v.textContent = String(num);
  cell.appendChild(v);
}

function setCellInlineString(cell: Element, text: string): void {
  clearCellChildren(cell);
  const clean = sanitizeXmlText(text);
  if (!clean) {
    cell.removeAttribute('t');
    return;
  }
  cell.setAttribute('t', 'inlineStr');
  const isEl = cell.ownerDocument.createElementNS(S_NS, 'is');
  const tEl = cell.ownerDocument.createElementNS(S_NS, 't');
  if (/^\s|\s$|\n/.test(clean)) {
    tEl.setAttributeNS(XML_NS, 'xml:space', 'preserve');
  }
  tEl.textContent = clean;
  isEl.appendChild(tEl);
  cell.appendChild(isEl);
}

function setCellFormula(
  cell: Element,
  formula: string,
  cachedValue: number | string | null,
  options?: { isStringResult?: boolean; volatileCa?: boolean },
): void {
  clearCellChildren(cell);
  const f = cell.ownerDocument.createElementNS(S_NS, 'f');
  if (options?.volatileCa) {
    f.setAttribute('ca', '1');
  }
  f.textContent = formula;
  cell.appendChild(f);

  if (options?.isStringResult) {
    cell.setAttribute('t', 'str');
    if (typeof cachedValue === 'string' && cachedValue !== '') {
      const v = cell.ownerDocument.createElementNS(S_NS, 'v');
      v.textContent = sanitizeXmlText(cachedValue);
      cell.appendChild(v);
    }
  } else {
    cell.removeAttribute('t');
    if (typeof cachedValue === 'number' && Number.isFinite(cachedValue)) {
      const v = cell.ownerDocument.createElementNS(S_NS, 'v');
      v.textContent = String(cachedValue);
      cell.appendChild(v);
    }
  }
}

function findCellInDoc(doc: Document, coord: string): Element | null {
  const cells = doc.getElementsByTagNameNS(S_NS, 'c');
  for (let i = 0; i < cells.length; i++) {
    if (cells[i].getAttribute('r') === coord) return cells[i];
  }
  return null;
}

function findOrCreateCellInRow(
  doc: Document,
  rowEl: Element,
  colIndex0: number,
  styleId: string,
): Element {
  const ref = `${colIndexToLetter(colIndex0)}${rowEl.getAttribute('r')}`;
  const children = rowEl.children;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    const cr = child.getAttribute('r') ?? '';
    if (cr === ref) return child;
    const matchCol = /^([A-Z]+)\d+$/.exec(cr);
    if (matchCol && colLetterToIndex(matchCol[1]) > colIndex0) {
      const inserted = createStyledCell(doc, ref, styleId);
      rowEl.insertBefore(inserted, child);
      return inserted;
    }
  }
  const appended = createStyledCell(doc, ref, styleId);
  rowEl.appendChild(appended);
  return appended;
}

function computeExcelStatusCache(
  c: CarneComputado,
  totalParcelas: number,
): string {
  const manual = c.statusManual.trim();
  if (manual) return manual;
  if (!c.contribuinteNome.trim()) return 'Disponível';
  if (c.parcelasPagas === totalParcelas) {
    return `Quitado (${totalParcelas}/${totalParcelas})`;
  }
  if (c.parcelasPagas === 0) return 'Entregue (Sem Pagto)';
  if (c.parcelasPagas === totalParcelas - 1) {
    return `Faltando 1 Parcela (${c.parcelasPagas}/${totalParcelas})`;
  }
  if (c.diasSemPagar !== null && c.diasSemPagar > 35) {
    return `Atrasado (Faltam ${totalParcelas - c.parcelasPagas} Parc.)`;
  }
  return `Parcial (Faltam ${totalParcelas - c.parcelasPagas} Parc.)`;
}

/**
 * Exporta planilha .xlsx 100% fiel ao modelo oficial v4
 * (paleta, estilos, mesclagens, listas suspensas, fórmulas dinâmicas e gráficos nativos),
 * adaptando intervalos caso o lote ultrapasse 100 carnês ou as tabelas cresçam.
 */
export async function buildOfficialWorkbookBlob(
  snapshot: AppStateSnapshot,
  carnesComputados: CarneComputado[],
  resumo: ResumoGeralComputado,
  templateBufferOverride?: ArrayBuffer,
): Promise<Blob> {
  const [{ default: JSZip }, templateBuffer] = await Promise.all([
    import('jszip'),
    templateBufferOverride
      ? Promise.resolve(templateBufferOverride)
      : fetch('/templates/modelo_oficial_v4.xlsx').then(async (response) => {
          if (!response.ok) {
            throw new Error(
              'Não foi possível carregar o modelo oficial da planilha (.xlsx) no servidor.',
            );
          }
          return response.arrayBuffer();
        }),
  ]);

  const zip = await JSZip.loadAsync(templateBuffer);

  const sortedCarnes = [...carnesComputados].sort((a, b) => a.numero - b.numero);
  const qtdCarnes = Math.max(100, sortedCarnes.length);
  const carneByNum = new Map(sortedCarnes.map((c) => [c.numero, c]));

  const lastCarneRow = 4 + qtdCarnes; // 104 para 100 carnês
  const totalCarneRow = lastCarneRow + 1; // 105 para 100 carnês

  const lancSorted = [...snapshot.lancamentos].sort(
    (a, b) => a.codigoSequencial - b.codigoSequencial,
  );
  const lancEndRow = Math.max(1305, 5 + lancSorted.length);

  const extraSorted = [...snapshot.extras].sort(
    (a, b) => a.codigoSequencial - b.codigoSequencial,
  );
  const extraEndRow = Math.max(505, 5 + extraSorted.length);

  // ---------- 1. Remover calcChain.xml e ativar recálculo total em workbook.xml ----------
  zip.remove('xl/calcChain.xml');

  const ctXmlStr = await zip.file('[Content_Types].xml')?.async('string');
  if (ctXmlStr) {
    const ctDoc = parseXmlDocument(ctXmlStr);
    const overrides = Array.from(ctDoc.getElementsByTagName('Override'));
    for (const ov of overrides) {
      if (ov.getAttribute('PartName') === '/xl/calcChain.xml') {
        ov.parentNode?.removeChild(ov);
      }
    }
    zip.file('[Content_Types].xml', serializeXmlDocument(ctDoc));
  }

  const relsXmlStr = await zip.file('xl/_rels/workbook.xml.rels')?.async('string');
  if (relsXmlStr) {
    const relsDoc = parseXmlDocument(relsXmlStr);
    const rels = Array.from(relsDoc.getElementsByTagName('Relationship'));
    for (const rel of rels) {
      if (rel.getAttribute('Target') === 'calcChain.xml') {
        rel.parentNode?.removeChild(rel);
      }
    }
    zip.file('xl/_rels/workbook.xml.rels', serializeXmlDocument(relsDoc));
  }

  const wbXmlStr = await zip.file('xl/workbook.xml')?.async('string');
  if (wbXmlStr) {
    const wbDoc = parseXmlDocument(wbXmlStr);
    const calcPrList = wbDoc.getElementsByTagNameNS(S_NS, 'calcPr');
    if (calcPrList.length > 0) {
      calcPrList[0].setAttribute('fullCalcOnLoad', '1');
    }
    const defNames = wbDoc.getElementsByTagNameNS(S_NS, 'definedName');
    for (let i = 0; i < defNames.length; i++) {
      const dn = defNames[i];
      if (dn.getAttribute('name') === '_xlnm._FilterDatabase') {
        const lid = dn.getAttribute('localSheetId');
        if (lid === '1') dn.textContent = `'2_Controle_Carnes'!$A$4:$V$${lastCarneRow}`;
        if (lid === '2') dn.textContent = `'3_Lancamentos_Carnes'!$A$5:$I$${lancEndRow}`;
        if (lid === '3') dn.textContent = `'4_Extra_Carne'!$A$5:$H$${extraEndRow}`;
      }
    }
    zip.file('xl/workbook.xml', serializeXmlDocument(wbDoc));
  }

  // ---------- 2. Aba 2_Controle_Carnes (xl/worksheets/sheet2.xml) ----------
  const s2Str = await zip.file('xl/worksheets/sheet2.xml')?.async('string');
  if (!s2Str) throw new Error('Template sem sheet2.xml');
  const s2Doc = parseXmlDocument(s2Str);

  const s2Dim = s2Doc.getElementsByTagNameNS(S_NS, 'dimension')[0];
  s2Dim?.setAttribute('ref', `A1:V${totalCarneRow}`);

  const s2Af = s2Doc.getElementsByTagNameNS(S_NS, 'autoFilter')[0];
  s2Af?.setAttribute('ref', `A4:V${lastCarneRow}`);

  const s2Cfs = s2Doc.getElementsByTagNameNS(S_NS, 'conditionalFormatting');
  for (let i = 0; i < s2Cfs.length; i++) {
    const sqref = s2Cfs[i].getAttribute('sqref') ?? '';
    if (sqref.startsWith('H5:')) s2Cfs[i].setAttribute('sqref', `H5:H${lastCarneRow}`);
    if (sqref.startsWith('K5:')) s2Cfs[i].setAttribute('sqref', `K5:V${lastCarneRow}`);
  }

  const s2Dvs = s2Doc.getElementsByTagNameNS(S_NS, 'dataValidation');
  for (let i = 0; i < s2Dvs.length; i++) {
    const sqref = s2Dvs[i].getAttribute('sqref') ?? '';
    if (sqref.startsWith('D5:')) s2Dvs[i].setAttribute('sqref', `D5:D${lastCarneRow}`);
    if (sqref.startsWith('I5:')) s2Dvs[i].setAttribute('sqref', `I5:I${lastCarneRow}`);
  }

  if (qtdCarnes > 100) {
    const a1Cell = findCellInDoc(s2Doc, 'A1');
    if (a1Cell) {
      setCellInlineString(
        a1Cell,
        `CONTROLE INDIVIDUAL DOS ${qtdCarnes} CARNÊS — ENERGIA SOLAR & AR-CONDICIONADO`,
      );
    }
  }

  const s2SheetData = s2Doc.getElementsByTagNameNS(S_NS, 'sheetData')[0];
  for (const rowEl of Array.from(s2SheetData.getElementsByTagNameNS(S_NS, 'row'))) {
    const r = Number(rowEl.getAttribute('r') ?? '0');
    if (r >= 5) s2SheetData.removeChild(rowEl);
  }

  const s2OddStyles = [30, 12, 26, 9, 9, 10, 31, 32, 26, 33, 34];
  const s2EvenStyles = [35, 36, 37, 38, 38, 39, 40, 41, 37, 42, 43];

  let sumSugerido = 0;
  let sumPrev12x = 0;
  let sumTotalPago = 0;
  let sumParcPagas = 0;
  let countEntreguesNonEmpty = 0;
  const parcelaTotais = Array.from({ length: 12 }, () => 0);

  for (let num = 1; num <= qtdCarnes; num++) {
    const r = 4 + num;
    const styles = r % 2 === 1 ? s2OddStyles : s2EvenStyles;
    const cData = carneByNum.get(num);

    const rowEl = s2Doc.createElementNS(S_NS, 'row');
    rowEl.setAttribute('r', String(r));
    rowEl.setAttribute('spans', '1:22');
    rowEl.setAttribute('ht', '21.95');
    rowEl.setAttribute('customHeight', '1');

    // A: Nº Carnê
    const cA = createStyledCell(s2Doc, `A${r}`, String(styles[0]));
    setCellNumber(cA, num);
    rowEl.appendChild(cA);

    // B: Nome do Contribuinte (vazio se não preenchido para COUNTA funcionar!)
    const cB = createStyledCell(s2Doc, `B${r}`, String(styles[1]));
    const nome = cData?.contribuinteNome.trim() ?? '';
    if (nome) {
      setCellInlineString(cB, nome);
      countEntreguesNonEmpty++;
    }
    rowEl.appendChild(cB);

    // C: Telefone
    const cC = createStyledCell(s2Doc, `C${r}`, String(styles[2]));
    const tel = cData?.telefone.trim() ?? '';
    if (tel) setCellInlineString(cC, tel);
    rowEl.appendChild(cC);

    // D: Valor Sugerido
    const cD = createStyledCell(s2Doc, `D${r}`, String(styles[3]));
    const sug = cData?.valorSugerido ?? null;
    if (sug !== null && sug > 0) {
      setCellNumber(cD, sug);
      sumSugerido += sug;
    }
    rowEl.appendChild(cD);

    // E: Previsão 12x
    const prev12 = cData?.previsao12x ?? 0;
    sumPrev12x += prev12;
    const cE = createStyledCell(s2Doc, `E${r}`, String(styles[4]));
    setCellFormula(cE, `IF(D${r}="",0,D${r}*12)`, prev12);
    rowEl.appendChild(cE);

    // F: Total Pago
    const pago = cData?.totalPago ?? 0;
    sumTotalPago += pago;
    const cF = createStyledCell(s2Doc, `F${r}`, String(styles[5]));
    setCellFormula(cF, `SUM(K${r}:V${r})`, pago);
    rowEl.appendChild(cF);

    // G: Parcelas Pagas
    const parcPagas = cData?.parcelasPagas ?? 0;
    sumParcPagas += parcPagas;
    const cG = createStyledCell(s2Doc, `G${r}`, String(styles[6]));
    setCellFormula(cG, `COUNTIF(K${r}:V${r},">0")`, parcPagas);
    rowEl.appendChild(cG);

    // H: Status Carnê Automático
    const statusCache = cData
      ? computeExcelStatusCache(cData, snapshot.campanha.totalParcelas || 12)
      : 'Disponível';
    const cH = createStyledCell(s2Doc, `H${r}`, String(styles[7]));
    setCellFormula(
      cH,
      `IF(I${r}<>"",I${r},IF(B${r}="","Disponível",IF(G${r}=12,"Quitado (12/12)",IF(G${r}=0,"Entregue (Sem Pagto)",IF(G${r}=11,"Faltando 1 Parcela (11/12)",IF(AND(ISNUMBER(J${r}),TODAY()-J${r}>35),"Atrasado (Faltam "&(12-G${r})&" Parc.)","Parcial (Faltam "&(12-G${r})&" Parc.)"))))))`,
      statusCache,
      { isStringResult: true, volatileCa: true },
    );
    rowEl.appendChild(cH);

    // I: Status Manual
    const cI = createStyledCell(s2Doc, `I${r}`, String(styles[8]));
    const stManual = cData?.statusManual.trim() ?? '';
    if (stManual) setCellInlineString(cI, stManual);
    rowEl.appendChild(cI);

    // J: Último Pagto
    const ultSerial = cData?.ultimoPagamento
      ? dateISOToExcelSerial(cData.ultimoPagamento)
      : null;
    const cJ = createStyledCell(s2Doc, `J${r}`, String(styles[9]));
    setCellFormula(
      cJ,
      `IF(G${r}=0,"",SUMPRODUCT(MAX(('3_Lancamentos_Carnes'!$C$6:$C$${lancEndRow}=A${r})*('3_Lancamentos_Carnes'!$B$6:$B$${lancEndRow}))))`,
      ultSerial,
      { isStringResult: ultSerial === null },
    );
    rowEl.appendChild(cJ);

    // K..V: Parcelas 01 a 12
    for (let p = 1; p <= 12; p++) {
      const colL = colIndexToLetter(9 + p); // K=10 .. V=21
      const pVal = cData?.parcelasValores[p - 1] ?? 0;
      parcelaTotais[p - 1] += pVal;
      const cP = createStyledCell(s2Doc, `${colL}${r}`, String(styles[10]));
      setCellFormula(
        cP,
        `SUMIFS('3_Lancamentos_Carnes'!$F$6:$F$${lancEndRow},'3_Lancamentos_Carnes'!$C$6:$C$${lancEndRow},$A${r},'3_Lancamentos_Carnes'!$E$6:$E$${lancEndRow},${p})`,
        pVal,
      );
      rowEl.appendChild(cP);
    }

    s2SheetData.appendChild(rowEl);
  }

  // Linha TOTAL de 2_Controle_Carnes
  const totalRowEl = s2Doc.createElementNS(S_NS, 'row');
  totalRowEl.setAttribute('r', String(totalCarneRow));
  totalRowEl.setAttribute('spans', '1:22');
  totalRowEl.setAttribute('ht', '24.95');
  totalRowEl.setAttribute('customHeight', '1');

  const tA = createStyledCell(s2Doc, `A${totalCarneRow}`, '27');
  setCellInlineString(tA, 'TOTAL');
  totalRowEl.appendChild(tA);

  const tB = createStyledCell(s2Doc, `B${totalCarneRow}`, '18');
  setCellFormula(
    tB,
    `COUNTA(B5:B${lastCarneRow})&" entregues"`,
    `${countEntreguesNonEmpty} entregues`,
    { isStringResult: true },
  );
  totalRowEl.appendChild(tB);

  totalRowEl.appendChild(createStyledCell(s2Doc, `C${totalCarneRow}`, '44'));

  const tD = createStyledCell(s2Doc, `D${totalCarneRow}`, '45');
  setCellFormula(tD, `SUM(D5:D${lastCarneRow})`, sumSugerido);
  totalRowEl.appendChild(tD);

  const tE = createStyledCell(s2Doc, `E${totalCarneRow}`, '45');
  setCellFormula(tE, `SUM(E5:E${lastCarneRow})`, sumPrev12x);
  totalRowEl.appendChild(tE);

  const tF = createStyledCell(s2Doc, `F${totalCarneRow}`, '45');
  setCellFormula(tF, `SUM(F5:F${lastCarneRow})`, sumTotalPago);
  totalRowEl.appendChild(tF);

  const tG = createStyledCell(s2Doc, `G${totalCarneRow}`, '27');
  setCellFormula(
    tG,
    `SUM(G5:G${lastCarneRow})&" / ${qtdCarnes * 12}"`,
    `${sumParcPagas} / ${qtdCarnes * 12}`,
    { isStringResult: true },
  );
  totalRowEl.appendChild(tG);

  totalRowEl.appendChild(createStyledCell(s2Doc, `H${totalCarneRow}`, '44'));
  totalRowEl.appendChild(createStyledCell(s2Doc, `I${totalCarneRow}`, '44'));
  totalRowEl.appendChild(createStyledCell(s2Doc, `J${totalCarneRow}`, '44'));

  for (let p = 1; p <= 12; p++) {
    const colL = colIndexToLetter(9 + p);
    const tP = createStyledCell(s2Doc, `${colL}${totalCarneRow}`, '45');
    setCellFormula(tP, `SUM(${colL}5:${colL}${lastCarneRow})`, parcelaTotais[p - 1]);
    totalRowEl.appendChild(tP);
  }
  s2SheetData.appendChild(totalRowEl);
  zip.file('xl/worksheets/sheet2.xml', serializeXmlDocument(s2Doc));

  // ---------- 3. Aba 3_Lancamentos_Carnes (xl/worksheets/sheet3.xml) ----------
  const s3Str = await zip.file('xl/worksheets/sheet3.xml')?.async('string');
  if (!s3Str) throw new Error('Template sem sheet3.xml');
  const s3Doc = parseXmlDocument(s3Str);

  s3Doc.getElementsByTagNameNS(S_NS, 'dimension')[0]?.setAttribute('ref', `A1:I${lancEndRow}`);
  s3Doc.getElementsByTagNameNS(S_NS, 'autoFilter')[0]?.setAttribute('ref', `A5:I${lancEndRow}`);

  const s3Cfs = s3Doc.getElementsByTagNameNS(S_NS, 'conditionalFormatting');
  for (let i = 0; i < s3Cfs.length; i++) {
    s3Cfs[i].setAttribute('sqref', `G6:G${lancEndRow}`);
  }

  const s3Dvs = s3Doc.getElementsByTagNameNS(S_NS, 'dataValidation');
  for (let i = 0; i < s3Dvs.length; i++) {
    const sqref = s3Dvs[i].getAttribute('sqref') ?? '';
    if (sqref.startsWith('E6:')) s3Dvs[i].setAttribute('sqref', `E6:E${lancEndRow}`);
    else if (sqref.startsWith('F6:')) s3Dvs[i].setAttribute('sqref', `F6:F${lancEndRow}`);
    else if (sqref.startsWith('G6:')) s3Dvs[i].setAttribute('sqref', `G6:G${lancEndRow}`);
  }

  // Atualizar validação estendida <x14:dataValidation> em <extLst>
  const X14_NS = 'http://schemas.microsoft.com/office/spreadsheetml/2009/9/main';
  const xmF = s3Doc.getElementsByTagNameNS('http://schemas.microsoft.com/office/excel/2006/main', 'f')[0];
  if (xmF) xmF.textContent = `'2_Controle_Carnes'!$A$5:$A$${lastCarneRow}`;
  const x14Sqref = s3Doc.getElementsByTagNameNS(X14_NS, 'sqref')[0];
  if (x14Sqref) x14Sqref.textContent = `C6:C${lancEndRow}`;
  const x14Dv = s3Doc.getElementsByTagNameNS(X14_NS, 'dataValidation')[0];
  if (x14Dv && qtdCarnes > 100) {
    x14Dv.setAttribute('error', `Selecione um número de carnê válido (1 a ${qtdCarnes}).`);
  }

  if (qtdCarnes > 100) {
    const s3A1 = findCellInDoc(s3Doc, 'A1');
    if (s3A1) {
      setCellInlineString(
        s3A1,
        `DIÁRIO DE LANÇAMENTOS — PARCELAS DOS CARNÊS (001 A ${String(qtdCarnes).padStart(3, '0')})`,
      );
    }
    const s3A2 = findCellInDoc(s3Doc, 'A2');
    if (s3A2) {
      setCellInlineString(
        s3A2,
        `Registre aqui apenas pagamentos vinculados aos ${qtdCarnes} carnês. Doações avulsas ou caixinha da igreja devem ser lançadas na aba '4_Extra_Carne'.`,
      );
    }
  }

  const s3C3 = findCellInDoc(s3Doc, 'C3');
  if (s3C3) setCellFormula(s3C3, `SUM(F6:F${lancEndRow})`, resumo.carnesTotal);
  const s3E3 = findCellInDoc(s3Doc, 'E3');
  if (s3E3) setCellFormula(s3E3, `SUMIF(G6:G${lancEndRow},"Pix",F6:F${lancEndRow})`, resumo.carnesPix);
  const s3G3 = findCellInDoc(s3Doc, 'G3');
  if (s3G3) setCellFormula(s3G3, `SUMIF(G6:G${lancEndRow},"Dinheiro",F6:F${lancEndRow})`, resumo.carnesDinheiro);

  const s3SheetData = s3Doc.getElementsByTagNameNS(S_NS, 'sheetData')[0];
  for (const rowEl of Array.from(s3SheetData.getElementsByTagNameNS(S_NS, 'row'))) {
    const r = Number(rowEl.getAttribute('r') ?? '0');
    if (r >= 6) s3SheetData.removeChild(rowEl);
  }

  const s3EvenStyles = [51, 42, 52, 36, 53, 38, 37, 36, 36];
  const s3OddStyles = [54, 33, 55, 12, 56, 9, 26, 12, 12];

  for (let r = 6; r <= lancEndRow; r++) {
    const item = lancSorted[r - 6];
    const styles = r % 2 === 0 ? s3EvenStyles : s3OddStyles;

    const rowEl = s3Doc.createElementNS(S_NS, 'row');
    rowEl.setAttribute('r', String(r));
    rowEl.setAttribute('spans', '1:9');
    rowEl.setAttribute('ht', '20.1');
    rowEl.setAttribute('customHeight', '1');

    // A: ID Lanç.
    const cA = createStyledCell(s3Doc, `A${r}`, String(styles[0]));
    setCellFormula(cA, `IF(C${r}="","",ROW()-5)`, item ? String(r - 5) : null, {
      isStringResult: true,
    });
    rowEl.appendChild(cA);

    // B: Data Pagto
    const cB = createStyledCell(s3Doc, `B${r}`, String(styles[1]));
    if (item) {
      const serial = dateISOToExcelSerial(item.dataPagamento);
      if (serial !== null) setCellNumber(cB, serial);
    }
    rowEl.appendChild(cB);

    // C: Nº Carnê
    const cC = createStyledCell(s3Doc, `C${r}`, String(styles[2]));
    if (item) setCellNumber(cC, item.numeroCarne);
    rowEl.appendChild(cC);

    // D: Contribuinte (Automático)
    const nomeContribuinte = item
      ? carneByNum.get(item.numeroCarne)?.contribuinteNome.trim() ?? 'Carnê não encontrado'
      : null;
    const cD = createStyledCell(s3Doc, `D${r}`, String(styles[3]));
    setCellFormula(
      cD,
      `IF(C${r}="","",IFERROR(INDEX('2_Controle_Carnes'!$B$5:$B$${lastCarneRow},MATCH(C${r},'2_Controle_Carnes'!$A$5:$A$${lastCarneRow},0)),"Carnê não encontrado"))`,
      nomeContribuinte,
      { isStringResult: true },
    );
    rowEl.appendChild(cD);

    // E: Nº Parcela
    const cE = createStyledCell(s3Doc, `E${r}`, String(styles[4]));
    if (item) setCellNumber(cE, item.numeroParcela);
    rowEl.appendChild(cE);

    // F: Valor Pago
    const cF = createStyledCell(s3Doc, `F${r}`, String(styles[5]));
    if (item) setCellNumber(cF, item.valorPago);
    rowEl.appendChild(cF);

    // G: Forma de Repasse
    const cG = createStyledCell(s3Doc, `G${r}`, String(styles[6]));
    if (item) setCellInlineString(cG, item.formaRepasse);
    rowEl.appendChild(cG);

    // H: Chave/ID Comprovante Pix
    const cH = createStyledCell(s3Doc, `H${r}`, String(styles[7]));
    if (item?.comprovantePixId) setCellInlineString(cH, item.comprovantePixId);
    rowEl.appendChild(cH);

    // I: Observações (preservando Recebido por quando informado)
    const cI = createStyledCell(s3Doc, `I${r}`, String(styles[8]));
    if (item) {
      const obsCombined = formatObsWithRecebidoPor(item.observacoes, item.recebidoPor);
      if (obsCombined) setCellInlineString(cI, obsCombined);
    }
    rowEl.appendChild(cI);

    s3SheetData.appendChild(rowEl);
  }
  zip.file('xl/worksheets/sheet3.xml', serializeXmlDocument(s3Doc));

  // ---------- 4. Aba 4_Extra_Carne (xl/worksheets/sheet4.xml) ----------
  const s4Str = await zip.file('xl/worksheets/sheet4.xml')?.async('string');
  if (!s4Str) throw new Error('Template sem sheet4.xml');
  const s4Doc = parseXmlDocument(s4Str);

  s4Doc.getElementsByTagNameNS(S_NS, 'dimension')[0]?.setAttribute('ref', `A1:H${extraEndRow}`);
  s4Doc.getElementsByTagNameNS(S_NS, 'autoFilter')[0]?.setAttribute('ref', `A5:H${extraEndRow}`);

  const s4Cfs = s4Doc.getElementsByTagNameNS(S_NS, 'conditionalFormatting');
  for (let i = 0; i < s4Cfs.length; i++) {
    s4Cfs[i].setAttribute('sqref', `F6:F${extraEndRow}`);
  }

  const s4Dvs = s4Doc.getElementsByTagNameNS(S_NS, 'dataValidation');
  for (let i = 0; i < s4Dvs.length; i++) {
    const sqref = s4Dvs[i].getAttribute('sqref') ?? '';
    if (sqref.startsWith('C6:')) s4Dvs[i].setAttribute('sqref', `C6:C${extraEndRow}`);
    else if (sqref.startsWith('F6:')) s4Dvs[i].setAttribute('sqref', `F6:F${extraEndRow}`);
    else if (sqref.startsWith('G6:')) s4Dvs[i].setAttribute('sqref', `G6:G${extraEndRow}`);
  }

  if (qtdCarnes > 100) {
    const s4A2 = findCellInDoc(s4Doc, 'A2');
    if (s4A2) {
      setCellInlineString(
        s4A2,
        `Registre todas as entradas fora dos ${qtdCarnes} carnês (caixinha da igreja, ofertas entregues ao padre, Pix avulso). Tudo soma automaticamente no '1_Resumo_Geral'.`,
      );
    }
  }

  const s4C3 = findCellInDoc(s4Doc, 'C3');
  if (s4C3) setCellFormula(s4C3, `SUM(E6:E${extraEndRow})`, resumo.extraTotal);
  const s4E3 = findCellInDoc(s4Doc, 'E3');
  if (s4E3) setCellFormula(s4E3, `SUMIF(F6:F${extraEndRow},"Pix",E6:E${extraEndRow})`, resumo.extraPix);
  const s4G3Cell = findCellInDoc(s4Doc, 'G3');
  if (s4G3Cell) setCellFormula(s4G3Cell, `SUMIF(F6:F${extraEndRow},"Dinheiro",E6:E${extraEndRow})`, resumo.extraDinheiro);

  const s4SheetData = s4Doc.getElementsByTagNameNS(S_NS, 'sheetData')[0];
  for (const rowEl of Array.from(s4SheetData.getElementsByTagNameNS(S_NS, 'row'))) {
    const r = Number(rowEl.getAttribute('r') ?? '0');
    if (r >= 6) s4SheetData.removeChild(rowEl);
  }

  const s4EvenStyles = [64, 42, 36, 36, 38, 37, 37, 36];
  const s4OddStyles = [65, 33, 12, 12, 9, 26, 26, 12];

  for (let r = 6; r <= extraEndRow; r++) {
    const item = extraSorted[r - 6];
    const styles = r % 2 === 0 ? s4EvenStyles : s4OddStyles;

    const rowEl = s4Doc.createElementNS(S_NS, 'row');
    rowEl.setAttribute('r', String(r));
    rowEl.setAttribute('spans', '1:8');
    rowEl.setAttribute('ht', '20.1');
    rowEl.setAttribute('customHeight', '1');

    const cA = createStyledCell(s4Doc, `A${r}`, String(styles[0]));
    setCellFormula(cA, `IF(E${r}="","",ROW()-5)`, item ? String(r - 5) : null, {
      isStringResult: true,
    });
    rowEl.appendChild(cA);

    const cB = createStyledCell(s4Doc, `B${r}`, String(styles[1]));
    if (item) {
      const serial = dateISOToExcelSerial(item.dataEntrada);
      if (serial !== null) setCellNumber(cB, serial);
    }
    rowEl.appendChild(cB);

    const cC = createStyledCell(s4Doc, `C${r}`, String(styles[2]));
    if (item?.origemCanal) setCellInlineString(cC, item.origemCanal);
    rowEl.appendChild(cC);

    const cD = createStyledCell(s4Doc, `D${r}`, String(styles[3]));
    if (item?.doadorDescricao) setCellInlineString(cD, item.doadorDescricao);
    rowEl.appendChild(cD);

    const cE = createStyledCell(s4Doc, `E${r}`, String(styles[4]));
    if (item) setCellNumber(cE, item.valor);
    rowEl.appendChild(cE);

    const cF = createStyledCell(s4Doc, `F${r}`, String(styles[5]));
    if (item?.formaRepasse) setCellInlineString(cF, item.formaRepasse);
    rowEl.appendChild(cF);

    const cG = createStyledCell(s4Doc, `G${r}`, String(styles[6]));
    if (item?.recebidoPor) setCellInlineString(cG, item.recebidoPor);
    rowEl.appendChild(cG);

    const cH = createStyledCell(s4Doc, `H${r}`, String(styles[7]));
    if (item) {
      const obs = [item.comprovantePixId, item.observacoes].filter(Boolean).join(' — ');
      if (obs) setCellInlineString(cH, obs);
    }
    rowEl.appendChild(cH);

    s4SheetData.appendChild(rowEl);
  }
  zip.file('xl/worksheets/sheet4.xml', serializeXmlDocument(s4Doc));

  // ---------- 5. Aba 1_Resumo_Geral (xl/worksheets/sheet1.xml) ----------
  const s1Str = await zip.file('xl/worksheets/sheet1.xml')?.async('string');
  if (!s1Str) throw new Error('Template sem sheet1.xml');
  const s1Doc = parseXmlDocument(s1Str);

  const s1RowMap = new Map<number, Element>();
  const s1SheetData = s1Doc.getElementsByTagNameNS(S_NS, 'sheetData')[0];
  for (const rowEl of Array.from(s1SheetData.getElementsByTagNameNS(S_NS, 'row'))) {
    const r = Number(rowEl.getAttribute('r') ?? '0');
    if (r > 0) s1RowMap.set(r, rowEl);
  }

  const getS1Cell = (rowNum: number, colLetter: string, fallbackStyle: string): Element => {
    const rowEl = s1RowMap.get(rowNum);
    if (!rowEl) throw new Error(`Linha ${rowNum} ausente em sheet1.xml`);
    return findOrCreateCellInRow(s1Doc, rowEl, colLetterToIndex(colLetter), fallbackStyle);
  };

  if (qtdCarnes > 100) {
    setCellInlineString(
      getS1Cell(2, 'A', '70'),
      `Visão consolidada dos ${qtdCarnes} carnês + Ingressos Extra-Carnê (Caixinha, QR Code e Doações Avulsas), com conciliação Pix vs. Dinheiro.`,
    );
    setCellInlineString(getS1Cell(6, 'H', '68'), `CARNÊS ENTREGUES / ${qtdCarnes}`);
    setCellInlineString(getS1Cell(10, 'G', '74'), `2. STATUS DOS ${qtdCarnes} CARNÊS`);
    setCellInlineString(
      getS1Cell(12, 'A', '8'),
      `Carnês (001 a ${String(qtdCarnes).padStart(3, '0')})`,
    );
  }

  // Meta e KPIs superiores
  setCellNumber(getS1Cell(4, 'C', '1'), resumo.metaValor);
  setCellFormula(getS1Cell(4, 'I', '3'), 'MAX(0,C4-A7)', resumo.faltaParaMeta);

  setCellFormula(getS1Cell(7, 'A', '72'), 'D14', resumo.totalGeralArrecadado);
  setCellFormula(getS1Cell(7, 'C', '72'), 'B14', resumo.totalPixGeral);
  setCellFormula(getS1Cell(7, 'E', '72'), 'C14', resumo.totalDinheiroGeral);
  setCellFormula(getS1Cell(7, 'G', '6'), 'IF(C4>0,A7/C4,0)', resumo.percentualMeta);
  setCellFormula(
    getS1Cell(7, 'H', '73'),
    `COUNTA('2_Controle_Carnes'!B5:B${lastCarneRow})`,
    countEntreguesNonEmpty,
  );

  // Bloco 1: Consolidação Geral
  const totalG = resumo.totalGeralArrecadado;
  setCellFormula(getS1Cell(12, 'B', '9'), `'3_Lancamentos_Carnes'!E3`, resumo.carnesPix);
  setCellFormula(getS1Cell(12, 'C', '9'), `'3_Lancamentos_Carnes'!G3`, resumo.carnesDinheiro);
  setCellFormula(getS1Cell(12, 'D', '10'), 'B12+C12', resumo.carnesTotal);
  setCellFormula(
    getS1Cell(12, 'E', '11'),
    'IF($D$14>0,D12/$D$14,0)',
    totalG > 0 ? resumo.carnesTotal / totalG : 0,
  );

  setCellFormula(getS1Cell(13, 'B', '15'), `'4_Extra_Carne'!E3`, resumo.extraPix);
  setCellFormula(getS1Cell(13, 'C', '15'), `'4_Extra_Carne'!G3`, resumo.extraDinheiro);
  setCellFormula(getS1Cell(13, 'D', '16'), 'B13+C13', resumo.extraTotal);
  setCellFormula(
    getS1Cell(13, 'E', '17'),
    'IF($D$14>0,D13/$D$14,0)',
    totalG > 0 ? resumo.extraTotal / totalG : 0,
  );

  setCellFormula(getS1Cell(14, 'B', '19'), 'SUM(B12:B13)', resumo.totalPixGeral);
  setCellFormula(getS1Cell(14, 'C', '19'), 'SUM(C12:C13)', resumo.totalDinheiroGeral);
  setCellFormula(getS1Cell(14, 'D', '19'), 'SUM(D12:D13)', totalG);
  setCellFormula(getS1Cell(14, 'E', '20'), 'SUM(E12:E13)', totalG > 0 ? 1 : 0);

  // Bloco 2: Status dos Carnês
  const statusRows: Array<{ row: number; formula: string; count: number }> = [
    {
      row: 12,
      formula: `COUNTIF('2_Controle_Carnes'!$H$5:$H$${lastCarneRow},"Quitado (12/12)")`,
      count: resumo.statusContagem.quitado,
    },
    {
      row: 13,
      formula: `COUNTIF('2_Controle_Carnes'!$H$5:$H$${lastCarneRow},"Faltando 1 Parcela (11/12)")`,
      count: resumo.statusContagem.faltando_1,
    },
    {
      row: 14,
      formula: `COUNTIF('2_Controle_Carnes'!$H$5:$H$${lastCarneRow},"Parcial*")`,
      count: resumo.statusContagem.parcial,
    },
    {
      row: 15,
      formula: `COUNTIF('2_Controle_Carnes'!$H$5:$H$${lastCarneRow},"Entregue (Sem Pagto)")`,
      count: resumo.statusContagem.sem_pagto,
    },
    {
      row: 16,
      formula: `COUNTIF('2_Controle_Carnes'!$H$5:$H$${lastCarneRow},"Atrasado*")`,
      count: resumo.statusContagem.atrasado,
    },
    {
      row: 17,
      formula: `COUNTIF('2_Controle_Carnes'!$H$5:$H$${lastCarneRow},"Devolvido*")+COUNTIF('2_Controle_Carnes'!$H$5:$H$${lastCarneRow},"Desistência*")`,
      count: resumo.statusContagem.devolvido,
    },
    {
      row: 18,
      formula: `COUNTIF('2_Controle_Carnes'!$H$5:$H$${lastCarneRow},"Disponível")`,
      count: resumo.statusContagem.disponivel,
    },
  ];

  let totalStatusSum = 0;
  for (const sr of statusRows) {
    totalStatusSum += sr.count;
    setCellFormula(getS1Cell(sr.row, 'H', '13'), sr.formula, sr.count, { volatileCa: true });
    setCellFormula(getS1Cell(sr.row, 'I', '11'), `H${sr.row}/${qtdCarnes}`, sr.count / qtdCarnes, {
      volatileCa: true,
    });
  }
  setCellFormula(getS1Cell(19, 'H', '23'), 'SUM(H12:H18)', totalStatusSum);
  setCellFormula(getS1Cell(19, 'I', '20'), 'SUM(I12:I18)', totalStatusSum / qtdCarnes);

  // Conciliação Total
  setCellFormula(getS1Cell(22, 'H', '9'), 'B14', resumo.totalPixGeral);
  setCellFormula(
    getS1Cell(22, 'I', '11'),
    'IF($D$14>0,H22/$D$14,0)',
    totalG > 0 ? resumo.totalPixGeral / totalG : 0,
  );
  setCellFormula(getS1Cell(23, 'H', '9'), 'C14', resumo.totalDinheiroGeral);
  setCellFormula(
    getS1Cell(23, 'I', '11'),
    'IF($D$14>0,H23/$D$14,0)',
    totalG > 0 ? resumo.totalDinheiroGeral / totalG : 0,
  );

  // Bloco 3: Extra-Carnê por Canal (linhas 18..23, total 24)
  let sumExtraQtd = 0;
  for (let i = 0; i < CANAIS_EXTRA.length; i++) {
    const r = 18 + i;
    const canalItem = resumo.extraPorCanal[i] ?? {
      canal: CANAIS_EXTRA[i],
      qtd: 0,
      pix: 0,
      dinheiro: 0,
      total: 0,
    };
    sumExtraQtd += canalItem.qtd;
    setCellFormula(
      getS1Cell(r, 'B', '22'),
      `COUNTIF('4_Extra_Carne'!$C$6:$C$${extraEndRow},A${r})`,
      canalItem.qtd,
    );
    setCellFormula(
      getS1Cell(r, 'C', '9'),
      `SUMIFS('4_Extra_Carne'!$E$6:$E$${extraEndRow},'4_Extra_Carne'!$C$6:$C$${extraEndRow},A${r},'4_Extra_Carne'!$F$6:$F$${extraEndRow},"Pix")`,
      canalItem.pix,
    );
    setCellFormula(
      getS1Cell(r, 'D', '9'),
      `SUMIFS('4_Extra_Carne'!$E$6:$E$${extraEndRow},'4_Extra_Carne'!$C$6:$C$${extraEndRow},A${r},'4_Extra_Carne'!$F$6:$F$${extraEndRow},"Dinheiro")`,
      canalItem.dinheiro,
    );
    setCellFormula(getS1Cell(r, 'E', '10'), `C${r}+D${r}`, canalItem.total);
  }
  setCellFormula(getS1Cell(24, 'B', '23'), 'SUM(B18:B23)', sumExtraQtd);
  setCellFormula(getS1Cell(24, 'C', '19'), 'SUM(C18:C23)', resumo.extraPix);
  setCellFormula(getS1Cell(24, 'D', '19'), 'SUM(D18:D23)', resumo.extraDinheiro);
  setCellFormula(getS1Cell(24, 'E', '19'), 'SUM(E18:E23)', resumo.extraTotal);

  // Bloco 4: Faixas de Contribuição (linhas 28..32, total 33)
  const faixaValores: Array<number | null> = [30, 50, 100, 150, null];
  const faixaCacheByKey = new Map(
    resumo.distribuicaoFaixas.map((f) => [f.faixaValor === null ? 'outros' : String(f.faixaValor), f]),
  );
  let sumFaixaCarnes = 0;
  let sumFaixaPagas = 0;
  for (let i = 0; i < faixaValores.length; i++) {
    const r = 28 + i;
    const fVal = faixaValores[i];
    const cached = faixaCacheByKey.get(fVal === null ? 'outros' : String(fVal));
    const cCount = cached?.carnesEscolhidos ?? 0;
    const pCount = cached?.parcelasPagas ?? 0;
    const vSum = cached?.valorArrecadado ?? 0;
    const pct = cached?.percentualCarnes ?? 0;
    sumFaixaCarnes += cCount;
    sumFaixaPagas += pCount;

    if (fVal !== null) {
      setCellFormula(
        getS1Cell(r, 'B', '22'),
        `COUNTIF('2_Controle_Carnes'!$D$5:$D$${lastCarneRow},A${r})`,
        cCount,
      );
      setCellFormula(
        getS1Cell(r, 'C', '22'),
        `COUNTIF('3_Lancamentos_Carnes'!$F$6:$F$${lancEndRow},A${r})`,
        pCount,
      );
      setCellFormula(
        getS1Cell(r, 'D', '9'),
        `SUMIF('3_Lancamentos_Carnes'!$F$6:$F$${lancEndRow},A${r},'3_Lancamentos_Carnes'!$F$6:$F$${lancEndRow})`,
        vSum,
      );
    } else {
      setCellFormula(
        getS1Cell(r, 'B', '22'),
        `COUNTIFS('2_Controle_Carnes'!$D$5:$D$${lastCarneRow},"<>30",'2_Controle_Carnes'!$D$5:$D$${lastCarneRow},"<>50",'2_Controle_Carnes'!$D$5:$D$${lastCarneRow},"<>100",'2_Controle_Carnes'!$D$5:$D$${lastCarneRow},"<>150",'2_Controle_Carnes'!$D$5:$D$${lastCarneRow},"<>")`,
        cCount,
      );
      setCellFormula(
        getS1Cell(r, 'C', '22'),
        `COUNTIFS('3_Lancamentos_Carnes'!$F$6:$F$${lancEndRow},"<>30",'3_Lancamentos_Carnes'!$F$6:$F$${lancEndRow},"<>50",'3_Lancamentos_Carnes'!$F$6:$F$${lancEndRow},"<>100",'3_Lancamentos_Carnes'!$F$6:$F$${lancEndRow},"<>150",'3_Lancamentos_Carnes'!$F$6:$F$${lancEndRow},">0")`,
        pCount,
      );
      setCellFormula(getS1Cell(r, 'D', '9'), 'D12-SUM(D28:D31)', vSum);
    }
    setCellFormula(getS1Cell(r, 'E', '11'), `IF($D$33>0,D${r}/$D$33,0)`, pct);
  }
  setCellFormula(getS1Cell(33, 'B', '23'), 'SUM(B28:B32)', sumFaixaCarnes);
  setCellFormula(getS1Cell(33, 'C', '23'), 'SUM(C28:C32)', sumFaixaPagas);
  setCellFormula(getS1Cell(33, 'D', '19'), 'SUM(D28:D32)', resumo.carnesTotal);
  setCellFormula(getS1Cell(33, 'E', '20'), 'SUM(E28:E32)', resumo.carnesTotal > 0 ? 1 : 0);

  // Bloco 5: Arrecadação por Parcela (linhas 37..48, total 49)
  let sumParcelasQtd = 0;
  let sumParcelasValor = 0;
  for (let p = 1; p <= 12; p++) {
    const r = 36 + p;
    const colL = colIndexToLetter(9 + p); // K..V
    const pItem = resumo.arrecadacaoPorParcela[p - 1];
    const qtdP = pItem?.qtdPagas ?? 0;
    const valP = parcelaTotais[p - 1];
    sumParcelasQtd += qtdP;
    sumParcelasValor += valP;

    setCellFormula(
      getS1Cell(r, 'B', '22'),
      `COUNTIF('2_Controle_Carnes'!$${colL}$5:$${colL}$${lastCarneRow},">0")`,
      qtdP,
    );
    setCellFormula(
      getS1Cell(r, 'C', '9'),
      `'2_Controle_Carnes'!${colL}${totalCarneRow}`,
      valP,
    );
  }
  setCellFormula(getS1Cell(49, 'B', '23'), 'SUM(B37:B48)', sumParcelasQtd);
  setCellFormula(getS1Cell(49, 'C', '19'), 'SUM(C37:C48)', sumParcelasValor);

  zip.file('xl/worksheets/sheet1.xml', serializeXmlDocument(s1Doc));

  // ---------- 6. Atualizar cache dos 2 gráficos embutidos (chart1.xml e chart2.xml) ----------
  const CHART_NS = 'http://schemas.openxmlformats.org/drawingml/2006/chart';

  const chart1Str = await zip.file('xl/charts/chart1.xml')?.async('string');
  if (chart1Str) {
    const c1Doc = parseXmlDocument(chart1Str);
    const numCache = c1Doc.getElementsByTagNameNS(CHART_NS, 'numCache')[0];
    if (numCache) {
      const pts = numCache.getElementsByTagNameNS(CHART_NS, 'pt');
      const values = [resumo.carnesTotal, resumo.extraTotal];
      for (let i = 0; i < pts.length && i < values.length; i++) {
        const vEl = pts[i].getElementsByTagNameNS(CHART_NS, 'v')[0];
        if (vEl) vEl.textContent = String(values[i]);
      }
    }
    if (qtdCarnes > 100) {
      const strCaches = c1Doc.getElementsByTagNameNS(CHART_NS, 'strCache');
      for (let s = 0; s < strCaches.length; s++) {
        const pts = strCaches[s].getElementsByTagNameNS(CHART_NS, 'pt');
        if (pts.length === 2) {
          const v0 = pts[0].getElementsByTagNameNS(CHART_NS, 'v')[0];
          if (v0) v0.textContent = `Carnês (001 a ${String(qtdCarnes).padStart(3, '0')})`;
        }
      }
    }
    zip.file('xl/charts/chart1.xml', serializeXmlDocument(c1Doc));
  }

  const chart2Str = await zip.file('xl/charts/chart2.xml')?.async('string');
  if (chart2Str) {
    const c2Doc = parseXmlDocument(chart2Str);
    const numCache = c2Doc.getElementsByTagNameNS(CHART_NS, 'numCache')[0];
    if (numCache) {
      const pts = numCache.getElementsByTagNameNS(CHART_NS, 'pt');
      for (let i = 0; i < pts.length && i < parcelaTotais.length; i++) {
        const vEl = pts[i].getElementsByTagNameNS(CHART_NS, 'v')[0];
        if (vEl) vEl.textContent = String(parcelaTotais[i]);
      }
    }
    zip.file('xl/charts/chart2.xml', serializeXmlDocument(c2Doc));
  }

  // Retornar o Blob .xlsx fiel ao modelo v4
  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

export async function exportWorkbook(
  snapshot: AppStateSnapshot,
  carnesComputados: CarneComputado[],
  resumo: ResumoGeralComputado,
): Promise<void> {
  const blob = await buildOfficialWorkbookBlob(snapshot, carnesComputados, resumo);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `Controle_Carnes_Senhor_do_Bonfim_${todayISO()}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
