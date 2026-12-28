export type FormaRepasse = 'Pix' | 'Dinheiro';

export const CANAIS_EXTRA = [
  'Caixinha da Igreja',
  'Doação Direta (Padre)',
  'Doação Avulsa (Tesouraria)',
  'QR Code Igreja',
  'Evento / Campanha',
  'Outros',
] as const;

export type CanalExtra = (typeof CANAIS_EXTRA)[number];

export const FAIXAS_SUGERIDAS = [30, 50, 100, 150] as const;

export const CATEGORIAS_DESPESA = [
  'Energia Solar',
  'Ar-Condicionado',
  'Material Elétrico',
  'Mão de Obra',
  'Outros',
] as const;

export type CategoriaDespesa = (typeof CATEGORIAS_DESPESA)[number];

export const FORMAS_PAGAMENTO_DESPESA = [
  'Pix',
  'Dinheiro',
  'Transferência',
  'Cartão',
  'Boleto',
] as const;

export type FormaPagamentoDespesa = (typeof FORMAS_PAGAMENTO_DESPESA)[number];

export type UserRole = 'superadmin' | 'operador' | 'leitor';

export interface AppUserProfile {
  id: string;
  email: string;
  nome: string;
  role: UserRole;
  ativo: boolean;
  provider: 'google' | 'email';
  localPassword?: string;
  createdAt: string;
  lastSignInAt?: string;
}

export interface Campanha {
  id: string;
  slug: string;
  nome: string;
  paroquiaNome: string;
  subtituloLocal?: string;
  sloganCampanha?: string;
  superadminEmail?: string;
  permitirLoginGoogle?: boolean;
  metaValor: number;
  qtdCarnes: number;
  totalParcelas: number;
  diasAlertaAtraso: number;
  chavePixOficial: string;
  painelPublicoAtivo: boolean;
}

export interface CarneTelefone {
  id: string;
  campanhaId: string;
  carneId: string;
  numero: string;
  rotulo: string;
  isWhatsapp: boolean;
  isPrincipal: boolean;
  ordem: number;
}

export interface Carne {
  id: string;
  campanhaId: string;
  numero: number;
  contribuinteNome: string;
  telefone: string;
  telefones?: CarneTelefone[];
  valorSugerido: number | null;
  dataEntrega: string; // YYYY-MM-DD ou ''
  statusManual: string; // '' | 'Devolvido' | 'Desistência' | 'Cancelado'
  observacoes: string;
}

export interface LancamentoCarne {
  id: string;
  campanhaId: string;
  codigoSequencial: number;
  carneId: string;
  numeroCarne: number;
  numeroParcela: number; // 1..12
  dataPagamento: string; // YYYY-MM-DD
  valorPago: number;
  formaRepasse: FormaRepasse;
  comprovantePixId: string;
  comprovantePath: string;
  recebidoPor: string;
  conferidoTesouraria: boolean;
  observacoes: string;
  createdAt: string;
}

export interface IngressoExtra {
  id: string;
  campanhaId: string;
  codigoSequencial: number;
  dataEntrada: string; // YYYY-MM-DD
  origemCanal: CanalExtra;
  doadorDescricao: string;
  valor: number;
  formaRepasse: FormaRepasse;
  recebidoPor: string;
  comprovantePixId: string;
  comprovantePath: string;
  conferidoTesouraria: boolean;
  observacoes: string;
  createdAt: string;
}

export interface DespesaObra {
  id: string;
  campanhaId: string;
  dataDespesa: string;
  categoria: CategoriaDespesa;
  descricao: string;
  fornecedor: string;
  valor: number;
  formaPagamento: FormaPagamentoDespesa;
  comprovantePath: string;
  observacoes: string;
  createdAt: string;
}

