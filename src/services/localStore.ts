import {
  AppStateSnapshot,
  AppUserProfile,
  AuditLog,
  Campanha,
  Carne,
  DespesaObra,
  IngressoExtra,
  LancamentoCarne,
} from '../types/domain';
import { formatCarneNumber, todayISO } from '../utils/formatters';

const STORAGE_KEY = 'santuario_bonfim_carnes_v2';
const LEGACY_STORAGE_KEY = 'paroquia_bonfim_carnes_v1';

export function getEnvSuperadminEmail(): string {
  const env =
    typeof import.meta !== 'undefined'
      ? (import.meta as { env?: Record<string, string | undefined> }).env
      : undefined;
  return (env?.VITE_SUPERADMIN_EMAIL ?? 'leandrocomercial81@gmail.com')
    .trim()
    .toLowerCase();
}

export function createInitialSnapshot(): AppStateSnapshot {
  const campanhaId = 'campanha-energia-solar-ar';
  const envSuperadmin = getEnvSuperadminEmail();
  const campanha: Campanha = {
    id: campanhaId,
    slug: 'energia-solar-ar',
    nome: 'Campanha para Energia Solar e Refrigeração',
    paroquiaNome: 'Santuário Senhor do Bonfim',
    subtituloLocal: 'Alto do Cruzeiro - Feira - BA',
    sloganCampanha: 'Sua fé move montanhas, sua partilha mantém de pé nossa igreja!',
    superadminEmail: envSuperadmin,
    permitirLoginGoogle: true,
    metaValor: 50000,
    qtdCarnes: 100,
    totalParcelas: 12,
    diasAlertaAtraso: 35,
    chavePixOficial: '',
    painelPublicoAtivo: true,
  };

  const carnes: Carne[] = Array.from({ length: campanha.qtdCarnes }, (_, i) => {
    const numero = i + 1;
    return {
      id: `carne-${formatCarneNumber(numero)}`,
      campanhaId,
      numero,
      contribuinteNome: '',
      telefone: '',
      valorSugerido: null,
      dataEntrega: '',
      statusManual: '',
      observacoes: '',
    };
  });

  const users: AppUserProfile[] = envSuperadmin
    ? [
        {
          id: 'local-superadmin',
          email: envSuperadmin,
          nome: 'Superadministrador',
          role: 'superadmin',
          ativo: true,
          provider: 'google',
          createdAt: new Date().toISOString(),
        },
      ]
    : [];

  return {
    campanha,
    carnes,
    lancamentos: [],
    extras: [],
    excedentes: [],
    conciliacoes: [],
    despesas: [],
    sugestoes: [],
    auditLogs: [],
    users,
  };
}

export function loadLocalSnapshot(): AppStateSnapshot {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) {
      const initial = createInitialSnapshot();
      saveLocalSnapshot(initial);
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<AppStateSnapshot>;
    const base = createInitialSnapshot();
    const envSuperadmin = getEnvSuperadminEmail();
    const mergedCampanha: Campanha = parsed.campanha
      ? {
          ...base.campanha,
          ...parsed.campanha,
          paroquiaNome:
            !parsed.campanha.paroquiaNome ||
            parsed.campanha.paroquiaNome === 'Paróquia Senhor do Bonfim'
              ? 'Santuário Senhor do Bonfim'
              : parsed.campanha.paroquiaNome,
          superadminEmail: parsed.campanha.superadminEmail || envSuperadmin,
        }
      : base.campanha;

    const loadedCarnes: Carne[] =
      Array.isArray(parsed.carnes) && parsed.carnes.length > 0 ? parsed.carnes : base.carnes;
    const normalizedCarnes: Carne[] = loadedCarnes.map((c) => {
      if (Array.isArray(c.telefones) && c.telefones.length > 0) return c;
      if (c.telefone && c.telefone.trim()) {
        return {
          ...c,
          telefones: [
            {
              id: `tel-${c.id}-0`,
              campanhaId: c.campanhaId,
              carneId: c.id,
              numero: c.telefone.trim(),
              rotulo: 'Principal',
              isWhatsapp: true,
              isPrincipal: true,
              ordem: 0,
            },
          ],
        };
      }
      return { ...c, telefones: [] };
    });

    const snapshot: AppStateSnapshot = {
      campanha: mergedCampanha,
      carnes: normalizedCarnes,
      lancamentos: Array.isArray(parsed.lancamentos) ? parsed.lancamentos : [],
      extras: Array.isArray(parsed.extras) ? parsed.extras : [],
      excedentes: Array.isArray(parsed.excedentes) ? parsed.excedentes : [],
      conciliacoes: Array.isArray(parsed.conciliacoes) ? parsed.conciliacoes : [],
      despesas: Array.isArray(parsed.despesas) ? parsed.despesas : [],
      sugestoes: Array.isArray(parsed.sugestoes) ? parsed.sugestoes : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      users: Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : base.users,
    };
    saveLocalSnapshot(snapshot);
    return snapshot;
  } catch {
    return createInitialSnapshot();
  }
}

