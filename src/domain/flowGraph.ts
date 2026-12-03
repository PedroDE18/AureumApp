/**
 * Aureum — Split Cash-Flow & Investments Flow Graph Domain Engine
 * Pure deterministic transformations adhering to AGENTS.md invariants:
 * - Integer minor units (cents) only.
 * - Strict PJ / PF isolation (payment modalities never aggregated globally).
 * - Transfers between PJ and PF are excluded from income/expense and modeled as direct inter-account transfers.
 * - Dividends flow exclusively from Investimentos -> Conta PF (never far-left Income).
 * - Contributions flow exclusively from Conta PF -> Investimentos.
 */

import {
  FinancialAccount,
  Transaction,
  PaymentMethod,
  InvestmentAsset,
  AssetClass,
  ValuationSource,
} from '../types';
import { ASSET_CLASS_META } from './financial';

export interface FlowNode {
  id: string;
  label: string;
  amountCents: number;
  percentage: number;
  count: number;
}

export interface ModalityToExpenseLink {
  modalityId: string;
  modalityLabel: string;
  expenseId: string;
  expenseLabel: string;
  amountCents: number;
}

export interface SubgraphFlowData {
  ownership: 'PJ' | 'PF';
  accountLabel: string;
  incomes: FlowNode[];
  modalities: FlowNode[];
  expenses: FlowNode[];
  modalityExpenseLinks: ModalityToExpenseLink[];
  totalIncomeCents: number;
  totalExpenseCents: number;
  /** Total cash volume passing through this account (inflows + outflows + relevant transfers) for proportional sizing */
  accountVolumeCents: number;
}

export interface SplitCashFlowData {
  pj: SubgraphFlowData;
  pf: SubgraphFlowData;
  transfers: {
    pjToPfCents: number;
    pfToPjCents: number;
  };
  investments: {
    contributionsCents: number; // Conta PF -> Investimentos
    dividendsAndWithdrawalsCents: number; // Investimentos -> Conta PF
  };
}

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  PIX: 'PIX',
  CREDIT_CARD: 'Cartão Crédito',
  DEBIT_CARD: 'Cartão Débito',
  BOLETO: 'Boleto',
  TRANSFER: 'Transferência',
  CASH: 'Dinheiro Vivo',
  OTHER: 'Outros',
};

function resolveAccountOwnership(
  accountId: string,
  accountMap: Map<string, FinancialAccount>
): 'PJ' | 'PF' {
  const acc = accountMap.get(accountId);
  if (acc) return acc.ownership;
  return 'PF';
}

function buildSubgraph(
  ownership: 'PJ' | 'PF',
  incomesMap: Map<string, { amount: number; count: number }>,
  modalitiesMap: Map<PaymentMethod, { amount: number; count: number }>,
  expensesMap: Map<string, { amount: number; count: number }>,
  modExpLinksMap: Map<string, { modality: PaymentMethod; expense: string; amount: number }>,
  extraVolumeCents: number
): SubgraphFlowData {
  let totalIncomeCents = 0;
  incomesMap.forEach((v) => {
    totalIncomeCents += v.amount;
  });

  let totalExpenseCents = 0;
  expensesMap.forEach((v) => {
    totalExpenseCents += v.amount;
  });

  const incomes: FlowNode[] = Array.from(incomesMap.entries())
    .map(([label, data], idx) => ({
      id: `${ownership.toLowerCase()}_inc_${idx}`,
      label,
      amountCents: data.amount,
      percentage: totalIncomeCents > 0 ? Number(((data.amount / totalIncomeCents) * 100).toFixed(1)) : 0,
      count: data.count,
    }))
    .sort((a, b) => b.amountCents - a.amountCents);

  const modalities: FlowNode[] = Array.from(modalitiesMap.entries())
    .map(([method, data]) => ({
      id: `${ownership.toLowerCase()}_mod_${method}`,
      label: `${PAYMENT_METHOD_LABELS[method] || method} ${ownership}`,
      amountCents: data.amount,
      percentage: totalExpenseCents > 0 ? Number(((data.amount / totalExpenseCents) * 100).toFixed(1)) : 0,
      count: data.count,
    }))
    .sort((a, b) => b.amountCents - a.amountCents);

  const expenses: FlowNode[] = Array.from(expensesMap.entries())
    .map(([label, data]) => ({
      id: `${ownership.toLowerCase()}_exp_${label}`,
      label,
      amountCents: data.amount,
      percentage: totalExpenseCents > 0 ? Number(((data.amount / totalExpenseCents) * 100).toFixed(1)) : 0,
      count: data.count,
    }))
    .sort((a, b) => b.amountCents - a.amountCents);

  const modalityExpenseLinks: ModalityToExpenseLink[] = Array.from(modExpLinksMap.values())
    .map((entry) => ({
      modalityId: `${ownership.toLowerCase()}_mod_${entry.modality}`,
      modalityLabel: `${PAYMENT_METHOD_LABELS[entry.modality] || entry.modality} ${ownership}`,
      expenseId: `${ownership.toLowerCase()}_exp_${entry.expense}`,
      expenseLabel: entry.expense,
      amountCents: entry.amount,
    }))
    .sort((a, b) => b.amountCents - a.amountCents);

  const accountVolumeCents = Math.max(totalIncomeCents, totalExpenseCents) + extraVolumeCents;

  return {
    ownership,
    accountLabel: ownership === 'PJ' ? 'Conta PJ' : 'Conta PF',
    incomes,
    modalities,
    expenses,
    modalityExpenseLinks,
    totalIncomeCents,
    totalExpenseCents,
    accountVolumeCents,
  };
}

