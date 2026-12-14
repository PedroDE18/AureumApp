import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSplitCashFlowGraph, buildInvestmentsFlowGraph } from './flowGraph';
import { FinancialAccount, Transaction, InvestmentAsset, CreditCard } from '../types';

const sampleAccounts: FinancialAccount[] = [
  {
    id: 'acc_pj',
    name: 'Itaú PJ',
    institution: 'Itaú',
    type: 'CHECKING',
    ownership: 'PJ',
    currency: 'BRL',
    initialBalanceCents: 1000000,
    isActive: true,
  },
  {
    id: 'acc_pf',
    name: 'Nubank PF',
    institution: 'Nubank',
    type: 'CHECKING',
    ownership: 'PF',
    currency: 'BRL',
    initialBalanceCents: 500000,
    isActive: true,
  },
  {
    id: 'acc_card_pf',
    name: 'Nubank UV',
    institution: 'Nubank',
    type: 'CREDIT_CARD',
    ownership: 'PF',
    currency: 'BRL',
    initialBalanceCents: 0,
    isActive: true,
  },
];

test('buildSplitCashFlowGraph strictly isolates PJ and PF payment modalities', () => {
  const txs: Transaction[] = [
    {
      id: '1',
      type: 'INCOME',
      amountCents: 1000000,
      currency: 'BRL',
      date: '2026-11-01',
      description: 'Plantão',
      category: 'Plantões',
      merchantOrSource: 'Hospital A',
      accountId: 'acc_pj',
      paymentMethod: 'TRANSFER',
      status: 'POSTED',
    },
    {
      id: '2',
      type: 'EXPENSE',
      amountCents: 150000,
      currency: 'BRL',
      date: '2026-11-02',
      description: 'DAS Simples',
      category: 'Impostos PJ',
      accountId: 'acc_pj',
      paymentMethod: 'PIX',
      status: 'POSTED',
    },
    {
      id: '3',
      type: 'EXPENSE',
      amountCents: 50000,
      currency: 'BRL',
      date: '2026-11-03',
      description: 'Mercado',
      category: 'Alimentação',
      accountId: 'acc_pf',
      paymentMethod: 'PIX',
      status: 'POSTED',
    },
  ];

  const graph = buildSplitCashFlowGraph(sampleAccounts, txs);
  assert.equal(graph.pj.modalities.length, 1);
  assert.equal(graph.pj.modalities[0].label, 'PIX PJ');
  assert.equal(graph.pj.modalities[0].amountCents, 150000);

  assert.equal(graph.pf.modalities.length, 1);
  assert.equal(graph.pf.modalities[0].label, 'PIX PF');
  assert.equal(graph.pf.modalities[0].amountCents, 50000);
});

test('buildSplitCashFlowGraph routes Dividends strictly from Investments -> PF and Contributions PF -> Investments', () => {
  const txs: Transaction[] = [
    {
      id: '1',
      type: 'INVESTMENT_CONTRIBUTION',
      amountCents: 300000,
      currency: 'BRL',
      date: '2026-11-05',
      description: 'Aporte FIIs',
      category: 'Investimentos',
      accountId: 'acc_pf',
      paymentMethod: 'TRANSFER',
      status: 'POSTED',
    },
    {
      id: '2',
      type: 'DIVIDEND',
      amountCents: 42000,
      currency: 'BRL',
      date: '2026-11-10',
      description: 'Dividendos HGLG11',
      category: 'Dividendos',
      merchantOrSource: 'HGLG11',
      accountId: 'acc_pf',
      paymentMethod: 'TRANSFER',
      status: 'POSTED',
    },
    {
      id: '3',
      type: 'TRANSFER',
      amountCents: 400000,
      currency: 'BRL',
      date: '2026-11-02',
      description: 'Pró-labore',
      category: 'Transferência',
      accountId: 'acc_pj',
      targetAccountId: 'acc_pf',
      paymentMethod: 'PIX',
      status: 'POSTED',
    },
  ];

  const graph = buildSplitCashFlowGraph(sampleAccounts, txs);
  // Dividends must NOT appear as far-left income
  assert.equal(graph.pf.incomes.length, 0);
  assert.equal(graph.pj.incomes.length, 0);
  assert.equal(graph.investments.contributionsCents, 300000);
  assert.equal(graph.investments.dividendsAndWithdrawalsCents, 42000);
  // Transfers PJ -> PF must be tracked without creating income/expense
  assert.equal(graph.transfers.pjToPfCents, 400000);
  assert.equal(graph.transfers.pfToPjCents, 0);
  assert.equal(graph.pj.totalExpenseCents, 0);
  assert.equal(graph.pf.totalIncomeCents, 0);
});

