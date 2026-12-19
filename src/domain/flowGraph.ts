/**
 * Aureum — Split Cash-Flow & Investments Flow Graph Domain Engine
 * Pure deterministic transformations adhering to AGENTS.md invariants:
 * - Integer minor units (cents) only.
 * - Strict PJ / PF isolation (payment modalities & credit cards never aggregated globally).
 * - Explicit bank accounts (e.g. "Itaú PJ", "Nubank PF", "Itaú PF") rendered distinctly inside each swimlane.
 * - Specific credit cards (e.g. "Nubank Ultravioleta", "XP Visa Infinite") resolved distinctly instead of generic card buckets.
 * - Transfers between PJ and PF are excluded from income/expense and modeled as direct inter-account transfers.
 * - Dividends flow exclusively from Investimentos -> Conta PF (never far-left Income).
 * - Contributions flow exclusively from Conta PF -> Investimentos.
 */

import {
  FinancialAccount,
  CreditCard,
  Transaction,
  PaymentMethod,
  InvestmentAsset,
  AssetClass,
  ValuationSource,
} from '../types';
import { ASSET_CLASS_META, isCreditCardExpense } from './financial';

export interface FlowNode {
  id: string;
  label: string;
  subtitle?: string;
  amountCents: number;
  percentage: number;
  count: number;
  isCreditCard?: boolean;
}

export interface AccountFlowNode {
  id: string;
  accountId: string;
  label: string;
  institution: string;
  ownership: 'PJ' | 'PF';
  inflowCents: number;
  outflowCents: number;
  volumeCents: number;
}

export interface IncomeToAccountLink {
  incomeId: string;
  incomeLabel: string;
  accountNodeId: string;
  accountLabel: string;
  amountCents: number;
}

export interface AccountToModalityLink {
  accountNodeId: string;
  accountLabel: string;
  modalityId: string;
  modalityLabel: string;
  amountCents: number;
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
  accounts: AccountFlowNode[];
  incomes: FlowNode[];
  modalities: FlowNode[];
  expenses: FlowNode[];
  incomeAccountLinks: IncomeToAccountLink[];
  accountModalityLinks: AccountToModalityLink[];
  modalityExpenseLinks: ModalityToExpenseLink[];
  totalIncomeCents: number;
  totalExpenseCents: number;
  /** Total cash volume passing through this swimlane's accounts for proportional sizing */
  accountVolumeCents: number;
}

export interface InterSwimlaneTransferLink {
  direction: 'PJ_TO_PF' | 'PF_TO_PJ';
  fromAccountNodeId: string;
  fromAccountLabel: string;
  toAccountNodeId: string;
  toAccountLabel: string;
  amountCents: number;
}

