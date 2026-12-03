/**
 * Aureum — Storage & State Persistence Service
 * Manages deterministic local persistence, realistic initial data,
 * backup/export, and restore.
 */

import {
  FinancialAccount,
  Transaction,
  CreditCard,
  CalendarEvent,
  ProfessionalReceivable,
  InvestmentAsset,
  Budget,
  SavingsGoal,
  GoogleIntegrationSettings,
  UserProfile,
} from '../types';

export interface AppState {
  accounts: FinancialAccount[];
  transactions: Transaction[];
  creditCards: CreditCard[];
  calendarEvents: CalendarEvent[];
  receivables: ProfessionalReceivable[];
  investments: InvestmentAsset[];
  budgets: Budget[];
  goals: SavingsGoal[];
  googleSettings: GoogleIntegrationSettings;
  userProfile: UserProfile;
}

const STORAGE_KEY = 'aureum_state_v3';

export const INITIAL_SEED_DATA: AppState = {
  userProfile: {
    name: 'Pedro Henrique Reis',
    email: 'pedroh.reis@icloud.com',
    occupation: 'Médico Residente / Especialista',
    documentOrCRM: 'CRM-SP 214.890',
    theme: 'dark',
    locale: 'pt-BR',
    timezone: 'America/Sao_Paulo',
    currency: 'BRL',
  },

  accounts: [
    {
      id: 'acc_nubank',
      name: 'Nubank Principal',
      institution: 'Nubank',
      type: 'CHECKING',
      ownership: 'PF',
      currency: 'BRL',
      initialBalanceCents: 1245000,
      color: '#52525B',
      isActive: true,
      notes: 'Conta de movimentação pessoal diária e reserva imediata',
      yieldConfig: {
        type: 'CDI',
        ratePct: 100,
        accruedYieldCents: 12450,
        benchmarkAnnualPct: 10.75,
      },
    },
    {
      id: 'acc_itau_pj',
      name: 'Itaú Empresas PJ',
      institution: 'Itaú',
      type: 'CHECKING',
      ownership: 'PJ',
      currency: 'BRL',
      initialBalanceCents: 830000,
      color: '#3F3F46',
      isActive: true,
      notes: 'Honorários PJ, cooperativas e clínicas parceiras',
      yieldConfig: {
        type: 'CDI',
        ratePct: 102,
        accruedYieldCents: 8720,
        benchmarkAnnualPct: 10.75,
      },
    },
    {
      id: 'acc_inter_pj',
      name: 'Banco Inter PJ',
      institution: 'Inter',
      type: 'CHECKING',
      ownership: 'PJ',
      currency: 'BRL',
      initialBalanceCents: 350000,
      color: '#27272A',
      isActive: true,
      notes: 'Recebimento de plantões secundários sem tarifa Pix PJ',
      yieldConfig: {
        type: 'CDI',
        ratePct: 100,
        accruedYieldCents: 3500,
        benchmarkAnnualPct: 10.75,
      },
    },
    {
      id: 'acc_xp',
      name: 'XP Investimentos (Caixa)',
      institution: 'XP Investimentos',
      type: 'BROKERAGE',
      ownership: 'PF',
      currency: 'BRL',
      initialBalanceCents: 450000,
      color: '#71717A',
      isActive: true,
      notes: 'Conta de liquidação e aportes programados',
      yieldConfig: {
        type: 'SELIC',
        ratePct: 100,
        accruedYieldCents: 4500,
        benchmarkAnnualPct: 10.75,
      },
    },
    {
      id: 'acc_card_nubank',
      name: 'Nubank Ultravioleta PF',
      institution: 'Nubank',
      type: 'CREDIT_CARD',
      ownership: 'PF',
      currency: 'BRL',
      initialBalanceCents: 0,
      color: '#3F3F46',
      isActive: true,
    },
    {
      id: 'acc_card_itau_pj',
      name: 'Itaú Business PJ',
      institution: 'Itaú',
      type: 'CREDIT_CARD',
      ownership: 'PJ',
      currency: 'BRL',
      initialBalanceCents: 0,
      color: '#52525B',
      isActive: true,
    },
  ],

  creditCards: [
    {
      id: 'card_nubank_uv',
      name: 'Nubank Ultravioleta PF',
      institution: 'Nubank',
      creditLimitCents: 3500000,
      closingDay: 25,
      dueDay: 5,
      linkedAccountId: 'acc_nubank',
      currency: 'BRL',
      color: '#3F3F46',
    },
    {
      id: 'card_itau_pj',
      name: 'Itaú Business PJ',
      institution: 'Itaú',
      creditLimitCents: 1800000,
      closingDay: 20,
      dueDay: 1,
      linkedAccountId: 'acc_itau_pj',
      currency: 'BRL',
      color: '#52525B',
    },
  ],

  transactions: [
    // --- SUB-REDE PJ ---
    {
      id: 'tx_rec_01',
      type: 'INCOME',
      amountCents: 680000, // R$ 6.800,00
      currency: 'BRL',
      date: '2026-11-01',
      description: 'Plantões UTI & PS',
      category: 'Plantões Médicos',
      accountId: 'acc_itau_pj',
      paymentMethod: 'TRANSFER',
      merchantOrSource: 'Hospitais & Plantões',
      tags: ['PJ', 'Plantão'],
      status: 'POSTED',
      receivableId: 'rec_01',
    },
    {
      id: 'tx_rec_02',
      type: 'INCOME',
      amountCents: 340000, // R$ 3.400,00
      currency: 'BRL',
      date: '2026-11-03',
      description: 'Honorários Cooperativa & Laudos',
      category: 'Serviços PJ',
      accountId: 'acc_inter_pj',
      paymentMethod: 'PIX',
      merchantOrSource: 'Serviços PJ',
      tags: ['PJ', 'Cooperativa'],
      status: 'POSTED',
    },
    {
      id: 'tx_exp_pj_01',
      type: 'EXPENSE',
      amountCents: 128000, // R$ 1.280,00
      currency: 'BRL',
      date: '2026-11-05',
      description: 'Guia DAS Simples Nacional + INSS',
      category: 'Impostos PJ',
      accountId: 'acc_itau_pj',
      paymentMethod: 'PIX',
      merchantOrSource: 'Receita Federal',
      tags: ['PJ', 'Tributos'],
      status: 'POSTED',
    },
    {
      id: 'tx_exp_01',
      type: 'EXPENSE',
      amountCents: 245000, // R$ 2.450,00
      currency: 'BRL',
      date: '2026-11-02',
      description: 'Aluguel do Consultório',
      category: 'Consultório & Estrutura',
      accountId: 'acc_itau_pj',
      paymentMethod: 'BOLETO',
      merchantOrSource: 'Edifício Medical Center',
      tags: ['Fixo', 'Consultório'],
      status: 'POSTED',
    },
    {
      id: 'tx_card_pj_01',
      type: 'CARD_PURCHASE',
      amountCents: 48000, // R$ 480,00
      currency: 'BRL',
      date: '2026-11-06',
      description: 'Prontuário Eletrônico & UpToDate',
      category: 'Softwares & Assinaturas',
      accountId: 'acc_card_itau_pj',
      paymentMethod: 'CREDIT_CARD',
      creditCardId: 'card_itau_pj',
      merchantOrSource: 'iClinic / UpToDate',
      tags: ['PJ', 'Software'],
      status: 'POSTED',
    },

    // --- TRANSFERÊNCIA DIRETA PJ -> PF (PRÓ-LABORE) ---
    {
      id: 'tx_transfer_01',
      type: 'TRANSFER',
      amountCents: 550000, // R$ 5.500,00 Itaú PJ -> Nubank PF
      currency: 'BRL',
      date: '2026-11-04',
      description: 'Distribuição Lucro PJ para PF',
      category: 'Transferência',
      accountId: 'acc_itau_pj',
      targetAccountId: 'acc_nubank',
      paymentMethod: 'PIX',
      status: 'POSTED',
    },

    // --- SUB-REDE PF ---
    {
      id: 'tx_rec_pf_01',
      type: 'INCOME',
      amountCents: 240000, // R$ 2.400,00
      currency: 'BRL',
      date: '2026-11-07',
      description: 'Atendimentos Particulares',
      category: 'Consultas Particulares',
      accountId: 'acc_nubank',
      paymentMethod: 'PIX',
      merchantOrSource: 'Consultas Particulares',
      tags: ['PF'],
      status: 'POSTED',
    },
    {
      id: 'tx_card_01',
      type: 'CARD_PURCHASE',
      amountCents: 185000, // R$ 1.850,00
      currency: 'BRL',
      date: '2026-11-03',
      description: 'Condomínio, Energia & Internet',
      category: 'Moradia & Contas',
      accountId: 'acc_card_nubank',
      paymentMethod: 'CREDIT_CARD',
      creditCardId: 'card_nubank_uv',
      merchantOrSource: 'Residencial Jardins',
      tags: ['Essencial'],
      status: 'POSTED',
    },
    {
      id: 'tx_card_02',
      type: 'CARD_PURCHASE',
      amountCents: 74000, // R$ 740,00
      currency: 'BRL',
      date: '2026-11-08',
      description: 'Restaurantes & Passagens',
      category: 'Lazer & Viagens',
      accountId: 'acc_card_nubank',
      paymentMethod: 'CREDIT_CARD',
      creditCardId: 'card_nubank_uv',
      merchantOrSource: 'Lazer SP',
      status: 'POSTED',
    },
    {
      id: 'tx_exp_pf_pix_01',
      type: 'EXPENSE',
      amountCents: 112000, // R$ 1.120,00
      currency: 'BRL',
      date: '2026-11-09',
      description: 'Supermercado St Marche & Farmácia',
      category: 'Alimentação & Saúde',
      accountId: 'acc_nubank',
      paymentMethod: 'PIX',
      merchantOrSource: 'St Marche',
      status: 'POSTED',
    },
    {
      id: 'tx_exp_pf_cash_01',
      type: 'EXPENSE',
      amountCents: 24000, // R$ 240,00
      currency: 'BRL',
      date: '2026-11-10',
      description: 'Feira Orgânica & Estacionamento',
      category: 'Alimentação & Saúde',
      accountId: 'acc_nubank',
      paymentMethod: 'CASH',
      merchantOrSource: 'Feira Livre',
      status: 'POSTED',
    },

    // --- FLUXOS VERTICAIS INVESTIMENTOS (PF <-> INVESTIMENTOS) ---
    {
      id: 'tx_inv_contrib_01',
      type: 'INVESTMENT_CONTRIBUTION',
      amountCents: 280000, // R$ 2.800,00 Aporte PF -> Investimentos
      currency: 'BRL',
      date: '2026-11-11',
      description: 'Aporte Mensal Carteira (Renda Fixa & FIIs)',
      category: 'Aportes',
      accountId: 'acc_nubank',
      paymentMethod: 'TRANSFER',
      status: 'POSTED',
    },
    {
      id: 'tx_inv_div_01',
      type: 'DIVIDEND',
      amountCents: 64500, // R$ 645,00 Dividendos Investimentos -> PF
      currency: 'BRL',
      date: '2026-11-14',
      description: 'Rendimentos FIIs (HGLG11, MXRF11) & ITUB4',
      category: 'Dividendos',
      accountId: 'acc_nubank',
      paymentMethod: 'TRANSFER',
      merchantOrSource: 'Proventos Carteira',
      status: 'POSTED',
    },

    // --- PENDÊNCIAS (Zero Inferência Automática) ---
    {
      id: 'tx_pend_01',
      type: 'EXPENSE',
      amountCents: 8900, // R$ 89,00
      currency: 'BRL',
      date: '2026-11-15',
      description: 'Pagamento Pix Rápido',
      category: '',
      accountId: 'acc_nubank',
      paymentMethod: 'PIX',
      status: 'PENDING',
      isIncomplete: true,
      pendingFields: ['CATEGORY'],
      resolutionStatus: 'UNRESOLVED',
      notes: 'Captura rápida sem tempo para classificar categoria',
    },
    {
      id: 'tx_pend_02',
      type: 'EXPENSE',
      amountCents: 14500, // R$ 145,00
      currency: 'BRL',
      date: '2026-11-15',
      description: 'Despesa de Estacionamento Valet',
      category: 'Transporte',
      accountId: '',
      paymentMethod: 'DEBIT_CARD',
      status: 'PENDING',
      isIncomplete: true,
      pendingFields: ['ACCOUNT'],
      resolutionStatus: 'UNRESOLVED',
      notes: 'Definir se saiu da conta PF ou PJ',
    },
  ],

  calendarEvents: [
    {
      id: 'cal_01',
      title: 'Plantão Pronto Socorro Adulto (12h)',
      type: 'PROFESSIONAL_SHIFT',
      date: '2026-11-07',
      time: '07:00 - 19:00',
      amountCents: 180000,
      currency: 'BRL',
      sourceOrPayee: 'Hospital Albert Einstein',
      status: 'EXPECTED',
      isMedicalShift: true,
      shiftHours: 12,
      location: 'Unidade Morumbi',
      isSyncedToGoogle: true,
      googleCalendarId: 'primary',
      googleCalendarEventId: 'g_evt_shift_07',
    },
    {
      id: 'cal_02',
      title: 'Fechamento Fatura Nubank Ultravioleta',
      type: 'CARD_CLOSING',
      date: '2026-11-25',
      currency: 'BRL',
      sourceOrPayee: 'Nubank',
      status: 'EXPECTED',
      isSyncedToGoogle: true,
      googleCalendarId: 'aureum_finance',
      googleCalendarEventId: 'g_evt_closing_25',
    },
    {
      id: 'cal_03',
      title: 'Vencimento Fatura Nubank Ultravioleta',
      type: 'CARD_DUE',
      date: '2026-11-05',
      amountCents: 245000,
      currency: 'BRL',
      sourceOrPayee: 'Nubank',
      status: 'EXPECTED',
      isSyncedToGoogle: true,
      googleCalendarId: 'aureum_finance',
      googleCalendarEventId: 'g_evt_due_05',
    },
    {
      id: 'cal_04',
      title: 'Honorários Convênios Unimed',
      type: 'EXPECTED_INCOME',
      date: '2026-11-15',
      amountCents: 560000,
      currency: 'BRL',
      sourceOrPayee: 'Unimed Paulistana',
      status: 'EXPECTED',
      isSyncedToGoogle: true,
      googleCalendarId: 'aureum_finance',
    },
    {
      id: 'cal_05',
      title: 'Aporte Mensal Tesouro & FIIs',
      type: 'INVESTMENT_REMINDER',
      date: '2026-11-10',
      amountCents: 300000,
      currency: 'BRL',
      sourceOrPayee: 'XP Investimentos',
      status: 'EXPECTED',
      isSyncedToGoogle: true,
      googleCalendarId: 'aureum_finance',
    },
  ],

  receivables: [
    {
      id: 'rec_01',
      source: 'Hospital São Luiz',
      incomeType: 'PJ',
      description: 'Plantão UTI Noturno',
      shiftDate: '2026-10-28',
      expectedDate: '2026-11-01',
      grossAmountCents: 450000,
      deductionsCents: 30000,
      netExpectedCents: 420000,
      receivedAmountCents: 420000,
      status: 'RECEIVED',
    },
    {
      id: 'rec_02',
      source: 'Hospital Albert Einstein',
      incomeType: 'PJ',
      description: 'Plantão Pronto Socorro 12h',
      shiftDate: '2026-11-07',
      expectedDate: '2026-11-20',
      grossAmountCents: 200000,
      deductionsCents: 20000,
      netExpectedCents: 180000,
      receivedAmountCents: 0,
      status: 'EXPECTED',
    },
    {
      id: 'rec_03',
      source: 'Unimed Cooperativa',
      incomeType: 'COOPERATIVE',
      description: 'Consultas eletivas Outubro',
      expectedDate: '2026-11-15',
      grossAmountCents: 620000,
      deductionsCents: 60000,
      netExpectedCents: 560000,
      receivedAmountCents: 0,
      status: 'EXPECTED',
    },
  ],

  investments: [
    {
      id: 'inv_tesouro',
      ticker: 'TESOURO_SELIC_2029',
      name: 'Tesouro Selic 2029',
      assetClass: 'RENDA_FIXA',
      currency: 'BRL',
      broker: 'XP Investimentos',
      quantity: 5.25,
      costBasisCents: 7500000,
      currentPriceCents: 1512400,
      lastValuationTimestamp: '2026-11-03T18:00:00Z',
      provenance: {
        source: 'MANUAL',
        retrievalTimestamp: '2026-11-03T18:00:00Z',
        valuationTimestamp: '2026-11-03T18:00:00Z',
        isStale: false,
        isManual: true,
        notes: 'Marcação a mercado Tesouro Direto',
      },
      fixedIncomeMetadata: {
        indexer: 'SELIC',
        ratePct: 100,
        maturityDate: '2029-03-01',
        liquidity: 'DAILY',
      },
    },
    {
      id: 'inv_fii_hglg',
      ticker: 'HGLG11',
      name: 'CSHG Logística FII',
      assetClass: 'FIIS',
      currency: 'BRL',
      broker: 'XP Investimentos',
      quantity: 180,
      costBasisCents: 2880000,
      currentPriceCents: 16580,
      lastValuationTimestamp: '2026-11-03T20:30:00Z',
      provenance: {
        source: 'BRAPI',
        retrievalTimestamp: '2026-11-03T20:30:00Z',
        valuationTimestamp: '2026-11-03T20:30:00Z',
        isStale: false,
        isManual: false,
        notes: 'Cotação de fechamento B3',
      },
    },
    {
      id: 'inv_fii_mxrf',
      ticker: 'MXRF11',
      name: 'Maxi Renda FII',
      assetClass: 'FIIS',
      currency: 'BRL',
      broker: 'XP Investimentos',
      quantity: 1200,
      costBasisCents: 1236000,
      currentPriceCents: 1045,
      lastValuationTimestamp: '2026-11-03T20:30:00Z',
      provenance: {
        source: 'BRAPI',
        retrievalTimestamp: '2026-11-03T20:30:00Z',
        valuationTimestamp: '2026-11-03T20:30:00Z',
        isStale: false,
        isManual: false,
      },
    },
    {
      id: 'inv_vale3',
      ticker: 'VALE3',
      name: 'Vale ON',
      assetClass: 'ACOES_B3',
      currency: 'BRL',
      broker: 'XP Investimentos',
      quantity: 350,
      costBasisCents: 2275000,
      currentPriceCents: 6850,
      lastValuationTimestamp: '2026-11-03T20:30:00Z',
      provenance: {
        source: 'BRAPI',
        retrievalTimestamp: '2026-11-03T20:30:00Z',
        valuationTimestamp: '2026-11-03T20:30:00Z',
        isStale: false,
        isManual: false,
      },
    },
    {
      id: 'inv_itub4',
      ticker: 'ITUB4',
      name: 'Itaú Unibanco PN',
      assetClass: 'ACOES_B3',
      currency: 'BRL',
      broker: 'XP Investimentos',
      quantity: 500,
      costBasisCents: 1600000,
      currentPriceCents: 3520,
      lastValuationTimestamp: '2026-11-03T20:30:00Z',
      provenance: {
        source: 'GOOGLE_SHEETS',
        retrievalTimestamp: '2026-11-03T17:15:00Z',
        valuationTimestamp: '2026-11-03T17:15:00Z',
        isStale: false,
        isManual: false,
        notes: 'Planilha Google Sheets via GOOGLEFINANCE()',
      },
    },
    {
      id: 'inv_ivv',
      ticker: 'IVV',
      name: 'iShares Core S&P 500 ETF',
      assetClass: 'INTERNACIONAL',
      currency: 'BRL',
      broker: 'Avenue Securities',
      quantity: 12,
      costBasisCents: 3200000,
      currentPriceCents: 310000,
      lastValuationTimestamp: '2026-11-03T19:00:00Z',
      provenance: {
        source: 'TWELVE_DATA',
        retrievalTimestamp: '2026-11-03T19:00:00Z',
        valuationTimestamp: '2026-11-03T19:00:00Z',
        isStale: false,
        isManual: false,
      },
    },
    {
      id: 'inv_btc',
      ticker: 'BTC',
      name: 'Bitcoin (Cold Storage)',
      assetClass: 'CRIPTO',
      currency: 'BRL',
      broker: 'Hardware Wallet',
      quantity: 0.05,
      costBasisCents: 1800000,
      currentPriceCents: 42000000,
      lastValuationTimestamp: '2026-11-04T02:00:00Z',
      provenance: {
        source: 'TWELVE_DATA',
        retrievalTimestamp: '2026-11-04T02:00:00Z',
        valuationTimestamp: '2026-11-04T02:00:00Z',
        isStale: false,
        isManual: false,
      },
    },
  ],

  budgets: [
    {
      id: 'bg_01',
      category: 'Alimentação',
      monthlyLimitCents: 250000,
      monthYear: '2026-11',
    },
    {
      id: 'bg_02',
      category: 'Transporte',
      monthlyLimitCents: 120000,
      monthYear: '2026-11',
    },
    {
      id: 'bg_03',
      category: 'Moradia & Consultório',
      monthlyLimitCents: 400000,
      monthYear: '2026-11',
    },
    {
      id: 'bg_04',
      category: 'Lazer & Cultura',
      monthlyLimitCents: 150000,
      monthYear: '2026-11',
    },
  ],

  goals: [
    {
      id: 'goal_01',
      name: 'Reserva de Emergência (6 meses)',
      targetCents: 9000000,
      currentCents: 7940000,
      targetDate: '2027-06-30',
      category: 'Segurança',
      color: '#8B5CF6',
    },
    {
      id: 'goal_02',
      name: 'Congresso Médico Internacional',
      targetCents: 2500000,
      currentCents: 1600000,
      targetDate: '2027-09-15',
      category: 'Carreira',
      color: '#06B6D4',
    },
  ],

  googleSettings: {
    isConnected: true,
    connectedAccountEmail: 'pedroh.reis@icloud.com',
    grantedScopes: [
      'https://www.googleapis.com/auth/calendar.app.created',
      'https://www.googleapis.com/auth/calendar.events.readonly',
      'https://www.googleapis.com/auth/spreadsheets.readonly',
    ],
    lastSyncTimestamp: '2026-11-04T07:15:00Z',
    lastSyncError: null,
    calendar: {
      selectedCalendarId: 'aureum_finance',
      calendarName: 'Aureum Finance (Secundário)',
      syncAureumToGoogle: true,
      syncGoogleToAureum: true,
      privacyPreservingDescriptions: false,
      autoDetectShifts: true,
    },
    sheets: {
      spreadsheetId: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',
      spreadsheetName: 'Aureum_Portfolio_GOOGLEFINANCE_v1',
      lastImportTimestamp: '2026-11-03T17:15:00Z',
      autoSyncValuations: true,
    },
    marketData: {
      preferredProvider: 'BRAPI',
      autoRefreshIntervalMinutes: 30,
      lastRefreshTimestamp: '2026-11-04T07:15:00Z',
    },
  },
};

