import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSplitCashFlowGraph, buildInvestmentsFlowGraph } from './flowGraph';
import { FinancialAccount, Transaction, InvestmentAsset } from '../types';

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
