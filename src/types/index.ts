/**
 * Aureum — Stoic Personal Financial Management
 * Domain Type Definitions
 */

export type Currency = 'BRL' | 'USD' | 'EUR';

export type AccountType =
  | 'CHECKING'
  | 'SAVINGS'
  | 'CASH'
  | 'CREDIT_CARD'
  | 'BROKERAGE'
  | 'OTHER';

export type AccountOwnership = 'PF' | 'PJ';

export type AccountYieldType = 'CDI' | 'SELIC' | 'SAVINGS' | 'NONE';

export interface FinancialAccount {
  id: string;
  name: string;
  institution: string;
  type: AccountType;
  ownership: AccountOwnership; // PF (Pessoa Física) ou PJ (Pessoa Jurídica)
  currency: Currency;
  initialBalanceCents: number; // in minor units (cents)
  color?: string;
  icon?: string;
  isActive: boolean;
  isDefault?: boolean;
  notes?: string;
  yieldConfig?: {
    type: AccountYieldType;
    ratePct: number; // e.g. 100 for 100% do CDI, 105 for 105% do CDI
    accruedYieldCents: number; // Rendimento acumulado no mês
    benchmarkAnnualPct?: number; // e.g. 10.75% a.a.
  };
}

export type TransactionType =
  | 'EXPENSE'
  | 'INCOME'
  | 'TRANSFER'
  | 'CARD_PURCHASE'
  | 'CARD_PAYMENT'
  | 'REFUND'
  | 'INVESTMENT_CONTRIBUTION'
  | 'INVESTMENT_WITHDRAWAL'
  | 'DIVIDEND'
  | 'FEE';

export type TransactionStatus = 'PENDING' | 'POSTED' | 'RECONCILED' | 'VOIDED';

export type PaymentMethod =
  | 'PIX'
  | 'CREDIT_CARD'
  | 'DEBIT_CARD'
  | 'BOLETO'
  | 'TRANSFER'
  | 'CASH'
  | 'OTHER';

export type PendingField = 'CATEGORY' | 'ACCOUNT' | 'DESCRIPTION' | 'DATE';

export interface Transaction {
  id: string;
  type: TransactionType;
  amountCents: number; // positive integer in minor units
  currency: Currency;
  date: string; // ISO date YYYY-MM-DD
  settlementDate?: string;
  description: string;
  category: string;
  subcategory?: string;
  accountId: string;
  targetAccountId?: string; // for TRANSFER or CARD_PAYMENT
  paymentMethod: PaymentMethod;
  merchantOrSource?: string;
  tags?: string[];
  status: TransactionStatus;
  notes?: string;
  creditCardId?: string;
  billingMonth?: string; // YYYY-MM statement month this purchase or payment belongs to
  billingMonthManual?: boolean; // true only when user explicitly overrides statement month
  interestRateMonthlyPct?: number; // monthly interest rate (% a.m.) for installments
  installmentId?: string;
  installmentNumber?: number;
  totalInstallments?: number;
  linkedTransactionId?: string; // for refunds, transfers, or card settlements
  receivableId?: string; // if created from medical/professional shift
  isIncomplete?: boolean; // Se foi adicionada com dados faltantes (pendência)
  pendingFields?: PendingField[];
  resolutionStatus?: 'UNRESOLVED' | 'RESOLVED' | 'MARKED_UNKNOWN';
}

export type StatementStatus = 'OPEN' | 'CLOSED' | 'PAID' | 'INSTALLMENT';

export interface StatementOverride {
  status: StatementStatus;
  note?: string; // e.g. "Parcelada em 6x de R$ 250,00"
}

export interface CreditCard {
  id: string;
  name: string;
  institution: string;
  creditLimitCents: number;
  closingDay: number; // day of month (e.g. 25)
  dueDay: number; // day of month (e.g. 5)
  linkedAccountId: string; // checking account for settlement
  currency: Currency;
  color: string;
  statementStatuses?: Record<string, StatementOverride>; // keyed by YYYY-MM
}