export class StorageService {
  static load(): AppState {
    try {
      const serialized = localStorage.getItem(STORAGE_KEY);
      if (!serialized) {
        this.save(INITIAL_SEED_DATA);
        return INITIAL_SEED_DATA;
      }
      const parsed = JSON.parse(serialized);
      // Ensure userProfile exists for backwards compatibility
      if (!parsed.userProfile) {
        parsed.userProfile = INITIAL_SEED_DATA.userProfile;
      }
      return parsed;
    } catch (e) {
      console.warn('Error loading Aureum state from localStorage:', e);
      return INITIAL_SEED_DATA;
    }
  }

  static save(state: AppState): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error('Error saving Aureum state to localStorage:', e);
    }
  }

  static resetToDefault(): AppState {
    this.save(INITIAL_SEED_DATA);
    return INITIAL_SEED_DATA;
  }

  static clearAll(): AppState {
    const emptyState: AppState = {
      userProfile: INITIAL_SEED_DATA.userProfile,
      accounts: [],
      transactions: [],
      creditCards: [],
      calendarEvents: [],
      receivables: [],
      investments: [],
      budgets: [],
      goals: [],
      googleSettings: {
        ...INITIAL_SEED_DATA.googleSettings,
        isConnected: false,
        connectedAccountEmail: null,
        lastSyncTimestamp: null,
      },
    };
    this.save(emptyState);
    return emptyState;
  }

  static exportJSON(): string {
    const state = this.load();
    return JSON.stringify(state, null, 2);
  }

  static importJSON(jsonString: string): AppState {
    const parsed = JSON.parse(jsonString) as AppState;
    if (!parsed.accounts || !parsed.transactions) {
      throw new Error('Arquivo de backup inválido para Aureum.');
    }
    this.save(parsed);
    return parsed;
  }
}