export function saveLocalSnapshot(snapshot: AppStateSnapshot): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
}

export function resetLocalSnapshot(): AppStateSnapshot {
  const fresh = createInitialSnapshot();
  saveLocalSnapshot(fresh);
  return fresh;
}

export function createDemoSampleSnapshot(): AppStateSnapshot {
  const base = createInitialSnapshot();
  const today = todayISO();
  const daysAgo = (n: number): string => {
    const d = new Date(`${today}T00:00:00`);
    d.setDate(d.getDate() - n);
    return d.toISOString().slice(0, 10);
  };

  const samplePeople: Array<{
    numero: number;
    nome: string;
    tel: string;
    valor: number;
    entrega: string;
    parcelasPagas: number[];
    forma: 'Pix' | 'Dinheiro';
    ultimoDiasAtras: number;
    statusManual?: string;
  }> = [
    { numero: 1, nome: 'Maria José dos Santos', tel: '(75) 99123-4410', valor: 100, entrega: daysAgo(340), parcelasPagas: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], forma: 'Pix', ultimoDiasAtras: 5 },
    { numero: 2, nome: 'José Carlos Almeida', tel: '(75) 99811-2204', valor: 50, entrega: daysAgo(310), parcelasPagas: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], forma: 'Pix', ultimoDiasAtras: 12 },
    { numero: 3, nome: 'Ana Paula Ferreira', tel: '(75) 98845-1092', valor: 150, entrega: daysAgo(150), parcelasPagas: [1, 2, 3, 4], forma: 'Pix', ultimoDiasAtras: 18 },
    { numero: 4, nome: 'Antônio Marcos Souza', tel: '(75) 99204-8871', valor: 50, entrega: daysAgo(120), parcelasPagas: [1, 2], forma: 'Dinheiro', ultimoDiasAtras: 48 },
    { numero: 5, nome: 'Lúcia Helena Costa', tel: '(75) 99930-5512', valor: 30, entrega: daysAgo(60), parcelasPagas: [], forma: 'Dinheiro', ultimoDiasAtras: 0 },
    { numero: 6, nome: 'Pedro Henrique Lima', tel: '(75) 98172-3390', valor: 200, entrega: daysAgo(20), parcelasPagas: [], forma: 'Pix', ultimoDiasAtras: 0 },
    { numero: 7, nome: 'Francisca Oliveira', tel: '(75) 99100-7743', valor: 100, entrega: daysAgo(90), parcelasPagas: [1], forma: 'Dinheiro', ultimoDiasAtras: 55, statusManual: 'Devolvido' },
  ];

  const lancamentos: LancamentoCarne[] = [];
  let seq = 1;

  for (const p of samplePeople) {
    const idx = p.numero - 1;
    base.carnes[idx] = {
      ...base.carnes[idx],
      contribuinteNome: p.nome,
      telefone: p.tel,
      valorSugerido: p.valor,
      dataEntrega: p.entrega,
      statusManual: p.statusManual ?? '',
      observacoes: p.statusManual ? 'Carnê devolvido na secretaria' : '',
    };

    p.parcelasPagas.forEach((parcNum, pos) => {
      const offsetDays = p.ultimoDiasAtras + (p.parcelasPagas.length - 1 - pos) * 30;
      lancamentos.push({
        id: `demo-l-${seq}`,
        campanhaId: base.campanha.id,
        codigoSequencial: seq,
        carneId: base.carnes[idx].id,
        numeroCarne: p.numero,
        numeroParcela: parcNum,
        dataPagamento: daysAgo(offsetDays),
        valorPago: p.valor,
        formaRepasse: p.forma,
        comprovantePixId: p.forma === 'Pix' ? `PIX-${formatCarneNumber(p.numero)}-P${parcNum}` : '',
        comprovantePath: '',
        recebidoPor: p.forma === 'Pix' ? 'Conta Santuário' : 'Tesouraria',
        conferidoTesouraria: p.forma === 'Pix' || parcNum % 2 === 1,
        observacoes: '',
        createdAt: new Date().toISOString(),
      });
      seq += 1;
    });
  }

  const extras: IngressoExtra[] = [
    {
      id: 'demo-ex-1',
      campanhaId: base.campanha.id,
      codigoSequencial: 1,
      dataEntrada: daysAgo(10),
      origemCanal: 'Caixinha da Igreja',
      doadorDescricao: 'Coleta missa de domingo',
      valor: 645.5,
      formaRepasse: 'Dinheiro',
      recebidoPor: 'Tesoureiro Marcos',
      comprovantePixId: '',
      comprovantePath: '',
      conferidoTesouraria: true,
      observacoes: 'Conferido após a missa das 19h',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'demo-ex-2',
      campanhaId: base.campanha.id,
      codigoSequencial: 2,
      dataEntrada: daysAgo(6),
      origemCanal: 'QR Code Igreja',
      doadorDescricao: 'Oferta via QR Code do altar',
      valor: 420.0,
      formaRepasse: 'Pix',
      recebidoPor: 'Conta Santuário',
      comprovantePixId: 'E1234567820261201',
      comprovantePath: '',
      conferidoTesouraria: true,
      observacoes: '',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'demo-ex-3',
      campanhaId: base.campanha.id,
      codigoSequencial: 3,
      dataEntrada: daysAgo(2),
      origemCanal: 'Doação Direta (Padre)',
      doadorDescricao: 'Doação entregue após atendimento',
      valor: 500.0,
      formaRepasse: 'Dinheiro',
      recebidoPor: 'Pe. João',
      comprovantePixId: '',
      comprovantePath: '',
      conferidoTesouraria: false,
      observacoes: 'Aguardando depósito na tesouraria',
      createdAt: new Date().toISOString(),
    },
  ];

  const despesas: DespesaObra[] = [
    {
      id: 'demo-d-1',
      campanhaId: base.campanha.id,
      dataDespesa: daysAgo(4),
      categoria: 'Material Elétrico',
      descricao: 'Cabos e disjuntores de entrada para climatização',
      fornecedor: 'Elétrica Feira Ltda',
      valor: 890.0,
      formaPagamento: 'Pix',
      comprovantePath: '',
      observacoes: 'NF 00412',
      createdAt: new Date().toISOString(),
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 'demo-log-1',
      campanhaId: base.campanha.id,
      entidade: 'campanha',
      entidadeId: base.campanha.id,
      acao: 'DEMO_SEED',
      resumo: 'Dados de demonstração carregados no modo local.',
      actorEmail: 'modo-local',
      createdAt: new Date().toISOString(),
    },
  ];

  const snapshot: AppStateSnapshot = {
    campanha: base.campanha,
    carnes: base.carnes,
    lancamentos,
    extras,
    excedentes: [],
    conciliacoes: [],
    despesas,
    sugestoes: [
      {
        id: 'demo-sug-1',
        campanhaId: base.campanha.id,
        codigoSequencial: 1,
        categoria: 'Relatórios & PDF',
        titulo: 'Incluir resumo anual comparativo na assembleia',
        descricao:
          'Seria útil apresentar um gráfico comparando os trimestres da campanha durante as reuniões de assembleia.',
        status: 'em_analise',
        respostaAdmin: 'Excelente ideia! Estamos avaliando o layout ideal para a projeção.',
        autorId: null,
        autorNome: 'Equipe da Secretaria',
        autorEmail: 'secretaria@exemplo.org',
        avaliadoPor: base.campanha.superadminEmail || 'administrador',
        avaliadoEm: new Date().toISOString(),
        createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
    auditLogs,
    users: base.users,
  };
  saveLocalSnapshot(snapshot);
  return snapshot;
}