export interface ExcedentePix {
  id: string;
  campanhaId: string;
  conciliacaoId: string | null;
  codigoSequencial: number;
  dataAjuste: string; // YYYY-MM-DD
  tipoAjuste: 'entrada' | 'saida';
  valor: number; // sempre positivo
  motivo: string;
  origem: 'conciliacao_pdf' | 'manual';
  observacoes: string;
  actorEmail: string;
  createdAt: string;
}

export interface ConciliacaoPix {
  id: string;
  campanhaId: string;
  dataConciliacao: string;
  arquivoNome: string;
  periodoExtrato: string;
  valorExtrato: number;
  valorAnteriorSistema: number;
  diferenca: number; // valorExtrato - valorAnteriorSistema
  tipoAjuste: 'entrada' | 'saida' | 'conciliado';
  observacoes: string;
  usuarioEmail: string;
  createdAt: string;
}

export interface PublicoResumoSeguro {
  habilitado: boolean;
  campanha: {
    nome: string;
    paroquiaNome: string;
    subtituloLocal: string;
    sloganCampanha: string;
  };
  percentualMeta: number; // 0..100+
  metaAtingida: boolean;
  atualizadoEm: string;
}

export interface AuditLog {
  id: string;
  campanhaId: string;
  modulo?: string;
  entidade: string;
  entidadeId: string;
  acao: string;
  resumo: string;
  detalhes?: Record<string, unknown> | null;
  actorEmail: string;
  actorNome?: string;
  createdAt: string;
}

export type StatusCategoria =
  | 'quitado'
  | 'faltando_1'
  | 'parcial'
  | 'sem_pagto'
  | 'atrasado'
  | 'devolvido'
  | 'disponivel';

export interface CarneComputado extends Carne {
  numeroFormatado: string;
  previsao12x: number;
  totalPago: number;
  parcelasPagas: number;
  parcelasValores: number[]; // índice 0..11 => parcela 1..12
  ultimoPagamento: string; // YYYY-MM-DD ou ''
  diasSemPagar: number | null;
  statusCalculado: string;
  statusCategoria: StatusCategoria;
}

export interface FluxoCaixaMes {
  mesKey: string; // YYYY-MM
  label: string; // MMM/AA
  entradasCarnes: number;
  entradasExtras: number;
  totalEntradas: number;
  totalDespesas: number;
  saldoMes: number;
  saldoAcumulado: number;
}

export interface DespesaCategoriaStat {
  categoria: CategoriaDespesa;
  qtd: number;
  valor: number;
  percentualDespesas: number;
  percentualMeta: number;
}

export interface ProjecaoMetaFinanceira {
  mediaMensal3m: number;
  mesesConsiderados: number;
  mesesEstimadosRestantes: number | null;
  dataEstimadaConclusao: string | null;
  ritmoAceleradoMeses: number | null;
  projecaoProximos3Meses: Array<{
    mesKey: string;
    label: string;
    entradaProjetada: number;
    acumuladoProjetado: number;
  }>;
}

export interface SaudeCobrancaResumo {
  carnesAtrasadosQtd: number;
  carnesFaltando1Qtd: number;
  potencialRecuperacaoAtrasados: number;
  potencialQuitacaoFaltando1: number;
  valorPrevistoCarteiraAtiva: number;
  taxaAdimplencia: number;
}

