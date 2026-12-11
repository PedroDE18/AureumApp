import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcularPlanoAporte,
  calcularCaixaAporte,
  calcularProventoLiquido,
  getSelicMode,
  TARGET_TABLES,
  CarteiraAtivoInput,
  DadosMercadoMap,
} from './investmentEngine';
import {
  parseMarketCsv,
  normalizeGoogleSheetsCsvUrls,
  isHtmlResponse,
} from '../services/marketDataService';
import { InvestmentAsset, MonthlyDividendRecord, InvestmentSaleRecord, Transaction } from '../types';

const baseMercado: DadosMercadoMap = {
  WRLD11: { precoAtualCents: 12000 }, // R$ 120,00
  DIVD11: { precoAtualCents: 10000 }, // R$ 100,00
  MXRF11: { precoAtualCents: 1000, pvp: 0.98 }, // R$ 10,00
  BTLG11: { precoAtualCents: 10000, pvp: 0.96 }, // R$ 100,00
  SNEL11: { precoAtualCents: 1000, pvp: 0.94 }, // R$ 10,00
  RF: { precoAtualCents: 0 },
};

test('Selic trigger switches strictly at 12.00% boundary', () => {
  assert.equal(getSelicMode(11.99), 'NORMAL');
  assert.equal(getSelicMode(12.0), 'NORMAL');
  assert.equal(getSelicMode(12.01), 'JUROS_ALTOS');
  assert.equal(getSelicMode(14.25), 'JUROS_ALTOS');

  // Verify target sums equal 100%
  const normalSum = Object.values(TARGET_TABLES.NORMAL.assets).reduce((a, b) => a + b, 0);
  const highSum = Object.values(TARGET_TABLES.JUROS_ALTOS.assets).reduce((a, b) => a + b, 0);
  assert.equal(normalSum, 100);
  assert.equal(highSum, 100);
});

test('DIVD11 applies 15% automatic IR withholding while FIIs remain tax exempt', () => {
  const divd = calcularProventoLiquido('DIVD11', 10000); // R$ 100,00 bruto
  assert.equal(divd.grossCents, 10000);
  assert.equal(divd.irWithheldCents, 1500);
  assert.equal(divd.netCents, 8500);

  const mxrf = calcularProventoLiquido('MXRF11', 10000);
  assert.equal(mxrf.irWithheldCents, 0);
  assert.equal(mxrf.netCents, 10000);
});

test('Top of funnel calculates 33% income + 50% net dividends + 100% flagged sales', () => {
  const transactions: Transaction[] = [
    {
      id: 't1',
      type: 'INCOME',
      amountCents: 1000000, // R$ 10.000,00 -> 33% = R$ 3.300,00
      currency: 'BRL',
      date: '2026-12-05',
      description: 'Plantões',
      category: 'Plantões',
      accountId: 'acc1',
      paymentMethod: 'PIX',
      status: 'POSTED',
    },
    {
      id: 't2',
      type: 'INCOME',
      amountCents: 500000, // VOIDED -> must be ignored
      currency: 'BRL',
      date: '2026-12-06',
      description: 'Estornado',
      category: 'Plantões',
      accountId: 'acc1',
      paymentMethod: 'PIX',
      status: 'VOIDED',
    },
  ];

  const dividendRecords: MonthlyDividendRecord[] = [
    {
      id: 'd1',
      ticker: 'DIVD11',
      monthYear: '2026-12',
      dataCom: '2026-12-02',
      sharesAtDataCom: 100,
      grossPerShareCents: 100,
      grossTotalCents: 10000, // R$ 100 bruto -> R$ 85 líquido
      irWithheldCents: 1500,
      netTotalCents: 8500,
    },
    {
      id: 'd2',
      ticker: 'MXRF11',
      monthYear: '2026-12',
      dataCom: '2026-12-02',
      sharesAtDataCom: 1000,
      grossPerShareCents: 10,
      grossTotalCents: 10000, // R$ 100 líquido
      irWithheldCents: 0,
      netTotalCents: 10000,
    },
  ];

  const salesRecords: InvestmentSaleRecord[] = [
    {
      id: 's1',
      ticker: 'WRLD11',
      date: '2026-12-07',
      quantity: 5,
      unitPriceCents: 12000,
      totalCents: 60000, // R$ 600 direcionado
      directToFunnel: true,
    },
    {
      id: 's2',
      ticker: 'DIVD11',
      date: '2026-12-07',
      quantity: 2,
      unitPriceCents: 10000,
      totalCents: 20000, // R$ 200 NÃO direcionado
      directToFunnel: false,
    },
  ];

  const res = calcularCaixaAporte({
    monthYear: '2026-12',
    transactions,
    investments: [] as InvestmentAsset[],
    dividendRecords,
    salesRecords,
  });

  assert.equal(res.rendaAporteCents, 330000); // 33% of 10.000
  assert.equal(res.dividendosIrRetidoCents, 1500);
  assert.equal(res.dividendosLiquidosCents, 18500); // 85 + 100 = 185
  assert.equal(res.dividendosAporteCents, 9250); // 50% of 185
  assert.equal(res.dividendosRendaLivreCents, 9250); // other 50%
  assert.equal(res.vendasRemanejamentoCents, 60000); // only directToFunnel: true
  assert.equal(res.vendasExcluidasCents, 20000);
  assert.equal(res.caixaAporteTotalCents, 330000 + 9250 + 60000);
});