export interface InstallmentPlan {
  id: string;
  description: string;
  totalAmountCents: number;
  installmentCount: number;
  startDate: string;
  creditCardId: string;
  category: string;
  merchant: string;
}

export type CalendarEventType =
  | 'BILL_DUE'
  | 'EXPECTED_INCOME'
  | 'INCOME_RECEIVED'
  | 'CARD_CLOSING'
  | 'CARD_DUE'
  | 'INSTALLMENT'
  | 'SUBSCRIPTION'
  | 'PROFESSIONAL_SHIFT'
  | 'INVESTMENT_REMINDER'
  | 'CUSTOM_REMINDER';

export type CalendarEventStatus = 'EXPECTED' | 'COMPLETED' | 'OVERDUE' | 'CANCELLED';

export interface CalendarEvent {
  id: string;
  title: string;
  type: CalendarEventType;
  date: string; // YYYY-MM-DD
  time?: string;
  amountCents?: number;
  currency?: Currency;
  sourceOrPayee?: string;
  status: CalendarEventStatus;
  aureumRecordRef?: string;
  aureumRecordType?: 'TRANSACTION' | 'RECEIVABLE' | 'CREDIT_CARD' | 'INSTALLMENT';
  isSyncedToGoogle?: boolean;
  googleCalendarEventId?: string;
  googleCalendarId?: string;
  isMedicalShift?: boolean;
  shiftHours?: number;
  location?: string;
  notes?: string;
  privacyPreserving?: boolean;
}

export type ProfessionalIncomeType = 'PJ' | 'CLT' | 'COOPERATIVE' | 'AUTONOMOUS' | 'CONSULTATION';

export interface ProfessionalReceivable {
  id: string;
  source: string; // e.g. Hospital Albert Einstein, Unimed, Consultório
  incomeType: ProfessionalIncomeType;
  description: string;
  shiftDate?: string;
  expectedDate: string;
  grossAmountCents: number;
  deductionsCents: number;
  netExpectedCents: number;
  receivedAmountCents: number;
  status: 'EXPECTED' | 'PARTIAL' | 'RECEIVED' | 'DELAYED' | 'CANCELLED';
  notes?: string;
  calendarEventId?: string;
}

export type AssetClass =
  | 'RENDA_FIXA' // CDB, Tesouro, LCI/LCA
  | 'ACOES_B3' // Equities B3
  | 'FIIS' // Real Estate Funds
  | 'INTERNACIONAL' // US Equities, ETFs
  | 'CRIPTO' // Crypto
  | 'CAIXA'; // Liquidity / Emergency Fund

export type ValuationSource = 'BRAPI' | 'TWELVE_DATA' | 'GOOGLE_SHEETS' | 'MANUAL' | 'CSV_IMPORT';

export interface ValuationProvenance {
  source: ValuationSource;
  retrievalTimestamp: string;
  valuationTimestamp: string;
  isStale: boolean;
  isManual: boolean;
  notes?: string;
}

export type FixedPortfolioTicker = 'WRLD11' | 'DIVD11' | 'MXRF11' | 'BTLG11' | 'SNEL11' | 'RF';

export type MacroBlockId = 'acoes_global' | 'acoes_br' | 'fiis' | 'renda_fixa';

export interface InvestmentAsset {
  id: string;
  ticker: string; // WRLD11, DIVD11, MXRF11, BTLG11, SNEL11, RF
  name: string;
  assetClass: AssetClass;
  macroBlock?: MacroBlockId;
  currency: Currency;
  broker: string;
  quantity: number;
  costBasisCents: number; // total invested acquisition cost
  currentPriceCents: number; // price per unit in cents (for RF, quantity=1 and currentPriceCents=saldoCents)
  pvp?: number | null; // P/VP for FIIs (e.g. 0.98, 1.03)
  lastDividendPerShareCents?: number; // Provento bruto por cota do mês em centavos
  lastDividendDataCom?: string; // YYYY-MM-DD
  lastValuationTimestamp: string;
  provenance: ValuationProvenance;
  fixedIncomeMetadata?: {
    indexer: 'CDI' | 'IPCA' | 'PRE' | 'SELIC';
    ratePct: number; // e.g. 110% of CDI or 6.5% + IPCA
    maturityDate?: string;
    liquidity: 'DAILY' | 'AT_MATURITY';
  };
}