export interface ResumoGeralComputado {
  metaValor: number;
  faltaParaMeta: number;
  percentualMeta: number;
  carnesPix: number;
  carnesDinheiro: number;
  carnesTotal: number;
  extraPix: number;
  extraDinheiro: number;
  extraTotal: number;
  totalPixGeral: number;
  totalDinheiroGeral: number;
  excedenteEntradas: number;
  excedenteSaidas: number;
  excedenteLiquido: number;
  saldoContaPix: number;
  totalGeralArrecadado: number;
  totalDespesas: number;
  saldoLiquido: number;
  dinheiroPendenteConferencia: number;
  carnesEntregues: number;
  statusContagem: Record<StatusCategoria, number>;
  extraPorCanal: Array<{
    canal: CanalExtra;
    qtd: number;
    pix: number;
    dinheiro: number;
    total: number;
  }>;
  distribuicaoFaixas: Array<{
    label: string;
    faixaValor: number | null;
    carnesEscolhidos: number;
    parcelasPagas: number;
    valorArrecadado: number;
    percentualCarnes: number;
  }>;
  arrecadacaoPorParcela: Array<{
    parcela: number;
    label: string;
    qtdPagas: number;
    valorArrecadado: number;
  }>;
  fluxoCaixaMensal: FluxoCaixaMes[];
  despesasPorCategoria: DespesaCategoriaStat[];
  projecaoMeta: ProjecaoMetaFinanceira;
  saudeCobranca: SaudeCobrancaResumo;
}

export const CATEGORIAS_SUGESTAO = [
  'Interface / Visual',
  'Carnês & Parcelas',
  'Extra-Carnê & Pix',
  'Relatórios & PDF',
  'Assembleia',
  'Contribuintes',
  'Outros',
] as const;

export type CategoriaSugestao = (typeof CATEGORIAS_SUGESTAO)[number];

export type StatusSugestao =
  | 'pendente'
  | 'em_analise'
  | 'aprovada'
  | 'implementada'
  | 'nao_implementada';

export interface SugestaoMelhoria {
  id: string;
  campanhaId: string;
  codigoSequencial: number;
  categoria: CategoriaSugestao;
  titulo: string;
  descricao: string;
  status: StatusSugestao;
  respostaAdmin: string;
  autorId: string | null;
  autorNome: string;
  autorEmail: string;
  avaliadoPor: string;
  avaliadoEm: string;
  createdAt: string;
  updatedAt: string;
}

export type OrigemHeartbeat =
  | 'vercel_schedule'
  | 'github_actions'
  | 'health_api'
  | 'painel_admin'
  | 'cron';

export interface SistemaHeartbeat {
  id: string;
  origem: OrigemHeartbeat;
  registradoEm: string;
}

export interface OnlinePresenceUser {
  userId: string;
  nome: string;
  email: string;
  role: UserRole;
  abaLabel: string;
  onlineAt: string;
  tabsCount: number;
  isCurrentUser: boolean;
}

export interface AppStateSnapshot {
  campanha: Campanha;
  carnes: Carne[];
  lancamentos: LancamentoCarne[];
  extras: IngressoExtra[];
  excedentes: ExcedentePix[];
  conciliacoes: ConciliacaoPix[];
  despesas: DespesaObra[];
  sugestoes: SugestaoMelhoria[];
  auditLogs: AuditLog[];
  users?: AppUserProfile[];
}

export interface DatabaseUsageBreakdownItem {
  id:
    | 'images'
    | 'pdfs'
    | 'text_data'
    | 'numeric_struct'
    | 'audit_logs'
    | 'indexes_tuples'
    | 'system_base'
    | string;
  label: string;
  location: string;
  bytes: number;
  count: number;
  description: string;
}

export interface DatabaseTableUsage {
  tableName: string;
  label: string;
  rowCount: number;
  dataBytes: number;
  indexBytes: number;
  totalBytes: number;
}

export interface DatabaseUsageStats {
  measuredAt: string;
  isLocalEstimate: boolean;
  database: {
    usedBytes: number;
    quotaBytes: number;
    freeBytes: number;
    percentUsed: number;
    percentFree: number;
    appTablesBytes: number;
    systemOverheadBytes: number;
  };
  storage: {
    usedBytes: number;
    quotaBytes: number;
    freeBytes: number;
    percentUsed: number;
    percentFree: number;
    totalObjects: number;
    imageBytes: number;
    imageCount: number;
    pdfBytes: number;
    pdfCount: number;
    otherBytes: number;
    otherCount: number;
  };
  breakdown: DatabaseUsageBreakdownItem[];
  tables: DatabaseTableUsage[];
}