test('5 p.p. band trigger enters Modo Correção and prioritizes most lagging block', () => {
  // Selic 14.25% -> Juros Altos: WRLD11 30%, DIVD11 20%, FIIs 30%, RF 20%
  // Portfolio total R$ 100.000: WRLD11 35%, DIVD11 25%, FIIs 32%, RF 8% -> RF deficit = 12 p.p. (> 5 p.p.!)
  const carteira: CarteiraAtivoInput[] = [
    { ticker: 'WRLD11', cotas: 291.6667 }, // ~35.000
    { ticker: 'DIVD11', cotas: 250 }, // 25.000
    { ticker: 'MXRF11', cotas: 1400 }, // 14.000
    { ticker: 'BTLG11', cotas: 90 }, // 9.000
    { ticker: 'SNEL11', cotas: 900 }, // 9.000
    { ticker: 'RF', cotas: 1, saldoCents: 800000 }, // 8.000 (8% vs 20% meta -> -12 p.p.)
  ];

  const plano = calcularPlanoAporte(carteira, 500000, 14.25, baseMercado);
  assert.equal(plano.modoSelic, 'JUROS_ALTOS');
  assert.equal(plano.modoOperacao, 'CORRECAO_BANDA_5PP');
  assert.equal(plano.ordens.length, 1);
  assert.equal(plano.ordens[0].ticker, 'RF');
  assert.equal(plano.ordens[0].valorEstimadoCents, 500000);
  assert.match(plano.ordens[0].motivo, /gatilho >5 p\.p\./i);
});

test('FIIs P/VP filter skips MXRF11 (>1.00) and picks next eligible FII with largest deficit', () => {
  // Selic 11.5% -> Normal: WRLD11 30%, DIVD11 25%, FIIs 35% (MXRF11 15%, BTLG11 10%, SNEL11 10%), RF 10%
  // Portfolio R$ 100.000: FIIs total 26% (-9 p.p. -> Correção!), MXRF11 at 8% (-7pp, P/VP 1.04 BLOCKED), BTLG11 at 7% (-3pp, P/VP 0.95 OK), SNEL11 at 11% (+1pp, P/VP 0.94 OK)
  const carteira: CarteiraAtivoInput[] = [
    { ticker: 'WRLD11', cotas: 280 }, // 33.600
    { ticker: 'DIVD11', cotas: 284 }, // 28.400
    { ticker: 'MXRF11', cotas: 800 }, // 8.000 (8% vs 15% = -7pp, BLOCKED)
    { ticker: 'BTLG11', cotas: 70 }, // 7.000 (7% vs 10% = -3pp, ELIGIBLE)
    { ticker: 'SNEL11', cotas: 1100 }, // 11.000 (11% vs 10% = +1pp, ELIGIBLE)
    { ticker: 'RF', cotas: 1, saldoCents: 1200000 }, // 12.000
  ];

  const mercado: DadosMercadoMap = {
    ...baseMercado,
    MXRF11: { precoAtualCents: 1000, pvp: 1.04 },
    BTLG11: { precoAtualCents: 10000, pvp: 0.95 },
    SNEL11: { precoAtualCents: 1000, pvp: 0.94 },
  };

  const plano = calcularPlanoAporte(carteira, 305000, 11.5, mercado);
  assert.equal(plano.modoSelic, 'NORMAL');
  assert.equal(plano.modoOperacao, 'CORRECAO_BANDA_5PP');
  assert.equal(plano.ordens[0].ticker, 'BTLG11');
  assert.equal(plano.ordens[0].cotasInteiras, 30); // floor(3050 / 100) = 30
  assert.equal(plano.ordens[0].valorEstimadoCents, 300000);
  assert.equal(plano.trocoResidualCents, 5000); // R$ 50,00 residual
  assert.match(plano.ordens[0].motivo, /MXRF11 pulado por P\/VP 1,04/);
});