export interface MonthlyDividendRecord {
  id: string;
  ticker: FixedPortfolioTicker;
  monthYear: string; // YYYY-MM
  dataCom: string; // YYYY-MM-DD
  sharesAtDataCom: number;
  grossPerShareCents: number;
  grossTotalCents: number;
  irWithheldCents: number; // 15% automatic on DIVD11, 0 on FIIs
  netTotalCents: number;
}

export interface InvestmentSaleRecord {
  id: string;
  ticker: FixedPortfolioTicker;
  date: string; // YYYY-MM-DD
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
  directToFunnel: boolean; // "Direcionar 100% para o funil de aportes"
  notes?: string;
}

export interface InvestmentEngineSettings {
  selicAnnualPct: number; // e.g. 14.25
  selicSource: 'BCB' | 'MANUAL';
  selicUpdatedAt: string | null; // ISO timestamp
  sheetsCsvUrl: string;
  lastMarketSyncAt: string | null; // ISO timestamp
  lastMarketSyncError: string | null;
  maxAssetsPerMonth: 1 | 2 | 6;
  sweepRemainderToRf: boolean;
}

export type InvestmentOperationType =
  | 'BUY'
  | 'SELL'
  | 'DIVIDEND'
  | 'INTEREST'
  | 'CONTRIBUTION'
  | 'WITHDRAWAL';

export interface InvestmentOperation {
  id: string;
  assetId: string;
  type: InvestmentOperationType;
  date: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
  feesCents: number;
  notes?: string;
}

export interface Budget {
  id: string;
  category: string;
  monthlyLimitCents: number;
  monthYear: string; // YYYY-MM
}

export type GoalYieldType = 'NONE' | 'CDI' | 'SELIC' | 'FIXED_ANNUAL';

export interface GoalYieldConfig {
  type: GoalYieldType;
  /** For CDI/SELIC: % of benchmark (e.g. 100 for 100% CDI). For FIXED_ANNUAL: annual rate % (e.g. 12.5). */
  ratePct: number;
  /** Anchor date (YYYY-MM-DD) when the accumulated principal was last updated/capitalized */
  lastUpdatedDate?: string;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetCents: number;
  currentCents: number;
  targetDate: string;
  category: string;
  color: string;
  yieldConfig?: GoalYieldConfig;
}

export interface GoogleIntegrationSettings {
  isConnected: boolean;
  connectedAccountEmail: string | null;
  grantedScopes: string[];
  lastSyncTimestamp: string | null;
  lastSyncError: string | null;
  calendar: {
    selectedCalendarId: string;
    calendarName: string;
    syncAureumToGoogle: boolean;
    syncGoogleToAureum: boolean;
    privacyPreservingDescriptions: boolean;
    autoDetectShifts: boolean;
  };
  sheets: {
    spreadsheetId: string | null;
    spreadsheetName: string | null;
    lastImportTimestamp: string | null;
    autoSyncValuations: boolean;
  };
  marketData: {
    preferredProvider: ValuationSource;
    brapiApiKey?: string;
    twelveDataApiKey?: string;
    autoRefreshIntervalMinutes: number;
    lastRefreshTimestamp: string | null;
  };
}

export type ThemeMode = 'dark' | 'light';

export interface UserProfile {
  name: string;
  email: string;
  occupation: string;
  documentOrCRM: string;
  theme: ThemeMode;
  locale: string;
  timezone: string;
  currency: Currency;
}

export type FeedbackPriority = 'ALTA' | 'MEDIA' | 'BAIXA';
export type FeedbackStatus = 'ABERTO' | 'EM_ANDAMENTO' | 'RESOLVIDO';

export interface FrictionFeedbackItem {
  id: string;
  title: string;
  details: string;
  screen: string;
  priority: FeedbackPriority;
  status: FeedbackStatus;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

