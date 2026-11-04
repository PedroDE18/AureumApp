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
 * Derives current balances for accounts from initial balance + posted transactions.
 * Returns map of accountId -> balance in cents.
 */
export function calculateAccountBalances(
  accounts: FinancialAccount[],
  transactions: Transaction[]
): Record<string, number> {
  const balances: Record<string, number> = {};

  for (const acc of accounts) {
    balances[acc.id] = acc.initialBalanceCents;
  }

  for (const tx of transactions) {
    if (tx.status === 'VOIDED') continue;

    const amount = tx.amountCents;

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

      case 'CARD_PURCHASE':
        if (balances[tx.accountId] !== undefined) {
          balances[tx.accountId] -= amount;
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
        if (balances[tx.accountId] !== undefined) {
          balances[tx.accountId] += amount;
        }
        break;
    }
  }

  return balances;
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
  investments: InvestmentAsset[]
): NetWorthSummary {
  const balances = calculateAccountBalances(accounts, transactions);

  let liquidAssetsCents = 0;
  let totalLiabilitiesCents = 0;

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

export function generateInstallmentSchedule(
  totalAmountCents: number,
  installmentCount: number,
  firstDate: string,
  card: CreditCard
): { installmentNumber: number; date: string; amountCents: number }[] {
  const result: { installmentNumber: number; date: string; amountCents: number }[] = [];
  const baseCents = Math.floor(totalAmountCents / installmentCount);
  const remainder = totalAmountCents % installmentCount;

  const [yearStr, monthStr] = firstDate.split('-');
  let currentYear = parseInt(yearStr, 10);
  let currentMonth = parseInt(monthStr, 10);

  for (let i = 1; i <= installmentCount; i++) {
    const amount = i === 1 ? baseCents + remainder : baseCents;
    const day = Math.min(card.dueDay, 28);
    const dateFormatted = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

    result.push({
      installmentNumber: i,
      date: dateFormatted,
      amountCents: amount,
    });

    currentMonth++;
    if (currentMonth > 12) {
      currentMonth = 1;
      currentYear++;
    }
  }

  return result;
}