test('All 3 FIIs blocked by P/VP > 1.00 triggers fallback to next lagging block with clear warning', () => {
  const carteira: CarteiraAtivoInput[] = [
    { ticker: 'WRLD11', cotas: 240 }, // 28.800 (28.8% vs 30% -> -1.2pp)
    { ticker: 'DIVD11', cotas: 322 }, // 32.200 (32.2% vs 25%)
    { ticker: 'MXRF11', cotas: 1000 }, // 10.000
    { ticker: 'BTLG11', cotas: 80 }, // 8.000
    { ticker: 'SNEL11', cotas: 800 }, // 8.000 (FIIs total 26% vs 35% -> -9pp!)
    { ticker: 'RF', cotas: 1, saldoCents: 1300000 }, // 13.000 (13% vs 10%)
  ];

  const mercadoTodosCaros: DadosMercadoMap = {
    ...baseMercado,
    MXRF11: { precoAtualCents: 1000, pvp: 1.03 },
    BTLG11: { precoAtualCents: 10000, pvp: 1.05 },
    SNEL11: { precoAtualCents: 1000, pvp: 1.02 },
  };

  const plano = calcularPlanoAporte(carteira, 250000, 11.5, mercadoTodosCaros);
  assert.equal(plano.todosFiisBloqueadosPorPvp, true);
  assert.ok(plano.avisoFiisBloqueados);
  assert.equal(plano.ordens.some((o) => o.macroBlock === 'fiis'), false);
  // Should redirect to WRLD11 (next most lagging block)
  assert.equal(plano.ordens[0].ticker, 'WRLD11');
  assert.equal(plano.ordens[0].cotasInteiras, 20); // floor(2500 / 120) = 20
  assert.equal(plano.trocoResidualCents, 10000); // R$ 100 residual
});

test('Sweep remainder to RF directs residual change to RF cleanly', () => {
  const carteira: CarteiraAtivoInput[] = [
    { ticker: 'WRLD11', cotas: 200 }, // 24.000 (24% vs 30% -> -6pp -> Correção!)
    { ticker: 'DIVD11', cotas: 260 }, // 26.000
    { ticker: 'MXRF11', cotas: 1500 }, // 15.000
    { ticker: 'BTLG11', cotas: 120 }, // 12.000
    { ticker: 'SNEL11', cotas: 1100 }, // 11.000
    { ticker: 'RF', cotas: 1, saldoCents: 1200000 }, // 12.000
  ];

  const plano = calcularPlanoAporte(carteira, 250000, 11.5, baseMercado, {
    sweepRemainderToRf: true,
  });
  assert.equal(plano.trocoDirecionadoParaRf, true);
  assert.equal(plano.trocoResidualCents, 0);
  assert.equal(plano.totalInvestidoSugeridoCents, 250000);
  const rfSweep = plano.ordens.find((o) => o.ticker === 'RF');
  assert.ok(rfSweep);
  assert.equal(rfSweep!.valorEstimadoCents, 10000);
});

