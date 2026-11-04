import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCurrency,
  parseCurrencyToCents,
  calculateAccountBalances,
  calculateCashFlow,
  calculateNetWorth,
  calculatePortfolioAllocation,
  generateInstallmentSchedule,
  calculateCashAccountsSummary,
  calculateFlowAnalysis,
} from './financial';
import { FinancialAccount, Transaction, InvestmentAsset, CreditCard } from '../types';

test('parseCurrencyToCents handles various Brazilian inputs correctly', () => {
  assert.equal(parseCurrencyToCents('85,50'), 8550);
  assert.equal(parseCurrencyToCents('R$ 1.250,00'), 125000);
  assert.equal(parseCurrencyToCents('100'), 10000);
  assert.equal(parseCurrencyToCents('0,99'), 99);
  assert.equal(parseCurrencyToCents(''), 0);
});

test('calculateAccountBalances derives ledger correctly without floating point discrepancies', () => {
  const accounts: FinancialAccount[] = [
    {
      id: 'acc-nubank',
      name: 'Nubank Conta',
      institution: 'Nubank',
      type: 'CHECKING',
      ownership: 'PF',
      currency: 'BRL',
      initialBalanceCents: 500000,
      isActive: true,
    },
    {
      id: 'acc-itau',
      name: 'Itaú Personalité',
      institution: 'Itaú',
      type: 'CHECKING',
      ownership: 'PJ',
      currency: 'BRL',
      initialBalanceCents: 200000,
      isActive: true,
    },
  ];

  const transactions: Transaction[] = [
    {
      id: 'tx-1',
      type: 'INCOME',
      amountCents: 150000,
      currency: 'BRL',
      date: '2026-11-01',
      description: 'Salário / Plantão',
      category: 'Renda',
      accountId: 'acc-nubank',
      paymentMethod: 'PIX',
      status: 'POSTED',
    },
    {
      id: 'tx-2',
      type: 'EXPENSE',
      amountCents: 50000,
      currency: 'BRL',
      date: '2026-11-02',
      description: 'Supermercado',
      category: 'Alimentação',
      accountId: 'acc-nubank',
      paymentMethod: 'DEBIT_CARD',
      status: 'POSTED',
    },
    {
      id: 'tx-3',
      type: 'TRANSFER',
      amountCents: 100000,
      currency: 'BRL',
      date: '2026-11-03',
      description: 'Transferência entre contas',
      category: 'Transferência',
      accountId: 'acc-nubank',
      targetAccountId: 'acc-itau',
      paymentMethod: 'PIX',
      status: 'POSTED',
    },
  ];

  const balances = calculateAccountBalances(accounts, transactions);
  assert.equal(balances['acc-nubank'], 500000);
  assert.equal(balances['acc-itau'], 300000);
});

test('calculateCashAccountsSummary segregates PF and PJ liquid cash and calculates yield', () => {
  const accounts: FinancialAccount[] = [
    {
      id: 'acc-1',
      name: 'Nubank PF',
      institution: 'Nubank',
      type: 'CHECKING',
      ownership: 'PF',
      currency: 'BRL',
      initialBalanceCents: 1000000, // R$ 10.000
      isActive: true,
      yieldConfig: {
        type: 'CDI',
        ratePct: 100,
        accruedYieldCents: 10000,
        benchmarkAnnualPct: 10.75,
      },
    },
    {
      id: 'acc-2',
      name: 'Itaú PJ',
      institution: 'Itaú',
      type: 'CHECKING',
      ownership: 'PJ',
      currency: 'BRL',
      initialBalanceCents: 500000, // R$ 5.000
      isActive: true,
      yieldConfig: {
        type: 'CDI',
        ratePct: 102,
        accruedYieldCents: 5100,
        benchmarkAnnualPct: 10.75,
      },
    },
  ];

  const summary = calculateCashAccountsSummary(accounts, []);
  assert.equal(summary.totalCashCents, 1500000);
  assert.equal(summary.totalPFCashCents, 1000000);
  assert.equal(summary.totalPJCashCents, 500000);
  assert.equal(summary.totalAccruedYieldCents, 15100);
});

test('calculateFlowAnalysis groups inflows by source and outflows by category', () => {
  const txs: Transaction[] = [
    {
      id: 'tx-1',
      type: 'INCOME',
      amountCents: 400000,
      currency: 'BRL',
      date: '2026-11-01',
      description: 'Plantão',
      merchantOrSource: 'Hospital Albert Einstein',
      category: 'Plantões',
      accountId: 'acc-1',
      paymentMethod: 'TRANSFER',
      status: 'POSTED',
    },
    {
      id: 'tx-2',
      type: 'EXPENSE',
      amountCents: 120000,
      currency: 'BRL',
      date: '2026-11-02',
      description: 'Aluguel',
      category: 'Moradia',
      accountId: 'acc-1',
      paymentMethod: 'BOLETO',
      status: 'POSTED',
    },
  ];

  const analysis = calculateFlowAnalysis(txs);
  assert.equal(analysis.totalInflowCents, 400000);
  assert.equal(analysis.totalOutflowCents, 120000);
  assert.equal(analysis.netCents, 280000);
  assert.equal(analysis.inflowsBySource[0].name, 'Hospital Albert Einstein');
  assert.equal(analysis.outflowsByCategory[0].name, 'Moradia');
});