/**
 * Pure deterministic builder for the Dual-Subgraph Split Cash-Flow Graph.
 */
export function buildSplitCashFlowGraph(
  accounts: FinancialAccount[],
  transactions: Transaction[],
  startDate?: string,
  endDate?: string
): SplitCashFlowData {
  const accountMap = new Map<string, FinancialAccount>();
  for (const acc of accounts) {
    accountMap.set(acc.id, acc);
  }

  const pjIncomes = new Map<string, { amount: number; count: number }>();
  const pjModalities = new Map<PaymentMethod, { amount: number; count: number }>();
  const pjExpenses = new Map<string, { amount: number; count: number }>();
  const pjModExpLinks = new Map<string, { modality: PaymentMethod; expense: string; amount: number }>();

  const pfIncomes = new Map<string, { amount: number; count: number }>();
  const pfModalities = new Map<PaymentMethod, { amount: number; count: number }>();
  const pfExpenses = new Map<string, { amount: number; count: number }>();
  const pfModExpLinks = new Map<string, { modality: PaymentMethod; expense: string; amount: number }>();

  let pjToPfCents = 0;
  let pfToPjCents = 0;
  let contributionsCents = 0;
  let dividendsAndWithdrawalsCents = 0;

  for (const tx of transactions) {
    if (tx.status === 'VOIDED') continue;
    if (startDate && tx.date < startDate) continue;
    if (endDate && tx.date > endDate) continue;

    const ownership = resolveAccountOwnership(tx.accountId, accountMap);

    // 1. Direct Transfers between PJ and PF (never income/expense)
    if (tx.type === 'TRANSFER') {
      if (tx.targetAccountId) {
        const targetOwnership = resolveAccountOwnership(tx.targetAccountId, accountMap);
        if (ownership === 'PJ' && targetOwnership === 'PF') {
          pjToPfCents += tx.amountCents;
        } else if (ownership === 'PF' && targetOwnership === 'PJ') {
          pfToPjCents += tx.amountCents;
        }
      }
      continue;
    }

    // 2. Credit card settlement is a liability payment, never a second expense
    if (tx.type === 'CARD_PAYMENT' || tx.type === 'REFUND') {
      continue;
    }

    // 3. Investments special case: vertical links with Conta PF only
    if (tx.type === 'INVESTMENT_CONTRIBUTION') {
      contributionsCents += tx.amountCents;
      continue;
    }

    if (tx.type === 'DIVIDEND' || tx.type === 'INVESTMENT_WITHDRAWAL') {
      // Never routed as standard external Income on the far left!
      dividendsAndWithdrawalsCents += tx.amountCents;
      continue;
    }

    // 4. Standard External Incomes
    if (tx.type === 'INCOME') {
      const sourceLabel = tx.merchantOrSource?.trim() || tx.category?.trim() || 'Outras Receitas';
      const targetMap = ownership === 'PJ' ? pjIncomes : pfIncomes;
      const existing = targetMap.get(sourceLabel) || { amount: 0, count: 0 };
      targetMap.set(sourceLabel, {
        amount: existing.amount + tx.amountCents,
        count: existing.count + 1,
      });
      continue;
    }

    // 5. Expenses & Credit Card Purchases -> isolated by PJ / PF Modality
    if (tx.type === 'EXPENSE' || tx.type === 'CARD_PURCHASE' || tx.type === 'FEE') {
      const categoryLabel = tx.category?.trim() || 'Não Classificado';
      const method: PaymentMethod = tx.type === 'CARD_PURCHASE' ? 'CREDIT_CARD' : tx.paymentMethod || 'OTHER';

      const modMap = ownership === 'PJ' ? pjModalities : pfModalities;
      const expMap = ownership === 'PJ' ? pjExpenses : pfExpenses;
      const linkMap = ownership === 'PJ' ? pjModExpLinks : pfModExpLinks;

      const existingMod = modMap.get(method) || { amount: 0, count: 0 };
      modMap.set(method, {
        amount: existingMod.amount + tx.amountCents,
        count: existingMod.count + 1,
      });

      const existingExp = expMap.get(categoryLabel) || { amount: 0, count: 0 };
      expMap.set(categoryLabel, {
        amount: existingExp.amount + tx.amountCents,
        count: existingExp.count + 1,
      });

      const linkKey = `${method}::${categoryLabel}`;
      const existingLink = linkMap.get(linkKey) || {
        modality: method,
        expense: categoryLabel,
        amount: 0,
      };
      linkMap.set(linkKey, {
        ...existingLink,
        amount: existingLink.amount + tx.amountCents,
      });
    }
  }

  const pj = buildSubgraph(
    'PJ',
    pjIncomes,
    pjModalities,
    pjExpenses,
    pjModExpLinks,
    pfToPjCents
  );

  const pf = buildSubgraph(
    'PF',
    pfIncomes,
    pfModalities,
    pfExpenses,
    pfModExpLinks,
    pjToPfCents + dividendsAndWithdrawalsCents + contributionsCents
  );

  return {
    pj,
    pf,
    transfers: {
      pjToPfCents,
      pfToPjCents,
    },
    investments: {
      contributionsCents,
      dividendsAndWithdrawalsCents,
    },
  };
}