test('parseMarketCsv parses Google Sheets CSV with pt-BR decimals and ignores unknown tickers', () => {
  const csv = [
    'ticker;preco;pvp;ultimo_dividendo_cota;data_com',
    'WRLD11;"124,50";;0;',
    'DIVD11;"105,20";;"0,85";28/11/2026',
    'MXRF11;"10,12";"0,99";"0,10";30/11/2026',
    'PETR4;"38,00";"1,10";"1,20";10/11/2026', // outside fixed universe -> ignored
  ].join('\n');

  const { rows } = parseMarketCsv(csv);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].ticker, 'WRLD11');
  assert.equal(rows[0].precoCents, 12450);
  assert.equal(rows[1].ticker, 'DIVD11');
  assert.equal(rows[1].ultimoDividendoCotaCents, 85);
  assert.equal(rows[1].dataCom, '2026-11-28');
  assert.equal(rows[2].ticker, 'MXRF11');
  assert.equal(rows[2].pvp, 0.99);
});

test('parseMarketCsv handles user Motor_de_Aportes CSV with R$ prefix, NaN, R$ 0.00, RF, and CRLF', () => {
  const userCsv = [
    'ticker,preco,pvp,ultimo_dividendo_cota,data_com',
    'WRLD11,R$ 0.00,NaN,0.00,-',
    'DIVD11,R$ 56.72,NaN,0.00,28/12/2026',
    'MXRF11,R$ 8.50,0.95,0.00,30/12/2026',
    'BTLG11,R$ 95.90,0.91,0.00,15/12/2026',
    'SNEL11,R$ 6.68,0.86,0.00,15/12/2026',
    'RF,R$ 1.00,NaN,0.00,-',
  ].join('\r\n');

  const { rows, warnings } = parseMarketCsv(userCsv);
  assert.equal(rows.length, 4); // DIVD11, MXRF11, BTLG11, SNEL11 (WRLD11 has R$ 0.00 -> warned & skipped; RF ignored)
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /WRLD11.*R\$ 0,00/);

  const byTicker = new Map(rows.map((r) => [r.ticker, r]));
  assert.equal(byTicker.get('DIVD11')?.precoCents, 5672);
  assert.equal(byTicker.get('DIVD11')?.pvp, null);
  assert.equal(byTicker.get('DIVD11')?.dataCom, '2026-12-28');

  assert.equal(byTicker.get('MXRF11')?.precoCents, 850);
  assert.equal(byTicker.get('MXRF11')?.pvp, 0.95);
  assert.equal(byTicker.get('BTLG11')?.precoCents, 9590);
  assert.equal(byTicker.get('BTLG11')?.pvp, 0.91);
  assert.equal(byTicker.get('SNEL11')?.precoCents, 668);
  assert.equal(byTicker.get('SNEL11')?.pvp, 0.86);
});

test('normalizeGoogleSheetsCsvUrls converts /edit and /pubhtml links into CORS-friendly CSV URLs', () => {
  const editUrls = normalizeGoogleSheetsCsvUrls(
    'https://docs.google.com/spreadsheets/d/1AbCDefGhIjKlMnOpQrStUvWxYz/edit#gid=123456'
  );
  assert.equal(
    editUrls[0],
    'https://docs.google.com/spreadsheets/d/1AbCDefGhIjKlMnOpQrStUvWxYz/gviz/tq?tqx=out%3Acsv&gid=123456'
  );
  assert.equal(
    editUrls[1],
    'https://docs.google.com/spreadsheets/d/1AbCDefGhIjKlMnOpQrStUvWxYz/export?format=csv&gid=123456'
  );

  const pubHtmlUrls = normalizeGoogleSheetsCsvUrls(
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTestSheetId/pubhtml?gid=0&single=true'
  );
  assert.equal(
    pubHtmlUrls[0],
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTestSheetId/pub?gid=0&single=true&output=csv'
  );

  assert.equal(isHtmlResponse('<!DOCTYPE html><html><head></head></html>'), true);
  assert.equal(isHtmlResponse('ticker,preco,pvp\nDIVD11,56.72,NaN'), false);
});