test('buildSplitCashFlowGraph ignores VOIDED transactions and CARD_PAYMENT', () => {
  const txs: Transaction[] = [
    {
      id: '1',
      type: 'EXPENSE',
      amountCents: 10000,
      currency: 'BRL',
      date: '2026-11-05',
      description: 'Cancelada',
      category: 'Lazer',
      accountId: 'acc_pf',
      paymentMethod: 'PIX',
      status: 'VOIDED',
    },
    {
      id: '2',
      type: 'CARD_PAYMENT',
      amountCents: 200000,
      currency: 'BRL',
      date: '2026-11-05',
      description: 'Pagamento Fatura',
      category: 'Cartão',
      accountId: 'acc_pf',
      targetAccountId: 'acc_card_pf',
      paymentMethod: 'PIX',
      status: 'POSTED',
    },
  ];

  const graph = buildSplitCashFlowGraph(sampleAccounts, txs);
  assert.equal(graph.pf.totalExpenseCents, 0);
  assert.equal(graph.pf.modalities.length, 0);
});

test('buildInvestmentsFlowGraph aggregates classes and sorts holdings cleanly', () => {
  const assets: InvestmentAsset[] = [
    {
      id: 'a1',
      ticker: 'HGLG11',
      name: 'CSHG Logística',
      assetClass: 'FIIS',
      currency: 'BRL',
      broker: 'XP',
      quantity: 100,
      costBasisCents: 1500000,
      currentPriceCents: 16500,
      lastValuationTimestamp: '2026-11-04T00:00:00Z',
      provenance: {
        source: 'BRAPI',
        retrievalTimestamp: '2026-11-04T00:00:00Z',
        valuationTimestamp: '2026-11-04T00:00:00Z',
        isStale: false,
        isManual: false,
      },
    },
    {
      id: 'a2',
      ticker: 'TESOURO_SELIC',
      name: 'Tesouro Selic',
      assetClass: 'RENDA_FIXA',
      currency: 'BRL',
      broker: 'XP',
      quantity: 2,
      costBasisCents: 3000000,
      currentPriceCents: 1600000,
      lastValuationTimestamp: '2026-11-04T00:00:00Z',
      provenance: {
        source: 'MANUAL',
        retrievalTimestamp: '2026-11-04T00:00:00Z',
        valuationTimestamp: '2026-11-04T00:00:00Z',
        isStale: false,
        isManual: true,
      },
    },
  ];

  const flow = buildInvestmentsFlowGraph(assets);
  assert.equal(flow.totalValueCents, 4850000);
  assert.equal(flow.totalCostBasisCents, 4500000);
  assert.equal(flow.totalUnrealizedGainCents, 350000);
  assert.equal(flow.classes.length, 2);
  assert.equal(flow.classes[0].assetClass, 'RENDA_FIXA');
  assert.equal(flow.assets[0].ticker, 'TESOURO_SELIC');
});

