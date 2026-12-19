/**
 * Aureum — Financial Domain Calculations
 * Pure deterministic functions adhering to AGENTS.md & SKILLS.md
 * All calculations use integer cents (minor units).
 */

import {
  FinancialAccount,
  Transaction,
  InvestmentAsset,
  CreditCard,
  AssetClass,
  AccountOwnership,
  SavingsGoal,
} from '../types';

/**
 * Format cents to currency string according to BRL / pt-BR conventions
 */
export function formatCurrency(
  cents: number,
  currency: string = 'BRL',
  includeSymbol: boolean = true
): string {
  const value = cents / 100;
  const formatted = new Intl.NumberFormat('pt-BR', {
    style: includeSymbol ? 'currency' : 'decimal',
    currency: currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  return formatted;
}

/**
 * Parse a Brazilian formatted or standard numeric currency string into integer cents
 */
export function parseCurrencyToCents(input: string): number {
  if (!input) return 0;
  let cleaned = input.replace(/[R$\s]/g, '').trim();
  
  if (cleaned.includes(',')) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  }
  
  const num = parseFloat(cleaned);
  if (isNaN(num)) return 0;
  return Math.round(num * 100);
}

/**
 * Returns true if the transaction represents a credit-card expense
 * (either unified EXPENSE with paymentMethod === 'CREDIT_CARD' or legacy CARD_PURCHASE).
 */
export function isCreditCardExpense(tx: Transaction): boolean {
  return (
    tx.type === 'CARD_PURCHASE' ||
    (tx.type === 'EXPENSE' && tx.paymentMethod === 'CREDIT_CARD')
  );
}

/**
 * Returns the user's primary/default non-credit-card account (or first active bank account).
 */
export function getDefaultAccount(accounts: FinancialAccount[]): FinancialAccount | undefined {
  const bankAccounts = accounts.filter((a) => a.type !== 'CREDIT_CARD');
  return bankAccounts.find((a) => a.isDefault) || bankAccounts[0];
}

/**
 * Sorts bank accounts so the default account always appears first.
 */
export function sortAccountsWithDefaultFirst(accounts: FinancialAccount[]): FinancialAccount[] {
  return [...accounts].sort((a, b) => {
    if (a.isDefault && !b.isDefault) return -1;
    if (!a.isDefault && b.isDefault) return 1;
    return 0;
  });
}

/**
 * Derives current balances for accounts from initial balance + posted transactions.
 * Credit-card expenses do NOT prematurely drain checking/cash accounts; they accumulate
 * as credit-card liabilities until settled via CARD_PAYMENT.
 * Returns map of accountId -> balance in cents.
 */
export function calculateAccountBalances(
  accounts: FinancialAccount[],
  transactions: Transaction[]
): Record<string, number> {
  const balances: Record<string, number> = {};
  const accountTypeMap = new Map<string, FinancialAccount['type']>();

  for (const acc of accounts) {
    balances[acc.id] = acc.initialBalanceCents;
    accountTypeMap.set(acc.id, acc.type);
  }

  for (const tx of transactions) {
    if (tx.status === 'VOIDED') continue;

    const amount = tx.amountCents;
    const accType = accountTypeMap.get(tx.accountId);

    if (isCreditCardExpense(tx)) {
      // Only deduct directly if booked onto a dedicated CREDIT_CARD liability account.
      // Checking/savings accounts are NOT debited until the card bill (CARD_PAYMENT) is paid.
      if (accType === 'CREDIT_CARD' && balances[tx.accountId] !== undefined) {
        balances[tx.accountId] -= amount;
      }
      continue;
    }

    switch (tx.type) {
      case 'INCOME':
      case 'DIVIDEND':
      case 'INVESTMENT_WITHDRAWAL':
        if (balances[tx.accountId] !== undefined) {
          balances[tx.accountId] += amount;
        }
        break;

      case 'EXPENSE':
      case 'FEE':
      case 'INVESTMENT_CONTRIBUTION':
        if (balances[tx.accountId] !== undefined) {
          balances[tx.accountId] -= amount;
        }
        break;

      case 'TRANSFER':
        if (balances[tx.accountId] !== undefined) {
          balances[tx.accountId] -= amount;
        }
        if (tx.targetAccountId && balances[tx.targetAccountId] !== undefined) {
          balances[tx.targetAccountId] += amount;
        }
        break;

      case 'CARD_PAYMENT':
        if (balances[tx.accountId] !== undefined) {
          balances[tx.accountId] -= amount;
        }
        if (tx.targetAccountId && balances[tx.targetAccountId] !== undefined) {
          balances[tx.targetAccountId] += amount;
        }
        break;

      case 'REFUND':
        // Credit card refunds reduce card liability rather than inflating checking cash
        if (tx.paymentMethod === 'CREDIT_CARD' && accType !== 'CREDIT_CARD') {
          break;
        }
        if (balances[tx.accountId] !== undefined) {
          balances[tx.accountId] += amount;
        }
        break;
    }
  }

  return balances;
}

export interface CreditCardLiabilitySummary {
  /** Total open credit card debt across all cards + unassigned credit card expenses */
  totalCardLiabilityCents: number;
  /** Open balance per CreditCard.id (>= 0 cents) */
  byCardId: Record<string, number>;
  /** Credit-card liability NOT booked onto a CREDIT_CARD-type FinancialAccount (to avoid double counting) */
  unbookedCardLiabilityCents: number;
  /** Credit-card expenses with no creditCardId and not on a CREDIT_CARD account */
  unassignedCardLiabilityCents: number;
}

/**
 * Deterministic calculation of open credit card liabilities (faturas em aberto).
 * Supports both modern unified EXPENSE(paymentMethod='CREDIT_CARD') and legacy CARD_PURCHASE,
 * with or without dedicated CREDIT_CARD ledger accounts, guaranteeing zero double-counting.
 */
export function calculateCreditCardLiabilities(
  accounts: FinancialAccount[],
  creditCards: CreditCard[],
  transactions: Transaction[]
): CreditCardLiabilitySummary {
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const rawByCard: Record<string, number> = {};
  const unbookedByBucket: Record<string, number> = {};

  for (const card of creditCards) {
    rawByCard[card.id] = 0;
  }

  // Include initial negative balance of legacy CREDIT_CARD accounts if linked to a card by name/institution
  const findCardForLegacyAccount = (acc: FinancialAccount): CreditCard | undefined =>
    creditCards.find(
      (c) =>
        c.name.toLowerCase() === acc.name.toLowerCase() ||
        (c.institution.toLowerCase() === acc.institution.toLowerCase() &&
          accountMap.get(c.linkedAccountId)?.ownership === acc.ownership)
    );

  const cardMap = new Map(creditCards.map((c) => [c.id, c]));

  for (const tx of transactions) {
    if (tx.status === 'VOIDED') continue;
    const acc = accountMap.get(tx.accountId);
    const isLegacyCardAcc = acc?.type === 'CREDIT_CARD';

    const resolvedCardId =
      tx.creditCardId ||
      (isLegacyCardAcc && acc ? findCardForLegacyAccount(acc)?.id : undefined);
    const resolvedCard = resolvedCardId ? cardMap.get(resolvedCardId) : undefined;

    if (isCreditCardExpense(tx)) {
      // Skip charges belonging to statements manually marked PAID (or replaced by an installment plan)
      if (resolvedCard?.statementStatuses) {
        const stMonth = getEffectiveStatementMonth(tx, resolvedCard);
        const stStatus = resolvedCard.statementStatuses[stMonth]?.status;
        if (stStatus === 'PAID') continue;
        if (stStatus === 'INSTALLMENT' && !tx.installmentId?.startsWith('tx_cc_instbill_')) continue;
      }
      if (resolvedCardId) {
        rawByCard[resolvedCardId] = (rawByCard[resolvedCardId] ?? 0) + tx.amountCents;
      }
      if (!isLegacyCardAcc) {
        const bucket = resolvedCardId || '__unassigned__';
        unbookedByBucket[bucket] = (unbookedByBucket[bucket] ?? 0) + tx.amountCents;
      }
    } else if (tx.type === 'CARD_PAYMENT') {
      const targetAcc = tx.targetAccountId ? accountMap.get(tx.targetAccountId) : undefined;
      const targetIsLegacyCardAcc = targetAcc?.type === 'CREDIT_CARD';
      const paymentCardId =
        tx.creditCardId ||
        (targetIsLegacyCardAcc && targetAcc ? findCardForLegacyAccount(targetAcc)?.id : undefined);
      const paymentCard = paymentCardId ? cardMap.get(paymentCardId) : undefined;
      // If the referenced statement is already marked PAID, do not double-subtract its payment
      if (paymentCard?.statementStatuses) {
        const stMonth = getEffectiveStatementMonth(tx, paymentCard);
        if (paymentCard.statementStatuses[stMonth]?.status === 'PAID') continue;
      }

      if (paymentCardId) {
        rawByCard[paymentCardId] = (rawByCard[paymentCardId] ?? 0) - tx.amountCents;
      }
      if (!targetIsLegacyCardAcc) {
        const bucket = paymentCardId || '__unassigned__';
        unbookedByBucket[bucket] = (unbookedByBucket[bucket] ?? 0) - tx.amountCents;
      }
    } else if (tx.type === 'REFUND' && (tx.paymentMethod === 'CREDIT_CARD' || isLegacyCardAcc)) {
      if (resolvedCardId) {
        rawByCard[resolvedCardId] = (rawByCard[resolvedCardId] ?? 0) - tx.amountCents;
      }
      if (!isLegacyCardAcc) {
        const bucket = resolvedCardId || '__unassigned__';
        unbookedByBucket[bucket] = (unbookedByBucket[bucket] ?? 0) - tx.amountCents;
      }
    }
  }

  const byCardId: Record<string, number> = {};
  let totalFromCards = 0;
  for (const [cardId, netCents] of Object.entries(rawByCard)) {
    const clamped = Math.max(0, netCents);
    byCardId[cardId] = clamped;
    totalFromCards += clamped;
  }

  let unbookedCardLiabilityCents = 0;
  let unassignedCardLiabilityCents = 0;
  for (const [bucket, netCents] of Object.entries(unbookedByBucket)) {
    const clamped = Math.max(0, netCents);
    unbookedCardLiabilityCents += clamped;
    if (bucket === '__unassigned__') {
      unassignedCardLiabilityCents = clamped;
    }
  }

  return {
    totalCardLiabilityCents: totalFromCards + unassignedCardLiabilityCents,
    byCardId,
    unbookedCardLiabilityCents,
    unassignedCardLiabilityCents,
  };
}

export interface CashFlowReport {
  inflowCents: number;
  outflowCents: number;
  netCents: number;
  savingsRatePct: number;
  transfersExcludedCents: number;
  cardPaymentsExcludedCents: number;
}

export function calculateCashFlow(
  transactions: Transaction[],
  startDate?: string,
  endDate?: string
): CashFlowReport {
  let inflowCents = 0;
  let outflowCents = 0;
  let transfersExcludedCents = 0;
  let cardPaymentsExcludedCents = 0;
  let refundsCents = 0;

  for (const tx of transactions) {
    if (tx.status === 'VOIDED') continue;

    if (startDate && tx.date < startDate) continue;
    if (endDate && tx.date > endDate) continue;

    switch (tx.type) {
      case 'INCOME':
      case 'DIVIDEND':
        inflowCents += tx.amountCents;
        break;

      case 'EXPENSE':
      case 'FEE':
      case 'CARD_PURCHASE':
        outflowCents += tx.amountCents;
        break;

      case 'REFUND':
        refundsCents += tx.amountCents;
        break;

      case 'TRANSFER':
        transfersExcludedCents += tx.amountCents;
        break;

      case 'CARD_PAYMENT':
        cardPaymentsExcludedCents += tx.amountCents;
        break;

      case 'INVESTMENT_CONTRIBUTION':
      case 'INVESTMENT_WITHDRAWAL':
        break;
    }
  }

  outflowCents = Math.max(0, outflowCents - refundsCents);
  const netCents = inflowCents - outflowCents;

  const savingsRatePct =
    inflowCents > 0
      ? Math.max(-100, Math.min(100, Math.round(((inflowCents - outflowCents) / inflowCents) * 100)))
      : 0;

  return {
    inflowCents,
    outflowCents,
    netCents,
    savingsRatePct,
    transfersExcludedCents,
    cardPaymentsExcludedCents,
  };
}

export interface NetWorthSummary {
  liquidAssetsCents: number;
  investmentAssetsCents: number;
  totalAssetsCents: number;
  totalLiabilitiesCents: number;
  netWorthCents: number;
}

export function calculateNetWorth(
  accounts: FinancialAccount[],
  transactions: Transaction[],
  investments: InvestmentAsset[],
  creditCards: CreditCard[] = []
): NetWorthSummary {
  const balances = calculateAccountBalances(accounts, transactions);
  const cardLiabilities = calculateCreditCardLiabilities(accounts, creditCards, transactions);

  let liquidAssetsCents = 0;
  let totalLiabilitiesCents = cardLiabilities.unbookedCardLiabilityCents;

  for (const acc of accounts) {
    const bal = balances[acc.id] ?? 0;
    if (acc.type === 'CREDIT_CARD') {
      if (bal < 0) {
        totalLiabilitiesCents += Math.abs(bal);
      } else {
        liquidAssetsCents += bal;
      }
    } else {
      if (bal >= 0) {
        liquidAssetsCents += bal;
      } else {
        totalLiabilitiesCents += Math.abs(bal);
      }
    }
  }

  let investmentAssetsCents = 0;
  for (const asset of investments) {
    const assetValuation = Math.round(asset.quantity * asset.currentPriceCents);
    investmentAssetsCents += assetValuation;
  }

  const totalAssetsCents = liquidAssetsCents + investmentAssetsCents;
  const netWorthCents = totalAssetsCents - totalLiabilitiesCents;

  return {
    liquidAssetsCents,
    investmentAssetsCents,
    totalAssetsCents,
    totalLiabilitiesCents,
    netWorthCents,
  };
}

/**
 * Dinheiro em Conta (Cash & Accounts) breakdown:
 * Segregates liquid balances by ownership (Pessoa Física vs Pessoa Jurídica)
 * and calculates CDI yields.
 */
export interface CashAccountsSummary {
  totalCashCents: number;
  totalPFCashCents: number;
  totalPJCashCents: number;
  totalAccruedYieldCents: number;
  accountsWithBalances: {
    account: FinancialAccount;
    currentBalanceCents: number;
    yieldEstimateAnnualCents: number;
  }[];
}

export function calculateCashAccountsSummary(
  accounts: FinancialAccount[],
  transactions: Transaction[]
): CashAccountsSummary {
  const balances = calculateAccountBalances(accounts, transactions);

  let totalCashCents = 0;
  let totalPFCashCents = 0;
  let totalPJCashCents = 0;
  let totalAccruedYieldCents = 0;

  const accountsWithBalances = accounts
    .filter((a) => a.type !== 'CREDIT_CARD')
    .map((account) => {
      const currentBalanceCents = balances[account.id] ?? 0;
      if (currentBalanceCents > 0) {
        totalCashCents += currentBalanceCents;
        if (account.ownership === 'PJ') {
          totalPJCashCents += currentBalanceCents;
        } else {
          totalPFCashCents += currentBalanceCents;
        }
      }

      const accrued = account.yieldConfig?.accruedYieldCents ?? 0;
      totalAccruedYieldCents += accrued;

      // Estimate annual yield based on CDI/benchmark rate
      const annualRate = (account.yieldConfig?.benchmarkAnnualPct ?? 10.75) * ((account.yieldConfig?.ratePct ?? 100) / 100);
      const yieldEstimateAnnualCents = Math.round(currentBalanceCents * (annualRate / 100));

      return {
        account,
        currentBalanceCents,
        yieldEstimateAnnualCents,
      };
    });

  return {
    totalCashCents,
    totalPFCashCents,
    totalPJCashCents,
    totalAccruedYieldCents,
    accountsWithBalances,
  };
}

/**
 * Detailed Cash Inflows and Outflows Breakdown
 * Categorizes and sorts all sources of income and categories of expenditure.
 */
export interface FlowCategoryBreakdown {
  name: string;
  totalCents: number;
  percentage: number;
  transactionCount: number;
}

export interface FlowAnalysisReport {
  totalInflowCents: number;
  totalOutflowCents: number;
  netCents: number;
  inflowsBySource: FlowCategoryBreakdown[];
  outflowsByCategory: FlowCategoryBreakdown[];
}

export function calculateFlowAnalysis(
  transactions: Transaction[],
  startDate?: string,
  endDate?: string
): FlowAnalysisReport {
  const inflowSources: Record<string, { totalCents: number; count: number }> = {};
  const outflowCategories: Record<string, { totalCents: number; count: number }> = {};

  let totalInflowCents = 0;
  let totalOutflowCents = 0;

  for (const tx of transactions) {
    if (tx.status === 'VOIDED') continue;
    if (startDate && tx.date < startDate) continue;
    if (endDate && tx.date > endDate) continue;

    if (tx.type === 'INCOME' || tx.type === 'DIVIDEND') {
      const source = tx.merchantOrSource || tx.category || 'Outras Receitas';
      if (!inflowSources[source]) inflowSources[source] = { totalCents: 0, count: 0 };
      inflowSources[source].totalCents += tx.amountCents;
      inflowSources[source].count += 1;
      totalInflowCents += tx.amountCents;
    } else if (tx.type === 'EXPENSE' || tx.type === 'CARD_PURCHASE' || tx.type === 'FEE') {
      const cat = tx.category || 'Não Classificado';
      if (!outflowCategories[cat]) outflowCategories[cat] = { totalCents: 0, count: 0 };
      outflowCategories[cat].totalCents += tx.amountCents;
      outflowCategories[cat].count += 1;
      totalOutflowCents += tx.amountCents;
    }
  }

  const inflowsBySource: FlowCategoryBreakdown[] = Object.entries(inflowSources)
    .map(([name, data]) => ({
      name,
      totalCents: data.totalCents,
      percentage: totalInflowCents > 0 ? Number(((data.totalCents / totalInflowCents) * 100).toFixed(1)) : 0,
      transactionCount: data.count,
    }))
    .sort((a, b) => b.totalCents - a.totalCents);

  const outflowsByCategory: FlowCategoryBreakdown[] = Object.entries(outflowCategories)
    .map(([name, data]) => ({
      name,
      totalCents: data.totalCents,
      percentage: totalOutflowCents > 0 ? Number(((data.totalCents / totalOutflowCents) * 100).toFixed(1)) : 0,
      transactionCount: data.count,
    }))
    .sort((a, b) => b.totalCents - a.totalCents);

  return {
    totalInflowCents,
    totalOutflowCents,
    netCents: totalInflowCents - totalOutflowCents,
    inflowsBySource,
    outflowsByCategory,
  };
}

export interface AllocationSegment {
  assetClass: AssetClass;
  label: string;
  color: string;
  gradient: string;
  totalValueCents: number;
  percentage: number;
  assetCount: number;
}

export const ASSET_CLASS_META: Record<
  AssetClass,
  { label: string; color: string; gradient: string }
> = {
  RENDA_FIXA: {
    label: 'Renda Fixa',
    color: '#8B5CF6',
    gradient: 'from-violet-600 to-indigo-600',
  },
  ACOES_B3: {
    label: 'Ações Brasil (B3)',
    color: '#06B6D4',
    gradient: 'from-cyan-500 to-blue-600',
  },
  FIIS: {
    label: 'Fundos Imobiliários',
    color: '#10B981',
    gradient: 'from-emerald-500 to-teal-600',
  },
  INTERNACIONAL: {
    label: 'Internacional & ETFs',
    color: '#F59E0B',
    gradient: 'from-amber-500 to-orange-600',
  },
  CRIPTO: {
    label: 'Criptoativos',
    color: '#EC4899',
    gradient: 'from-pink-500 to-rose-600',
  },
  CAIXA: {
    label: 'Caixa & Reserva',
    color: '#64748B',
    gradient: 'from-slate-500 to-slate-700',
  },
};

export function calculatePortfolioAllocation(
  investments: InvestmentAsset[]
): {
  segments: AllocationSegment[];
  totalPortfolioValueCents: number;
  totalCostBasisCents: number;
  totalUnrealizedGainCents: number;
  totalReturnPct: number;
} {
  const classTotals: Record<AssetClass, { value: number; count: number }> = {
    RENDA_FIXA: { value: 0, count: 0 },
    ACOES_B3: { value: 0, count: 0 },
    FIIS: { value: 0, count: 0 },
    INTERNACIONAL: { value: 0, count: 0 },
    CRIPTO: { value: 0, count: 0 },
    CAIXA: { value: 0, count: 0 },
  };

  let totalPortfolioValueCents = 0;
  let totalCostBasisCents = 0;

  for (const asset of investments) {
    const valuation = Math.round(asset.quantity * asset.currentPriceCents);
    classTotals[asset.assetClass].value += valuation;
    classTotals[asset.assetClass].count += 1;
    totalPortfolioValueCents += valuation;
    totalCostBasisCents += asset.costBasisCents;
  }

  const segments: AllocationSegment[] = [];

  for (const [key, meta] of Object.entries(ASSET_CLASS_META)) {
    const assetClass = key as AssetClass;
    const { value, count } = classTotals[assetClass];
    const percentage =
      totalPortfolioValueCents > 0
        ? Number(((value / totalPortfolioValueCents) * 100).toFixed(1))
        : 0;

    segments.push({
      assetClass,
      label: meta.label,
      color: meta.color,
      gradient: meta.gradient,
      totalValueCents: value,
      percentage,
      assetCount: count,
    });
  }

  segments.sort((a, b) => b.totalValueCents - a.totalValueCents);

  const totalUnrealizedGainCents = totalPortfolioValueCents - totalCostBasisCents;
  const totalReturnPct =
    totalCostBasisCents > 0
      ? Number(((totalUnrealizedGainCents / totalCostBasisCents) * 100).toFixed(2))
      : 0;

  return {
    segments,
    totalPortfolioValueCents,
    totalCostBasisCents,
    totalUnrealizedGainCents,
    totalReturnPct,
  };
}

/**
 * Determines which billing statement month (YYYY-MM, named by its due month) a card purchase belongs to.
 * Example (Itaú closes day 27, due day 5 of the NEXT month):
 * - Sep 15 -> closes Sep 27 -> due Oct 5 -> "2026-10"
 * - Sep 28 -> closes Oct 27 -> due Nov 5 -> "2026-11"
 */
export function getStatementMonthForDate(
  dateIso: string,
  card: Pick<CreditCard, 'closingDay'> & Partial<Pick<CreditCard, 'dueDay'>>
): string {
  const [yStr, mStr, dStr] = dateIso.split('-');
  let year = parseInt(yStr, 10);
  let month = parseInt(mStr, 10);
  const day = parseInt(dStr || '1', 10);
  let offset = day > card.closingDay ? 1 : 0;
  // When dueDay < closingDay (e.g., closes 27, due 5), the due date is in the month after closing
  if (card.dueDay !== undefined && card.dueDay < card.closingDay) {
    offset += 1;
  }
  month += offset;
  while (month > 12) {
    month -= 12;
    year += 1;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function generateInstallmentSchedule(
  totalAmountCents: number,
  installmentCount: number,
  firstDate: string,
  card: CreditCard,
  monthlyInterestRatePct = 0,
  overrideFirstBillingMonth?: string
): { installmentNumber: number; date: string; amountCents: number; billingMonth: string }[] {
  const result: { installmentNumber: number; date: string; amountCents: number; billingMonth: string }[] = [];

  // Compute effective total using Tabela Price if interest rate > 0
  let effectiveTotalCents = totalAmountCents;
  if (monthlyInterestRatePct > 0 && installmentCount > 1) {
    const i = monthlyInterestRatePct / 100;
    const factor = Math.pow(1 + i, installmentCount);
    const pmtCents = Math.round((totalAmountCents * (i * factor)) / (factor - 1));
    effectiveTotalCents = pmtCents * installmentCount;
  }

  const baseCents = Math.floor(effectiveTotalCents / installmentCount);
  const remainder = effectiveTotalCents % installmentCount;

  const firstBillingMonth = overrideFirstBillingMonth || getStatementMonthForDate(firstDate, card);
  const [yearStr, monthStr] = firstBillingMonth.split('-');
  let currentYear = parseInt(yearStr, 10);
  let currentMonth = parseInt(monthStr, 10);

  for (let i = 1; i <= installmentCount; i++) {
    const amount = i === 1 ? baseCents + remainder : baseCents;
    const day = Math.min(card.dueDay, 28);
    const billingMonth = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
    const dateFormatted = `${billingMonth}-${String(day).padStart(2, '0')}`;

    result.push({
      installmentNumber: i,
      date: dateFormatted,
      amountCents: amount,
      billingMonth,
    });

    currentMonth++;
    if (currentMonth > 12) {
      currentMonth = 1;
      currentYear++;
    }
  }

  return result;
}

export interface CardStatementBreakdown {
  referenceMonth: string;
  currentBillCents: number;
  futureInstallmentsCents: number;
  totalRemainingCents: number;
}

/**
 * Single source of truth for which statement month (YYYY-MM) a transaction belongs to.
 * - CARD_PAYMENT, installments, and explicitly overridden transactions honor `tx.billingMonth`.
 * - Regular card purchases ALWAYS derive from `tx.date` + live `card.closingDay`/`card.dueDay`
 *   so stale saved `billingMonth` values from older versions never trap purchases in wrong months.
 */
export function getEffectiveStatementMonth(tx: Transaction, card: CreditCard): string {
  if (
    tx.billingMonth &&
    (tx.billingMonthManual || tx.installmentId || tx.type === 'CARD_PAYMENT')
  ) {
    return tx.billingMonth;
  }
  if (isCreditCardExpense(tx)) {
    return getStatementMonthForDate(tx.date, card);
  }
  return tx.billingMonth || tx.date.slice(0, 7);
}

/**
 * Splits a credit card's transactions into the referenced statement month vs future statements.
 * Payments strictly offset their OWN billingMonth so historical bill payments never wipe out
 * the current open statement. Respects manual per-month `statementStatuses` overrides.
 */
export function calculateCardStatementBreakdown(
  card: CreditCard,
  transactions: Transaction[],
  referenceMonth: string = getStatementMonthForDate(new Date().toISOString().slice(0, 10), card)
): CardStatementBreakdown {
  const byMonth = new Map<string, { charges: number; payments: number; installmentBillCharges: number }>();

  for (const tx of transactions) {
    if (tx.status === 'VOIDED') continue;
    if (tx.creditCardId !== card.id) continue;

    const txMonth = getEffectiveStatementMonth(tx, card);

    const cur = byMonth.get(txMonth) || { charges: 0, payments: 0, installmentBillCharges: 0 };
    if (isCreditCardExpense(tx)) {
      if (tx.installmentId?.startsWith('tx_cc_instbill_')) {
        cur.installmentBillCharges += tx.amountCents;
      } else {
        cur.charges += tx.amountCents;
      }
    } else if (tx.type === 'CARD_PAYMENT' || (tx.type === 'REFUND' && tx.paymentMethod === 'CREDIT_CARD')) {
      cur.payments += tx.amountCents;
    }
    byMonth.set(txMonth, cur);
  }

  let currentBillCents = 0;
  let futureInstallmentsCents = 0;

  for (const [ym, info] of byMonth.entries()) {
    const override = card.statementStatuses?.[ym]?.status;
    if (override === 'PAID') continue;
    // When a statement is marked INSTALLMENT, replace its original lump-sum charges
    // with the installment-plan slice belonging to this month (no double count!)
    const effectiveCharges =
      override === 'INSTALLMENT'
        ? info.installmentBillCharges
        : info.charges + info.installmentBillCharges;
    const remaining = Math.max(0, effectiveCharges - info.payments);
    if (ym === referenceMonth) {
      currentBillCents = remaining;
    } else if (ym > referenceMonth) {
      futureInstallmentsCents += remaining;
    }
  }

  return {
    referenceMonth,
    currentBillCents,
    futureInstallmentsCents,
    totalRemainingCents: currentBillCents + futureInstallmentsCents,
  };
}

export interface GoalYieldProjection {
  hasYield: boolean;
  effectiveAnnualRatePct: number;
  estimatedMonthlyCents: number;
  estimatedAnnualCents: number;
  accruedSinceUpdateCents: number;
  projectedBalanceCents: number;
  daysElapsed: number;
  summaryLabel: string;
}

/**
 * Pure deterministic calculation of expected & accrued yield for a SavingsGoal.
 * Uses Brazilian convention CDI ≈ max(0, Selic - 0.10 p.p.) and integer cents output.
 */
export function calculateGoalYield(
  goal: SavingsGoal,
  selicAnnualPct: number = 14.25,
  referenceDateIso: string = new Date().toISOString().slice(0, 10)
): GoalYieldProjection {
  const cfg = goal.yieldConfig;
  if (!cfg || cfg.type === 'NONE' || cfg.ratePct <= 0) {
    return {
      hasYield: false,
      effectiveAnnualRatePct: 0,
      estimatedMonthlyCents: 0,
      estimatedAnnualCents: 0,
      accruedSinceUpdateCents: 0,
      projectedBalanceCents: goal.currentCents,
      daysElapsed: 0,
      summaryLabel: 'Sem rendimento',
    };
  }

  const cdiAnnualPct = Math.max(0, Number((selicAnnualPct - 0.1).toFixed(2)));
  let effectiveAnnualRatePct = 0;
  let ratePrefix = '';

  if (cfg.type === 'CDI') {
    effectiveAnnualRatePct = Number(((cdiAnnualPct * cfg.ratePct) / 100).toFixed(2));
    ratePrefix = `${cfg.ratePct.toLocaleString('pt-BR')}% do CDI`;
  } else if (cfg.type === 'SELIC') {
    effectiveAnnualRatePct = Number(((selicAnnualPct * cfg.ratePct) / 100).toFixed(2));
    ratePrefix = `${cfg.ratePct.toLocaleString('pt-BR')}% da Selic`;
  } else {
    effectiveAnnualRatePct = Number(cfg.ratePct.toFixed(2));
    ratePrefix = `Taxa fixa`;
  }

  const annualDecimal = effectiveAnnualRatePct / 100;
  const monthlyDecimal = Math.pow(1 + annualDecimal, 1 / 12) - 1;
  const estimatedMonthlyCents = Math.round(goal.currentCents * monthlyDecimal);
  const estimatedAnnualCents = Math.round(goal.currentCents * annualDecimal);

  let daysElapsed = 0;
  let accruedSinceUpdateCents = 0;
  if (cfg.lastUpdatedDate && /^\d{4}-\d{2}-\d{2}$/.test(cfg.lastUpdatedDate)) {
    const startMs = Date.parse(`${cfg.lastUpdatedDate}T00:00:00Z`);
    const refMs = Date.parse(`${referenceDateIso.slice(0, 10)}T00:00:00Z`);
    if (!isNaN(startMs) && !isNaN(refMs) && refMs > startMs) {
      daysElapsed = Math.floor((refMs - startMs) / (1000 * 60 * 60 * 24));
      if (daysElapsed > 0 && goal.currentCents > 0) {
        const periodFactor = Math.pow(1 + annualDecimal, daysElapsed / 365) - 1;
        accruedSinceUpdateCents = Math.round(goal.currentCents * periodFactor);
      }
    }
  }

  const annualStr = effectiveAnnualRatePct.toFixed(2).replace('.', ',');
  const summaryLabel =
    cfg.type === 'FIXED_ANNUAL'
      ? `${annualStr}% a.a.`
      : `${ratePrefix} (~${annualStr}% a.a.)`;

  return {
    hasYield: true,
    effectiveAnnualRatePct,
    estimatedMonthlyCents,
    estimatedAnnualCents,
    accruedSinceUpdateCents,
    projectedBalanceCents: goal.currentCents + accruedSinceUpdateCents,
    daysElapsed,
    summaryLabel,
  };
}