export interface InvestmentFlowClassNode {
  assetClass: AssetClass;
  label: string;
  color: string;
  valueCents: number;
  costBasisCents: number;
  gainCents: number;
  returnPct: number;
  percentage: number;
  assetCount: number;
}

export interface InvestmentFlowAssetNode {
  id: string;
  ticker: string;
  name: string;
  assetClass: AssetClass;
  valueCents: number;
  costBasisCents: number;
  gainCents: number;
  returnPct: number;
  percentage: number;
  provenanceSource: ValuationSource;
}

export interface InvestmentsFlowData {
  totalValueCents: number;
  totalCostBasisCents: number;
  totalUnrealizedGainCents: number;
  totalReturnPct: number;
  classes: InvestmentFlowClassNode[];
  assets: InvestmentFlowAssetNode[];
}

/**
 * Pure deterministic builder for the Investments Flow & Allocation Graph:
 * Capital/Gains -> Custódia Total -> Classes de Ativos -> Ativos Individuais (Tickers)
 */
export function buildInvestmentsFlowGraph(
  investments: InvestmentAsset[]
): InvestmentsFlowData {
  let totalValueCents = 0;
  let totalCostBasisCents = 0;

  const classMap = new Map<
    AssetClass,
    { value: number; cost: number; count: number }
  >();

  const rawAssets: {
    asset: InvestmentAsset;
    valueCents: number;
    gainCents: number;
    returnPct: number;
  }[] = [];

  for (const asset of investments) {
    const valueCents = Math.round(asset.quantity * asset.currentPriceCents);
    const gainCents = valueCents - asset.costBasisCents;
    const returnPct =
      asset.costBasisCents > 0
        ? Number(((gainCents / asset.costBasisCents) * 100).toFixed(2))
        : 0;

    totalValueCents += valueCents;
    totalCostBasisCents += asset.costBasisCents;

    const existing = classMap.get(asset.assetClass) || {
      value: 0,
      cost: 0,
      count: 0,
    };
    classMap.set(asset.assetClass, {
      value: existing.value + valueCents,
      cost: existing.cost + asset.costBasisCents,
      count: existing.count + 1,
    });

    rawAssets.push({ asset, valueCents, gainCents, returnPct });
  }

  const classes: InvestmentFlowClassNode[] = Array.from(classMap.entries())
    .filter(([, data]) => data.value > 0)
    .map(([assetClass, data]) => {
      const gainCents = data.value - data.cost;
      const returnPct =
        data.cost > 0 ? Number(((gainCents / data.cost) * 100).toFixed(2)) : 0;
      const meta = ASSET_CLASS_META[assetClass];
      return {
        assetClass,
        label: meta?.label || assetClass,
        color: meta?.color || '#64748B',
        valueCents: data.value,
        costBasisCents: data.cost,
        gainCents,
        returnPct,
        percentage:
          totalValueCents > 0
            ? Number(((data.value / totalValueCents) * 100).toFixed(1))
            : 0,
        assetCount: data.count,
      };
    })
    .sort((a, b) => b.valueCents - a.valueCents);

  const classOrder = new Map<AssetClass, number>();
  classes.forEach((c, idx) => classOrder.set(c.assetClass, idx));

  const assets: InvestmentFlowAssetNode[] = rawAssets
    .filter((item) => item.valueCents > 0)
    .sort((a, b) => {
      const orderDiff =
        (classOrder.get(a.asset.assetClass) ?? 99) -
        (classOrder.get(b.asset.assetClass) ?? 99);
      if (orderDiff !== 0) return orderDiff;
      return b.valueCents - a.valueCents;
    })
    .map(({ asset, valueCents, gainCents, returnPct }) => ({
      id: asset.id,
      ticker: asset.ticker,
      name: asset.name,
      assetClass: asset.assetClass,
      valueCents,
      costBasisCents: asset.costBasisCents,
      gainCents,
      returnPct,
      percentage:
        totalValueCents > 0
          ? Number(((valueCents / totalValueCents) * 100).toFixed(1))
          : 0,
      provenanceSource: asset.provenance.source,
    }));

  const totalUnrealizedGainCents = totalValueCents - totalCostBasisCents;
  const totalReturnPct =
    totalCostBasisCents > 0
      ? Number(((totalUnrealizedGainCents / totalCostBasisCents) * 100).toFixed(2))
      : 0;

  return {
    totalValueCents,
    totalCostBasisCents,
    totalUnrealizedGainCents,
    totalReturnPct,
    classes,
    assets,
  };
}