test('buildSplitCashFlowGraph distinguishes individual named bank accounts and specific credit cards', () => {
  const accounts: FinancialAccount[] = [
    {
      id: 'acc_itau_pf',
      name: 'Itaú Personnalité PF',
      institution: 'Itaú',
      type: 'CHECKING',
      ownership: 'PF',
      currency: 'BRL',
      initialBalanceCents: 300000,
      isActive: true,
    },
    {
      id: 'acc_nubank_pf',
      name: 'Nubank PF',
      institution: 'Nubank',
      type: 'CHECKING',
      ownership: 'PF',
      currency: 'BRL',
      initialBalanceCents: 200000,
      isActive: true,
    },
  ];

  const creditCards: CreditCard[] = [
    {
      id: 'card_nu_uv',
      name: 'Nubank Ultravioleta',
      institution: 'Nubank',
      creditLimitCents: 2000000,
      closingDay: 20,
      dueDay: 1,
      linkedAccountId: 'acc_nubank_pf',
      currency: 'BRL',
      color: '#5B21B6',
    },
    {
      id: 'card_itau_black',
      name: 'Itaú Mastercard Black',
      institution: 'Itaú',
      creditLimitCents: 2500000,
      closingDay: 15,
      dueDay: 25,
      linkedAccountId: 'acc_itau_pf',
      currency: 'BRL',
      color: '#1E3A8A',
    },
  ];

  const txs: Transaction[] = [
    {
      id: 'tx_inc_1',
      type: 'INCOME',
      amountCents: 500000,
      currency: 'BRL',
      date: '2026-11-01',
      description: 'Salário',
      category: 'Renda',
      merchantOrSource: 'Empresa X',
      accountId: 'acc_itau_pf',
      paymentMethod: 'TRANSFER',
      status: 'POSTED',
    },
    {
      id: 'tx_inc_2',
      type: 'INCOME',
      amountCents: 150000,
      currency: 'BRL',
      date: '2026-11-02',
      description: 'Reembolso',
      category: 'Reembolso',
      merchantOrSource: 'Consultoria Y',
      accountId: 'acc_nubank_pf',
      paymentMethod: 'PIX',
      status: 'POSTED',
    },
    {
      id: 'tx_cc_nu',
      type: 'EXPENSE',
      amountCents: 80000,
      currency: 'BRL',
      date: '2026-11-05',
      description: 'Supermercado',
      category: 'Alimentação',
      accountId: 'acc_nubank_pf',
      paymentMethod: 'CREDIT_CARD',
      creditCardId: 'card_nu_uv',
      status: 'POSTED',
    },
    {
      id: 'tx_cc_itau',
      type: 'EXPENSE',
      amountCents: 120000,
      currency: 'BRL',
      date: '2026-11-06',
      description: 'Passagem Aérea',
      category: 'Viagem',
      accountId: 'acc_itau_pf',
      paymentMethod: 'CREDIT_CARD',
      creditCardId: 'card_itau_black',
      status: 'POSTED',
    },
    {
      id: 'tx_cc_unassigned',
      type: 'EXPENSE',
      amountCents: 25000,
      currency: 'BRL',
      date: '2026-11-07',
      description: 'Farmácia',
      category: 'Saúde',
      accountId: 'acc_itau_pf',
      paymentMethod: 'CREDIT_CARD',
      status: 'POSTED',
    },
  ];

  const graph = buildSplitCashFlowGraph(accounts, txs, undefined, undefined, creditCards);

  // Two distinct PF bank accounts must appear
  assert.equal(graph.pf.accounts.length, 2);
  const accLabels = graph.pf.accounts.map((a) => a.label);
  assert.ok(accLabels.includes('Itaú Personnalité PF'));
  assert.ok(accLabels.includes('Nubank PF'));

  // Income links must route to exact accounts
  assert.equal(graph.pf.incomeAccountLinks.length, 2);

  // Three distinct credit card modality nodes: Nubank UV, Itaú Black, and Unassigned
  const modLabels = graph.pf.modalities.map((m) => m.label);
  assert.ok(modLabels.includes('Cartão · Nubank Ultravioleta'));
  assert.ok(modLabels.includes('Cartão · Itaú Mastercard Black'));
  assert.ok(modLabels.includes('Cartão (não especificado) PF'));

  const nuMod = graph.pf.modalities.find((m) => m.label === 'Cartão · Nubank Ultravioleta');
  const itauMod = graph.pf.modalities.find((m) => m.label === 'Cartão · Itaú Mastercard Black');
  assert.equal(nuMod?.isCreditCard, true);
  assert.equal(nuMod?.amountCents, 80000);
  assert.equal(itauMod?.isCreditCard, true);
  assert.equal(itauMod?.amountCents, 120000);

  // Account-to-modality links must connect Nubank PF -> Nubank UV and Itaú PF -> Itaú Black
  const nuLink = graph.pf.accountModalityLinks.find((l) => l.modalityId === nuMod?.id);
  assert.equal(nuLink?.accountNodeId, 'pf_acc_acc_nubank_pf');
  assert.equal(nuLink?.amountCents, 80000);

  const itauLink = graph.pf.accountModalityLinks.find((l) => l.modalityId === itauMod?.id);
  assert.equal(itauLink?.accountNodeId, 'pf_acc_acc_itau_pf');
  assert.equal(itauLink?.amountCents, 120000);
});

