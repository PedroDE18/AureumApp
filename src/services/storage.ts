/**
 * Aureum — Storage & State Persistence Service
 * Manages deterministic local persistence, realistic current-month seed data,
 * fixed 6-asset investment universe isolated from emergency fund / cofrinhos,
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
  InvestmentEngineSettings,
  MonthlyDividendRecord,
  InvestmentSaleRecord,
  FrictionFeedbackItem,
} from '../types';

export interface AppState {
  accounts: FinancialAccount[];
  transactions: Transaction[];
  creditCards: CreditCard[];
  calendarEvents: CalendarEvent[];
  receivables: ProfessionalReceivable[];
  investments: InvestmentAsset[];
  investmentEngine: InvestmentEngineSettings;
  monthlyDividends: MonthlyDividendRecord[];
  investmentSales: InvestmentSaleRecord[];
  budgets: Budget[];
  goals: SavingsGoal[];
  googleSettings: GoogleIntegrationSettings;
  userProfile: UserProfile;
  feedbackItems: FrictionFeedbackItem[];
}

const STORAGE_KEY = 'aureum_state_v4';
const THEME_STORAGE_KEY = 'aureum_theme';

function getCurrentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function buildInitialSeedData(): AppState {
  const ym = getCurrentYearMonth();
  const nowIso = new Date().toISOString();

  return {
    userProfile: {
      name: 'Pedro Henrique Reis',
      email: 'pedro.reis.md@gmail.com',
      occupation: 'Médico',
      documentOrCRM: '',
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
        isDefault: true,
        notes: 'Conta de movimentação pessoal diária e reserva imediata (100% CDI)',
        yieldConfig: {
          type: 'CDI',
          ratePct: 100,
          accruedYieldCents: 12450,
          benchmarkAnnualPct: 14.15,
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
          benchmarkAnnualPct: 14.15,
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
          benchmarkAnnualPct: 14.15,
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
        notes: 'Conta de liquidação para aportes mensais',
        yieldConfig: {
          type: 'SELIC',
          ratePct: 100,
          accruedYieldCents: 4500,
          benchmarkAnnualPct: 14.25,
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
        date: `${ym}-01`,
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
        date: `${ym}-03`,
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
        date: `${ym}-05`,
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
        date: `${ym}-02`,
        description: 'Aluguel do Consultório',
        category: 'Moradia & Consultório',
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
        date: `${ym}-06`,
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
        amountCents: 550000, // R$ 5.500,00
        currency: 'BRL',
        date: `${ym}-04`,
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
        date: `${ym}-05`,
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
        date: `${ym}-03`,
        description: 'Condomínio, Energia & Internet',
        category: 'Moradia & Consultório',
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
        date: `${ym}-06`,
        description: 'Restaurantes & Passagens',
        category: 'Lazer & Cultura',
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
        date: `${ym}-07`,
        description: 'Supermercado St Marche & Farmácia',
        category: 'Alimentação',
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
        date: `${ym}-07`,
        description: 'Feira Orgânica & Estacionamento',
        category: 'Alimentação',
        accountId: 'acc_nubank',
        paymentMethod: 'CASH',
        merchantOrSource: 'Feira Livre',
        status: 'POSTED',
      },

      // --- FLUXOS VERTICAIS INVESTIMENTOS (PF <-> INVESTIMENTOS) ---
      {
        id: 'tx_inv_contrib_01',
        type: 'INVESTMENT_CONTRIBUTION',
        amountCents: 280000,
        currency: 'BRL',
        date: `${ym}-04`,
        description: 'Aporte Mensal Carteira Longo Prazo',
        category: 'Aportes',
        accountId: 'acc_nubank',
        paymentMethod: 'TRANSFER',
        status: 'POSTED',
      },
      {
        id: 'tx_inv_div_01',
        type: 'DIVIDEND',
        amountCents: 67592, // Proventos líquidos (DIVD11 c/ 15% IR + MXRF11 + BTLG11 + SNEL11)
        currency: 'BRL',
        date: `${ym}-05`,
        description: 'Proventos Mensais (DIVD11, MXRF11, BTLG11, SNEL11)',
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
        amountCents: 8900,
        currency: 'BRL',
        date: `${ym}-07`,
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
        amountCents: 14500,
        currency: 'BRL',
        date: `${ym}-07`,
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
        date: `${ym}-12`,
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
        date: `${ym}-25`,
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
        date: `${ym}-05`,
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
        date: `${ym}-15`,
        amountCents: 560000,
        currency: 'BRL',
        sourceOrPayee: 'Unimed Paulistana',
        status: 'EXPECTED',
        isSyncedToGoogle: true,
        googleCalendarId: 'aureum_finance',
      },
      {
        id: 'cal_05',
        title: 'Aporte Mensal Carteira Longo Prazo',
        type: 'INVESTMENT_REMINDER',
        date: `${ym}-10`,
        amountCents: 450000,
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
        shiftDate: `${ym}-01`,
        expectedDate: `${ym}-01`,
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
        shiftDate: `${ym}-12`,
        expectedDate: `${ym}-20`,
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
        description: 'Consultas eletivas do mês',
        expectedDate: `${ym}-15`,
        grossAmountCents: 620000,
        deductionsCents: 60000,
        netExpectedCents: 560000,
        receivedAmountCents: 0,
        status: 'EXPECTED',
      },
    ],

    // UNIVERSO FIXO DE 6 ATIVOS EM 4 BLOCOS MACRO (Isolado de Reserva de Emergência e Cofrinhos)
    investments: [
      {
        id: 'inv_wrld11',
        ticker: 'WRLD11',
        name: 'Investo FTSE Global ETF (Acumulação)',
        assetClass: 'INTERNACIONAL',
        macroBlock: 'acoes_global',
        currency: 'BRL',
        broker: 'XP Investimentos',
        quantity: 370,
        costBasisCents: 4218000, // R$ 42.180,00
        currentPriceCents: 12650, // R$ 126,50 -> R$ 46.805,00 (31,53%)
        pvp: null,
        lastDividendPerShareCents: 0,
        lastValuationTimestamp: nowIso,
        provenance: {
          source: 'MANUAL',
          retrievalTimestamp: nowIso,
          valuationTimestamp: nowIso,
          isStale: false,
          isManual: true,
          notes: 'ETF de acumulação global (sem distribuição de dividendos)',
        },
      },
      {
        id: 'inv_divd11',
        ticker: 'DIVD11',
        name: 'It Now IDIV Dividendos ETF',
        assetClass: 'ACOES_B3',
        macroBlock: 'acoes_br',
        currency: 'BRL',
        broker: 'XP Investimentos',
        quantity: 330,
        costBasisCents: 3168000, // R$ 31.680,00
        currentPriceCents: 10420, // R$ 104,20 -> R$ 34.386,00 (23,16%)
        pvp: null,
        lastDividendPerShareCents: 84, // R$ 0,84 bruto/cota -> 15% IR retido na fonte
        lastDividendDataCom: `${ym}-02`,
        lastValuationTimestamp: nowIso,
        provenance: {
          source: 'MANUAL',
          retrievalTimestamp: nowIso,
          valuationTimestamp: nowIso,
          isStale: false,
          isManual: true,
          notes: 'ETF de distribuição com retenção automática de 15% IR na fonte',
        },
      },
      {
        id: 'inv_mxrf11',
        ticker: 'MXRF11',
        name: 'Maxi Renda FII (Papel)',
        assetClass: 'FIIS',
        macroBlock: 'fiis',
        currency: 'BRL',
        broker: 'XP Investimentos',
        quantity: 1950,
        costBasisCents: 1930500, // R$ 19.305,00
        currentPriceCents: 1018, // R$ 10,18 -> R$ 19.851,00 (13,37%)
        pvp: 1.03, // Bloqueado (> 1,00)
        lastDividendPerShareCents: 10, // R$ 0,10 isento
        lastDividendDataCom: `${ym}-01`,
        lastValuationTimestamp: nowIso,
        provenance: {
          source: 'MANUAL',
          retrievalTimestamp: nowIso,
          valuationTimestamp: nowIso,
          isStale: false,
          isManual: true,
        },
      },
      {
        id: 'inv_btlg11',
        ticker: 'BTLG11',
        name: 'BTG Pactual Logística FII',
        assetClass: 'FIIS',
        macroBlock: 'fiis',
        currency: 'BRL',
        broker: 'XP Investimentos',
        quantity: 135,
        costBasisCents: 1309500, // R$ 13.095,00
        currentPriceCents: 9940, // R$ 99,40 -> R$ 13.419,00 (9,04%)
        pvp: 0.96, // Elegível (<= 1,00)
        lastDividendPerShareCents: 78, // R$ 0,78 isento
        lastDividendDataCom: `${ym}-02`,
        lastValuationTimestamp: nowIso,
        provenance: {
          source: 'MANUAL',
          retrievalTimestamp: nowIso,
          valuationTimestamp: nowIso,
          isStale: false,
          isManual: true,
        },
      },
      {
        id: 'inv_snel11',
        ticker: 'SNEL11',
        name: 'Suno Energias Limpas FII',
        assetClass: 'FIIS',
        macroBlock: 'fiis',
        currency: 'BRL',
        broker: 'XP Investimentos',
        quantity: 1400,
        costBasisCents: 1274000, // R$ 12.740,00
        currentPriceCents: 942, // R$ 9,42 -> R$ 13.188,00 (8,88%)
        pvp: 0.98, // Elegível (<= 1,00)
        lastDividendPerShareCents: 10, // R$ 0,10 isento
        lastDividendDataCom: `${ym}-02`,
        lastValuationTimestamp: nowIso,
        provenance: {
          source: 'MANUAL',
          retrievalTimestamp: nowIso,
          valuationTimestamp: nowIso,
          isStale: false,
          isManual: true,
        },
      },
      {
        id: 'inv_rf',
        ticker: 'RF',
        name: 'Tesouro Direto / CDBs Longo Prazo',
        assetClass: 'RENDA_FIXA',
        macroBlock: 'renda_fixa',
        currency: 'BRL',
        broker: 'XP Investimentos',
        quantity: 1,
        costBasisCents: 1920000, // R$ 19.200,00
        currentPriceCents: 2080000, // Saldo R$ 20.800,00 (14,01% -> déficit -5,99 p.p. em Selic > 12%)
        pvp: null,
        lastDividendPerShareCents: 0,
        lastValuationTimestamp: nowIso,
        provenance: {
          source: 'MANUAL',
          retrievalTimestamp: nowIso,
          valuationTimestamp: nowIso,
          isStale: false,
          isManual: true,
          notes: 'Tesouro IPCA+ / Selic e CDBs de longo prazo (isolado da Reserva de Emergência)',
        },
        fixedIncomeMetadata: {
          indexer: 'IPCA',
          ratePct: 6.5,
          maturityDate: '2035-05-15',
          liquidity: 'AT_MATURITY',
        },
      },
    ],

    investmentEngine: {
      selicAnnualPct: 14.25,
      selicSource: 'MANUAL',
      selicUpdatedAt: nowIso,
      sheetsCsvUrl: '',
      lastMarketSyncAt: nowIso,
      lastMarketSyncError: null,
      maxAssetsPerMonth: 2,
      sweepRemainderToRf: false,
    },

    monthlyDividends: [
      {
        id: 'div_seed_divd11',
        ticker: 'DIVD11',
        monthYear: ym,
        dataCom: `${ym}-02`,
        sharesAtDataCom: 330,
        grossPerShareCents: 84,
        grossTotalCents: 27720, // R$ 277,20 bruto
        irWithheldCents: 4158, // 15% IR retido na fonte
        netTotalCents: 23562, // R$ 235,62 líquido
      },
      {
        id: 'div_seed_mxrf11',
        ticker: 'MXRF11',
        monthYear: ym,
        dataCom: `${ym}-01`,
        sharesAtDataCom: 1950,
        grossPerShareCents: 10,
        grossTotalCents: 19500,
        irWithheldCents: 0,
        netTotalCents: 19500,
      },
      {
        id: 'div_seed_btlg11',
        ticker: 'BTLG11',
        monthYear: ym,
        dataCom: `${ym}-02`,
        sharesAtDataCom: 135,
        grossPerShareCents: 78,
        grossTotalCents: 10530,
        irWithheldCents: 0,
        netTotalCents: 10530,
      },
      {
        id: 'div_seed_snel11',
        ticker: 'SNEL11',
        monthYear: ym,
        dataCom: `${ym}-02`,
        sharesAtDataCom: 1400,
        grossPerShareCents: 10,
        grossTotalCents: 14000,
        irWithheldCents: 0,
        netTotalCents: 14000,
      },
    ],

    investmentSales: [],

    budgets: [
      {
        id: 'bg_01',
        category: 'Alimentação',
        monthlyLimitCents: 250000,
        monthYear: ym,
      },
      {
        id: 'bg_02',
        category: 'Transporte',
        monthlyLimitCents: 120000,
        monthYear: ym,
      },
      {
        id: 'bg_03',
        category: 'Moradia & Consultório',
        monthlyLimitCents: 450000,
        monthYear: ym,
      },
      {
        id: 'bg_04',
        category: 'Lazer & Cultura',
        monthlyLimitCents: 150000,
        monthYear: ym,
      },
    ],

    // Reserva de Emergência & Cofrinhos (100% CDI) — ESTRITAMENTE SEGREGADOS da carteira de longo prazo
    goals: [
      {
        id: 'goal_01',
        name: 'Reserva de Emergência (100% CDI)',
        targetCents: 9000000,
        currentCents: 7940000,
        targetDate: '2027-06-30',
        category: 'Reserva de Emergência',
        color: '#52525B',
        yieldConfig: {
          type: 'CDI',
          ratePct: 100,
          lastUpdatedDate: `${ym}-01`,
        },
      },
      {
        id: 'goal_02',
        name: 'Cofrinho Congresso Médico (100% CDI)',
        targetCents: 2500000,
        currentCents: 1600000,
        targetDate: '2027-09-15',
        category: 'Cofrinho Curto Prazo',
        color: '#71717A',
        yieldConfig: {
          type: 'CDI',
          ratePct: 100,
          lastUpdatedDate: `${ym}-01`,
        },
      },
    ],

    googleSettings: {
      isConnected: false,
      connectedAccountEmail: null,
      grantedScopes: [
        'https://www.googleapis.com/auth/calendar.app.created',
        'https://www.googleapis.com/auth/calendar.events.readonly',
        'https://www.googleapis.com/auth/spreadsheets.readonly',
      ],
      lastSyncTimestamp: nowIso,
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
        lastImportTimestamp: nowIso,
        autoSyncValuations: true,
      },
      marketData: {
        preferredProvider: 'GOOGLE_SHEETS',
        autoRefreshIntervalMinutes: 30,
        lastRefreshTimestamp: nowIso,
      },
    },
    feedbackItems: [],
  };
}

export const INITIAL_SEED_DATA: AppState = buildInitialSeedData();

export class StorageService {
  static loadTheme(): 'dark' | 'light' {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  }

  static saveTheme(theme: 'dark' | 'light'): void {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors for UI preference
    }
  }

  static hasLegacyLocalPlaintext(): boolean {
    try {
      return Boolean(localStorage.getItem(STORAGE_KEY));
    } catch {
      return false;
    }
  }

  static loadLegacyLocalPlaintext(): AppState | null {
    try {
      const serialized = localStorage.getItem(STORAGE_KEY);
      if (!serialized) return null;
      const parsed = JSON.parse(serialized) as Partial<AppState>;
      return this.hydrateState(parsed);
    } catch {
      return null;
    }
  }

  static purgeLegacyLocalPlaintext(): void {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem('aureum_state_v3');
      localStorage.removeItem('aureum_state_v2');
      localStorage.removeItem('aureum_state_v1');
    } catch {
      // Ignore storage cleanup errors
    }
  }

  static hydrateState(parsed: Partial<AppState>): AppState {
    const defaults = buildInitialSeedData();
    return {
      ...defaults,
      ...parsed,
      userProfile: parsed.userProfile || defaults.userProfile,
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      creditCards: Array.isArray(parsed.creditCards) ? parsed.creditCards : [],
      calendarEvents: Array.isArray(parsed.calendarEvents) ? parsed.calendarEvents : [],
      receivables: Array.isArray(parsed.receivables) ? parsed.receivables : [],
      investments:
        Array.isArray(parsed.investments) && parsed.investments.length > 0
          ? parsed.investments
          : defaults.investments.map((a) => ({
              ...a,
              quantity: a.ticker === 'RF' ? 1 : 0,
              costBasisCents: 0,
              currentPriceCents: a.ticker === 'RF' ? 0 : a.currentPriceCents,
              lastDividendPerShareCents: 0,
            })),
      investmentEngine: {
        ...defaults.investmentEngine,
        ...(parsed.investmentEngine || {}),
      },
      monthlyDividends: Array.isArray(parsed.monthlyDividends) ? parsed.monthlyDividends : [],
      investmentSales: Array.isArray(parsed.investmentSales) ? parsed.investmentSales : [],
      budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      googleSettings: parsed.googleSettings
        ? { ...defaults.googleSettings, ...parsed.googleSettings }
        : defaults.googleSettings,
      feedbackItems: Array.isArray(parsed.feedbackItems) ? parsed.feedbackItems : [],
    };
  }

  static buildDemoState(): AppState {
    return buildInitialSeedData();
  }

  static buildEmptyPersonalState(): AppState {
    const defaults = buildInitialSeedData();
    return {
      userProfile: defaults.userProfile,
      accounts: [],
      transactions: [],
      creditCards: [],
      calendarEvents: [],
      receivables: [],
      investments: defaults.investments.map((a) => ({
        ...a,
        quantity: a.ticker === 'RF' ? 1 : 0,
        costBasisCents: 0,
        currentPriceCents: a.ticker === 'RF' ? 0 : a.currentPriceCents,
        lastDividendPerShareCents: 0,
      })),
      investmentEngine: defaults.investmentEngine,
      monthlyDividends: [],
      investmentSales: [],
      budgets: [],
      goals: [],
      googleSettings: {
        ...defaults.googleSettings,
        isConnected: false,
        connectedAccountEmail: null,
        lastSyncTimestamp: null,
      },
      feedbackItems: [],
    };
  }

  static exportJSON(state: AppState): string {
    return JSON.stringify(state, null, 2);
  }

  static parseImportedJSON(jsonString: string): AppState {
    const parsed = JSON.parse(jsonString) as Partial<AppState>;
    if (!parsed || !Array.isArray(parsed.accounts) || !Array.isArray(parsed.transactions)) {
      throw new Error('Arquivo de backup inválido para Aureum.');
    }
    return this.hydrateState(parsed);
  }
}