export interface SplitCashFlowData {
  pj: SubgraphFlowData;
  pf: SubgraphFlowData;
  transfers: {
    pjToPfCents: number;
    pfToPjCents: number;
    links: InterSwimlaneTransferLink[];
  };
  investments: {
    contributionsCents: number; // Conta PF -> Investimentos
    dividendsAndWithdrawalsCents: number; // Investimentos -> Conta PF
    primaryPfAccountNodeId: string;
    primaryPfAccountLabel: string;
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

function formatCreditCardModalityLabel(cardName: string): string {
  const trimmed = cardName.trim();
  if (/^(cart[aã]o|card)\b/i.test(trimmed)) return trimmed;
  return `Cartão · ${trimmed}`;
}

function resolveAccountOwnership(
  accountId: string,
  accountMap: Map<string, FinancialAccount>
): 'PJ' | 'PF' {
  const acc = accountMap.get(accountId);
  if (acc) return acc.ownership;
  return 'PF';
}

interface AccountBucket {
  accountId: string;
  label: string;
  institution: string;
  inflow: number;
  outflow: number;
  extraVolume: number;
}

interface ModalityBucket {
  key: string;
  label: string;
  subtitle: string;
  amount: number;
  count: number;
  isCreditCard: boolean;
}

function buildSubgraph(
  ownership: 'PJ' | 'PF',
  accountsMap: Map<string, AccountBucket>,
  registeredBankAccounts: FinancialAccount[],
  incomesMap: Map<string, { amount: number; count: number }>,
  modalitiesMap: Map<string, ModalityBucket>,
  expensesMap: Map<string, { amount: number; count: number }>,
  incAccLinksMap: Map<string, { incomeLabel: string; accountId: string; accountLabel: string; amount: number }>,
  accModLinksMap: Map<string, { accountId: string; accountLabel: string; modalityKey: string; modalityLabel: string; amount: number }>,
  modExpLinksMap: Map<string, { modalityKey: string; modalityLabel: string; expense: string; amount: number }>
): SubgraphFlowData {
  const prefix = ownership.toLowerCase();

  let totalIncomeCents = 0;
  incomesMap.forEach((v) => {
    totalIncomeCents += v.amount;
  });

  let totalExpenseCents = 0;
  expensesMap.forEach((v) => {
    totalExpenseCents += v.amount;
  });

  // Ensure at least one visible account node inside each swimlane
  if (accountsMap.size === 0) {
    if (registeredBankAccounts.length > 0) {
      registeredBankAccounts.forEach((acc) => {
        accountsMap.set(acc.id, {
          accountId: acc.id,
          label: acc.name,
          institution: acc.institution,
          inflow: 0,
          outflow: 0,
          extraVolume: 0,
        });
      });
    } else {
      const fallbackId = `${prefix}_fallback`;
      accountsMap.set(fallbackId, {
        accountId: fallbackId,
        label: ownership === 'PJ' ? 'Conta PJ' : 'Conta PF',
        institution: ownership,
        inflow: 0,
        outflow: 0,
        extraVolume: 0,
      });
    }
  }

  const accounts: AccountFlowNode[] = Array.from(accountsMap.values())
    .map((bucket) => ({
      id: `${prefix}_acc_${bucket.accountId}`,
      accountId: bucket.accountId,
      label: bucket.label,
      institution: bucket.institution,
      ownership,
      inflowCents: bucket.inflow,
      outflowCents: bucket.outflow,
      volumeCents: Math.max(bucket.inflow, bucket.outflow) + bucket.extraVolume,
    }))
    .sort((a, b) => b.volumeCents - a.volumeCents);

  const incomeIdByLabel = new Map<string, string>();
  const incomes: FlowNode[] = Array.from(incomesMap.entries())
    .sort((a, b) => b[1].amount - a[1].amount)
    .map(([label, data], idx) => {
      const id = `${prefix}_inc_${idx}`;
      incomeIdByLabel.set(label, id);
      return {
        id,
        label,
        amountCents: data.amount,
        percentage:
          totalIncomeCents > 0 ? Number(((data.amount / totalIncomeCents) * 100).toFixed(1)) : 0,
        count: data.count,
      };
    });

  const modalities: FlowNode[] = Array.from(modalitiesMap.values())
    .sort((a, b) => b.amount - a.amount)
    .map((bucket) => ({
      id: `${prefix}_mod_${bucket.key}`,
      label: bucket.label,
      subtitle: bucket.subtitle,
      amountCents: bucket.amount,
      percentage:
        totalExpenseCents > 0 ? Number(((bucket.amount / totalExpenseCents) * 100).toFixed(1)) : 0,
      count: bucket.count,
      isCreditCard: bucket.isCreditCard,
    }));

  const expenses: FlowNode[] = Array.from(expensesMap.entries())
    .sort((a, b) => b[1].amount - a[1].amount)
    .map(([label, data]) => ({
      id: `${prefix}_exp_${label}`,
      label,
      amountCents: data.amount,
      percentage:
        totalExpenseCents > 0 ? Number(((data.amount / totalExpenseCents) * 100).toFixed(1)) : 0,
      count: data.count,
    }));

  const incomeAccountLinks: IncomeToAccountLink[] = Array.from(incAccLinksMap.values())
    .map((entry) => ({
      incomeId: incomeIdByLabel.get(entry.incomeLabel) || `${prefix}_inc_0`,
      incomeLabel: entry.incomeLabel,
      accountNodeId: `${prefix}_acc_${entry.accountId}`,
      accountLabel: entry.accountLabel,
      amountCents: entry.amount,
    }))
    .sort((a, b) => b.amountCents - a.amountCents);

  const accountModalityLinks: AccountToModalityLink[] = Array.from(accModLinksMap.values())
    .map((entry) => ({
      accountNodeId: `${prefix}_acc_${entry.accountId}`,
      accountLabel: entry.accountLabel,
      modalityId: `${prefix}_mod_${entry.modalityKey}`,
      modalityLabel: entry.modalityLabel,
      amountCents: entry.amount,
    }))
    .sort((a, b) => b.amountCents - a.amountCents);

  const modalityExpenseLinks: ModalityToExpenseLink[] = Array.from(modExpLinksMap.values())
    .map((entry) => ({
      modalityId: `${prefix}_mod_${entry.modalityKey}`,
      modalityLabel: entry.modalityLabel,
      expenseId: `${prefix}_exp_${entry.expense}`,
      expenseLabel: entry.expense,
      amountCents: entry.amount,
    }))
    .sort((a, b) => b.amountCents - a.amountCents);

  const accountVolumeCents = accounts.reduce((sum, a) => sum + a.volumeCents, 0);
  const accountLabel =
    accounts.length === 1
      ? accounts[0].label
      : ownership === 'PJ'
      ? `Contas PJ (${accounts.length})`
      : `Contas PF (${accounts.length})`;

  return {
    ownership,
    accountLabel,
    accounts,
    incomes,
    modalities,
    expenses,
    incomeAccountLinks,
    accountModalityLinks,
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
  endDate?: string,
  creditCards: CreditCard[] = []
): SplitCashFlowData {
  const accountMap = new Map<string, FinancialAccount>();
  for (const acc of accounts) {
    accountMap.set(acc.id, acc);
  }
  const cardMap = new Map<string, CreditCard>();
  for (const card of creditCards) {
    cardMap.set(card.id, card);
  }

  const bankAccountsPJ = accounts.filter((a) => a.type !== 'CREDIT_CARD' && a.ownership === 'PJ');
  const bankAccountsPF = accounts.filter((a) => a.type !== 'CREDIT_CARD' && a.ownership === 'PF');

  const findCardForLegacyAccount = (acc: FinancialAccount): CreditCard | undefined =>
    creditCards.find(
      (c) =>
        c.name.toLowerCase() === acc.name.toLowerCase() ||
        (c.institution.toLowerCase() === acc.institution.toLowerCase() &&
          accountMap.get(c.linkedAccountId)?.ownership === acc.ownership)
    );

  // Resolves the underlying bank account (Column 2) for any transaction, mapping legacy CREDIT_CARD accounts
  // back to their linked checking account so money flow reads clearly: Bank Account -> Specific Card -> Expense.
  const resolveFlowBankAccount = (
    tx: Transaction,
    ownership: 'PJ' | 'PF'
  ): { accountId: string; label: string; institution: string } => {
    const rawAcc = accountMap.get(tx.accountId);
    if (rawAcc && rawAcc.type !== 'CREDIT_CARD') {
      return {
        accountId: rawAcc.id,
        label: rawAcc.name,
        institution: rawAcc.institution,
      };
    }

    const explicitCard = tx.creditCardId ? cardMap.get(tx.creditCardId) : undefined;
    const legacyCard = !explicitCard && rawAcc ? findCardForLegacyAccount(rawAcc) : undefined;
    const resolvedCard = explicitCard || legacyCard;

    if (resolvedCard) {
      const linked = accountMap.get(resolvedCard.linkedAccountId);
      if (linked && linked.type !== 'CREDIT_CARD') {
        return {
          accountId: linked.id,
          label: linked.name,
          institution: linked.institution,
        };
      }
    }

    const pool = ownership === 'PJ' ? bankAccountsPJ : bankAccountsPF;
    const defaultInPool = pool.find((a) => a.isDefault) || pool[0];
    if (defaultInPool) {
      return {
        accountId: defaultInPool.id,
        label: defaultInPool.name,
        institution: defaultInPool.institution,
      };
    }

    return {
      accountId: `${ownership.toLowerCase()}_fallback`,
      label: ownership === 'PJ' ? 'Conta PJ' : 'Conta PF',
      institution: ownership,
    };
  };

  const pjAccounts = new Map<string, AccountBucket>();
  const pjIncomes = new Map<string, { amount: number; count: number }>();
  const pjModalities = new Map<string, ModalityBucket>();
  const pjExpenses = new Map<string, { amount: number; count: number }>();
  const pjIncAccLinks = new Map<
    string,
    { incomeLabel: string; accountId: string; accountLabel: string; amount: number }
  >();
  const pjAccModLinks = new Map<
    string,
    { accountId: string; accountLabel: string; modalityKey: string; modalityLabel: string; amount: number }
  >();
  const pjModExpLinks = new Map<
    string,
    { modalityKey: string; modalityLabel: string; expense: string; amount: number }
  >();

  const pfAccounts = new Map<string, AccountBucket>();
  const pfIncomes = new Map<string, { amount: number; count: number }>();
  const pfModalities = new Map<string, ModalityBucket>();
  const pfExpenses = new Map<string, { amount: number; count: number }>();
  const pfIncAccLinks = new Map<
    string,
    { incomeLabel: string; accountId: string; accountLabel: string; amount: number }
  >();
  const pfAccModLinks = new Map<
    string,
    { accountId: string; accountLabel: string; modalityKey: string; modalityLabel: string; amount: number }
  >();
  const pfModExpLinks = new Map<
    string,
    { modalityKey: string; modalityLabel: string; expense: string; amount: number }
  >();

  const ensureAccountBucket = (
    ownership: 'PJ' | 'PF',
    info: { accountId: string; label: string; institution: string }
  ): AccountBucket => {
    const map = ownership === 'PJ' ? pjAccounts : pfAccounts;
    let bucket = map.get(info.accountId);
    if (!bucket) {
      bucket = {
        accountId: info.accountId,
        label: info.label,
        institution: info.institution,
        inflow: 0,
        outflow: 0,
        extraVolume: 0,
      };
      map.set(info.accountId, bucket);
    }
    return bucket;
  };

  let pjToPfCents = 0;
  let pfToPjCents = 0;
  const transferLinkMap = new Map<string, InterSwimlaneTransferLink>();

  let contributionsCents = 0;
  let dividendsAndWithdrawalsCents = 0;
  const pfInvestmentAccountVolume = new Map<string, { label: string; volume: number }>();

  for (const tx of transactions) {
    if (tx.status === 'VOIDED') continue;
    if (startDate && tx.date < startDate) continue;
    if (endDate && tx.date > endDate) continue;

    // Resolve ownership: if linked to a specific creditCardId, use its linked bank account's ownership
    let ownership = resolveAccountOwnership(tx.accountId, accountMap);
    if (tx.creditCardId) {
      const card = cardMap.get(tx.creditCardId);
      if (card) {
        const linked = accountMap.get(card.linkedAccountId);
        if (linked) ownership = linked.ownership;
      }
    }

    // 1. Direct Transfers between PJ and PF (never income/expense)
    if (tx.type === 'TRANSFER') {
      if (tx.targetAccountId) {
        const targetOwnership = resolveAccountOwnership(tx.targetAccountId, accountMap);
        if (ownership !== targetOwnership) {
          const srcInfo = resolveFlowBankAccount(tx, ownership);
          const dstRaw = accountMap.get(tx.targetAccountId);
          const dstInfo = dstRaw
            ? { accountId: dstRaw.id, label: dstRaw.name, institution: dstRaw.institution }
            : {
                accountId: `${targetOwnership.toLowerCase()}_fallback`,
                label: targetOwnership === 'PJ' ? 'Conta PJ' : 'Conta PF',
                institution: targetOwnership,
              };

          const srcBucket = ensureAccountBucket(ownership, srcInfo);
          const dstBucket = ensureAccountBucket(targetOwnership, dstInfo);
          srcBucket.extraVolume += tx.amountCents;
          dstBucket.extraVolume += tx.amountCents;

          const direction = ownership === 'PJ' ? 'PJ_TO_PF' : 'PF_TO_PJ';
          if (direction === 'PJ_TO_PF') {
            pjToPfCents += tx.amountCents;
          } else {
            pfToPjCents += tx.amountCents;
          }

          const tKey = `${direction}::${srcInfo.accountId}::${dstInfo.accountId}`;
          const existingT = transferLinkMap.get(tKey);
          if (existingT) {
            existingT.amountCents += tx.amountCents;
          } else {
            transferLinkMap.set(tKey, {
              direction,
              fromAccountNodeId: `${ownership.toLowerCase()}_acc_${srcInfo.accountId}`,
              fromAccountLabel: srcInfo.label,
              toAccountNodeId: `${targetOwnership.toLowerCase()}_acc_${dstInfo.accountId}`,
              toAccountLabel: dstInfo.label,
              amountCents: tx.amountCents,
            });
          }
        }
      }
      continue;
    }

    const catLower = (tx.category || '').toLowerCase();
    const isInvCategory = /invest|aporte|aplica[çc]|dividendo|rendimento|provento|resgate/.test(catLower);

    // 1. Investments special case (including manual EXPENSE/INCOME tagged with investment category)
    if (
      tx.type === 'INVESTMENT_CONTRIBUTION' ||
      (tx.type === 'EXPENSE' && isInvCategory)
    ) {
      contributionsCents += tx.amountCents;
      const pfInfo = resolveFlowBankAccount(tx, 'PF');
      const bucket = ensureAccountBucket('PF', pfInfo);
      bucket.extraVolume += tx.amountCents;
      const prevInv = pfInvestmentAccountVolume.get(pfInfo.accountId) || {
        label: pfInfo.label,
        volume: 0,
      };
      pfInvestmentAccountVolume.set(pfInfo.accountId, {
        label: pfInfo.label,
        volume: prevInv.volume + tx.amountCents,
      });
      continue;
    }

    if (
      tx.type === 'DIVIDEND' ||
      tx.type === 'INVESTMENT_WITHDRAWAL' ||
      (tx.type === 'INCOME' && isInvCategory)
    ) {
      // Never routed as standard external Income on the far left!
      dividendsAndWithdrawalsCents += tx.amountCents;
      const pfInfo = resolveFlowBankAccount(tx, 'PF');
      const bucket = ensureAccountBucket('PF', pfInfo);
      bucket.extraVolume += tx.amountCents;
      const prevInv = pfInvestmentAccountVolume.get(pfInfo.accountId) || {
        label: pfInfo.label,
        volume: 0,
      };
      pfInvestmentAccountVolume.set(pfInfo.accountId, {
        label: pfInfo.label,
        volume: prevInv.volume + tx.amountCents,
      });
      continue;
    }

    // 2. Credit card settlement is a liability payment, never a second expense
    if (tx.type === 'CARD_PAYMENT' || tx.type === 'REFUND') {
      continue;
    }

    // 4. Standard External Incomes
    if (tx.type === 'INCOME') {
      const sourceLabel = tx.merchantOrSource?.trim() || tx.category?.trim() || 'Outras Receitas';
      const accInfo = resolveFlowBankAccount(tx, ownership);
      const accBucket = ensureAccountBucket(ownership, accInfo);
      accBucket.inflow += tx.amountCents;

      const targetMap = ownership === 'PJ' ? pjIncomes : pfIncomes;
      const existing = targetMap.get(sourceLabel) || { amount: 0, count: 0 };
      targetMap.set(sourceLabel, {
        amount: existing.amount + tx.amountCents,
        count: existing.count + 1,
      });

      const incAccMap = ownership === 'PJ' ? pjIncAccLinks : pfIncAccLinks;
      const incAccKey = `${sourceLabel}::${accInfo.accountId}`;
      const prevLink = incAccMap.get(incAccKey) || {
        incomeLabel: sourceLabel,
        accountId: accInfo.accountId,
        accountLabel: accInfo.label,
        amount: 0,
      };
      incAccMap.set(incAccKey, { ...prevLink, amount: prevLink.amount + tx.amountCents });
      continue;
    }

    // 5. Expenses & Credit Card Purchases -> isolated by PJ / PF Modality AND specific Credit Card
    if (tx.type === 'EXPENSE' || tx.type === 'CARD_PURCHASE' || tx.type === 'FEE') {
      const categoryLabel = tx.category?.trim() || 'Não Classificado';
      const accInfo = resolveFlowBankAccount(tx, ownership);
      const accBucket = ensureAccountBucket(ownership, accInfo);
      accBucket.outflow += tx.amountCents;

      let modalityKey: string;
      let modalityLabel: string;
      let modalitySubtitle: string;
      let isCardModality = false;

      if (isCreditCardExpense(tx)) {
        isCardModality = true;
        const explicitCard = tx.creditCardId ? cardMap.get(tx.creditCardId) : undefined;
        const rawAcc = accountMap.get(tx.accountId);
        const legacyMatchedCard =
          !explicitCard && rawAcc?.type === 'CREDIT_CARD'
            ? findCardForLegacyAccount(rawAcc)
            : undefined;
        const resolvedCard = explicitCard || legacyMatchedCard;

        if (resolvedCard) {
          modalityKey = `CC_${resolvedCard.id}`;
          modalityLabel = formatCreditCardModalityLabel(resolvedCard.name);
          modalitySubtitle = `Crédito ${ownership} · ${resolvedCard.institution}`;
        } else if (rawAcc?.type === 'CREDIT_CARD') {
          modalityKey = `CC_ACC_${rawAcc.id}`;
          modalityLabel = formatCreditCardModalityLabel(rawAcc.name);
          modalitySubtitle = `Crédito ${ownership} · ${rawAcc.institution}`;
        } else {
          modalityKey = 'CREDIT_CARD_UNSPECIFIED';
          modalityLabel = `Cartão (não especificado) ${ownership}`;
          modalitySubtitle = `Crédito ${ownership}`;
        }
      } else {
        const method: PaymentMethod = tx.paymentMethod || 'OTHER';
        modalityKey = method;
        modalityLabel = `${PAYMENT_METHOD_LABELS[method] || method} ${ownership}`;
        modalitySubtitle = `Modalidade ${ownership}`;
      }

      const modMap = ownership === 'PJ' ? pjModalities : pfModalities;
      const expMap = ownership === 'PJ' ? pjExpenses : pfExpenses;
      const accModMap = ownership === 'PJ' ? pjAccModLinks : pfAccModLinks;
      const modExpMap = ownership === 'PJ' ? pjModExpLinks : pfModExpLinks;

      const existingMod = modMap.get(modalityKey) || {
        key: modalityKey,
        label: modalityLabel,
        subtitle: modalitySubtitle,
        amount: 0,
        count: 0,
        isCreditCard: isCardModality,
      };
      modMap.set(modalityKey, {
        ...existingMod,
        amount: existingMod.amount + tx.amountCents,
        count: existingMod.count + 1,
      });

      const existingExp = expMap.get(categoryLabel) || { amount: 0, count: 0 };
      expMap.set(categoryLabel, {
        amount: existingExp.amount + tx.amountCents,
        count: existingExp.count + 1,
      });

      const accModKey = `${accInfo.accountId}::${modalityKey}`;
      const existingAccMod = accModMap.get(accModKey) || {
        accountId: accInfo.accountId,
        accountLabel: accInfo.label,
        modalityKey,
        modalityLabel,
        amount: 0,
      };
      accModMap.set(accModKey, {
        ...existingAccMod,
        amount: existingAccMod.amount + tx.amountCents,
      });

      const modExpKey = `${modalityKey}::${categoryLabel}`;
      const existingModExp = modExpMap.get(modExpKey) || {
        modalityKey,
        modalityLabel,
        expense: categoryLabel,
        amount: 0,
      };
      modExpMap.set(modExpKey, {
        ...existingModExp,
        amount: existingModExp.amount + tx.amountCents,
      });
    }
  }

  const pj = buildSubgraph(
    'PJ',
    pjAccounts,
    bankAccountsPJ,
    pjIncomes,
    pjModalities,
    pjExpenses,
    pjIncAccLinks,
    pjAccModLinks,
    pjModExpLinks
  );

  const pf = buildSubgraph(
    'PF',
    pfAccounts,
    bankAccountsPF,
    pfIncomes,
    pfModalities,
    pfExpenses,
    pfIncAccLinks,
    pfAccModLinks,
    pfModExpLinks
  );

  // Pick the PF account node that connects vertically to Investimentos (prefer one with investment flows, else top PF account)
  let primaryPfAccId = pf.accounts[0]?.id || 'pf_acc_pf_fallback';
  let primaryPfAccLabel = pf.accounts[0]?.label || 'Conta PF';
  if (pfInvestmentAccountVolume.size > 0) {
    const [topId, topInfo] = Array.from(pfInvestmentAccountVolume.entries()).sort(
      (a, b) => b[1].volume - a[1].volume
    )[0];
    primaryPfAccId = `pf_acc_${topId}`;
    primaryPfAccLabel = topInfo.label;
  }

  return {
    pj,
    pf,
    transfers: {
      pjToPfCents,
      pfToPjCents,
      links: Array.from(transferLinkMap.values()).sort((a, b) => b.amountCents - a.amountCents),
    },
    investments: {
      contributionsCents,
      dividendsAndWithdrawalsCents,
      primaryPfAccountNodeId: primaryPfAccId,
      primaryPfAccountLabel: primaryPfAccLabel,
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
