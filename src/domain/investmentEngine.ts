/**
 * Aureum — Motor Determinístico de Investimentos e Aportes Mensais
 *
 * Regras estritas (aritmética segura em centavos e arredondamento de 4 casas para cotas/percentuais):
 * 1. Universo fixo de 6 ativos em 4 blocos macro:
 *    - acoes_global: WRLD11 (acumulação, sem dividendos)
 *    - acoes_br:     DIVD11 (distribuição, retenção automática de 15% IR na fonte)
 *    - fiis:         MXRF11, BTLG11, SNEL11 (isentos de IR para PF; sujeitos ao filtro P/VP <= 1,00)
 *    - renda_fixa:   RF (Tesouro Direto / CDBs de longo prazo)
 * 2. Isolamento: Reserva de Emergência e Cofrinhos (100% CDI) nunca entram nos cálculos desta carteira.
 * 3. Gatilho da Selic: Selic <= 12,00% a.a. -> Modo Normal | Selic > 12,00% a.a. -> Modo Juros Altos.
 *    A troca de modo nunca recomenda vendas; apenas redireciona novos aportes.
 * 4. Topo do Funil:
 *    Caixa_Aporte = (0.33 * Renda_Mensal_Mes) + (0.50 * Dividendos_Liquidos_Mes) + (1.00 * Vendas_Remanejamento_Mes)
 * 5. Motor `calcularPlanoAporte`: banda de 5 p.p. nos 4 blocos macro, filtro P/VP <= 1,00 nos FIIs com fallback,
 *    e conversão em cotas inteiras com apuração explícita do troco residual.
 */

import {
  FixedPortfolioTicker,
  MacroBlockId,
  InvestmentAsset,
  MonthlyDividendRecord,
  InvestmentSaleRecord,
  Transaction,
} from '../types';

export const SELIC_HIGH_THRESHOLD = 12.0;
export const BAND_THRESHOLD_PP = 5.0;
export const FII_MAX_PVP = 1.0;
export const DIVD11_IR_RATE = 0.15;

export type SelicMode = 'NORMAL' | 'JUROS_ALTOS';

export interface FixedAssetSpec {
  ticker: FixedPortfolioTicker;
  name: string;
  macroBlock: MacroBlockId;
  isExchangeTraded: boolean;
  paysDividends: boolean;
  dividendTaxRate: number; // 0.15 for DIVD11, 0 for FIIs/others
  requiresPvpFilter: boolean;
}

export const FIXED_UNIVERSE: Record<FixedPortfolioTicker, FixedAssetSpec> = {
  WRLD11: {
    ticker: 'WRLD11',
    name: 'Investo FTSE Global ETF (Acumulação)',
    macroBlock: 'acoes_global',
    isExchangeTraded: true,
    paysDividends: false,
    dividendTaxRate: 0,
    requiresPvpFilter: false,
  },
  DIVD11: {
    ticker: 'DIVD11',
    name: 'It Now IDIV Dividendos ETF',
    macroBlock: 'acoes_br',
    isExchangeTraded: true,
    paysDividends: true,
    dividendTaxRate: DIVD11_IR_RATE,
    requiresPvpFilter: false,
  },
  MXRF11: {
    ticker: 'MXRF11',
    name: 'Maxi Renda FII (Papel)',
    macroBlock: 'fiis',
    isExchangeTraded: true,
    paysDividends: true,
    dividendTaxRate: 0,
    requiresPvpFilter: true,
  },
  BTLG11: {
    ticker: 'BTLG11',
    name: 'BTG Pactual Logística FII',
    macroBlock: 'fiis',
    isExchangeTraded: true,
    paysDividends: true,
    dividendTaxRate: 0,
    requiresPvpFilter: true,
  },
  SNEL11: {
    ticker: 'SNEL11',
    name: 'Suno Energias Limpas FII',
    macroBlock: 'fiis',
    isExchangeTraded: true,
    paysDividends: true,
    dividendTaxRate: 0,
    requiresPvpFilter: true,
  },
  RF: {
    ticker: 'RF',
    name: 'Tesouro Direto / CDBs Longo Prazo',
    macroBlock: 'renda_fixa',
    isExchangeTraded: false,
    paysDividends: false,
    dividendTaxRate: 0,
    requiresPvpFilter: false,
  },
};

export const FIXED_TICKER_ORDER: FixedPortfolioTicker[] = [
  'WRLD11',
  'DIVD11',
  'MXRF11',
  'BTLG11',
  'SNEL11',
  'RF',
];

export const MACRO_BLOCK_META: Record<
  MacroBlockId,
  { id: MacroBlockId; label: string; shortLabel: string; tickers: FixedPortfolioTicker[] }
> = {
  acoes_global: {
    id: 'acoes_global',
    label: 'Global',
    shortLabel: 'Global',
    tickers: ['WRLD11'],
  },
  acoes_br: {
    id: 'acoes_br',
    label: 'Ações BR',
    shortLabel: 'Ações BR',
    tickers: ['DIVD11'],
  },
  fiis: {
    id: 'fiis',
    label: 'FIIs',
    shortLabel: 'FIIs',
    tickers: ['MXRF11', 'BTLG11', 'SNEL11'],
  },
  renda_fixa: {
    id: 'renda_fixa',
    label: 'Renda Fixa',
    shortLabel: 'Renda Fixa',
    tickers: ['RF'],
  },
};

export const MACRO_BLOCK_ORDER: MacroBlockId[] = [
  'acoes_global',
  'acoes_br',
  'fiis',
  'renda_fixa',
];

export const TARGET_TABLES: Record<
  SelicMode,
  {
    blocks: Record<MacroBlockId, number>;
    assets: Record<FixedPortfolioTicker, number>;
  }
> = {
  NORMAL: {
    blocks: {
      acoes_global: 30,
      acoes_br: 25,
      fiis: 35,
      renda_fixa: 10,
    },
    assets: {
      WRLD11: 30,
      DIVD11: 25,
      MXRF11: 15,
      BTLG11: 10,
      SNEL11: 10,
      RF: 10,
    },
  },
  JUROS_ALTOS: {
    blocks: {
      acoes_global: 30,
      acoes_br: 20,
      fiis: 30,
      renda_fixa: 20,
    },
    assets: {
      WRLD11: 30,
      DIVD11: 20,
      MXRF11: 12,
      BTLG11: 9,
      SNEL11: 9,
      RF: 20,
    },
  },
};

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function round4(val: number): number {
  return Math.round((val + Number.EPSILON) * 10000) / 10000;
}

export function formatDateBR(isoDateOrTimestamp: string | null | undefined, includeTime = false): string {
  if (!isoDateOrTimestamp) return '—';
  // Handle YYYY-MM-DD safely without timezone drift
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDateOrTimestamp)) {
    const [y, m, d] = isoDateOrTimestamp.split('-');
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(isoDateOrTimestamp);
  if (isNaN(dt.getTime())) return '—';
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  if (!includeTime) return `${dd}/${mm}/${yyyy}`;
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function formatPctBR(pct: number, decimals = 2): string {
  return `${pct.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}

export function formatNumberBR(val: number, decimals = 2): string {
  return val.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function isFixedPortfolioTicker(ticker: string): ticker is FixedPortfolioTicker {
  return ticker in FIXED_UNIVERSE;
}

export function getSelicMode(selicAtual: number): SelicMode {
  return round4(selicAtual) > SELIC_HIGH_THRESHOLD ? 'JUROS_ALTOS' : 'NORMAL';
}

/**
 * Calcula provento bruto, IR retido (15% em DIVD11) e líquido em centavos inteiros.
 */
export function calcularProventoLiquido(
  ticker: FixedPortfolioTicker,
  grossTotalCents: number
): { grossCents: number; irWithheldCents: number; netCents: number } {
  const safeGross = Math.max(0, Math.round(grossTotalCents));
  const spec = FIXED_UNIVERSE[ticker];
  if (!spec.paysDividends || safeGross === 0) {
    return { grossCents: safeGross, irWithheldCents: 0, netCents: safeGross };
  }
  if (spec.dividendTaxRate > 0) {
    // DIVD11: provento_liquido = provento_bruto * 0.85 (exato em centavos inteiros)
    const netCents = Math.round(safeGross * (1 - spec.dividendTaxRate));
    const irWithheldCents = safeGross - netCents;
    return { grossCents: safeGross, irWithheldCents, netCents };
  }
  return { grossCents: safeGross, irWithheldCents: 0, netCents: safeGross };
}

export interface MonthlyDividendSummaryItem {
  ticker: FixedPortfolioTicker;
  shares: number;
  grossPerShareCents: number;
  grossTotalCents: number;
  irWithheldCents: number;
  netTotalCents: number;
  dataCom?: string;
  source: 'RECORD' | 'ESTIMATED_PER_SHARE';
}

export interface FunnelCalculationResult {
  monthYear: string;
  rendaExtratoCents: number;
  rendaBaseCents: number;
  isRendaSimulada: boolean;
  rendaAporteCents: number; // 33%
  dividendosBrutosCents: number;
  dividendosIrRetidoCents: number;
  dividendosLiquidosCents: number;
  dividendosAporteCents: number; // 50%
  dividendosRendaLivreCents: number; // outros 50% ("Renda Livre / Bolso")
  dividendosDetalhados: MonthlyDividendSummaryItem[];
  vendasRemanejamentoCents: number; // 100% das vendas marcadas
  vendasExcluidasCents: number;
  caixaAporteTotalCents: number;
}

/**
 * Calcula o Topo do Funil ("Caixa Disponível para Aporte") em centavos inteiros.
 * Caixa_Aporte = (0.33 * Renda_Mensal_Mes) + (0.50 * Dividendos_Liquidos_Mes) + (1.00 * Vendas_Remanejamento_Mes)
 */
export function calcularCaixaAporte(params: {
  monthYear: string; // YYYY-MM
  transactions: Transaction[];
  investments: InvestmentAsset[];
  dividendRecords: MonthlyDividendRecord[];
  salesRecords: InvestmentSaleRecord[];
  rendaSimuladaCents?: number | null;
}): FunnelCalculationResult {
  const {
    monthYear,
    transactions,
    investments,
    dividendRecords,
    salesRecords,
    rendaSimuladaCents,
  } = params;

  // 1. Renda mensal do extrato (apenas INCOME não estornadas no mês)
  const rendaExtratoCents = transactions
    .filter(
      (tx) =>
        tx.status !== 'VOIDED' &&
        tx.type === 'INCOME' &&
        tx.date.startsWith(monthYear)
    )
    .reduce((sum, tx) => sum + tx.amountCents, 0);

  const isRendaSimulada =
    rendaSimuladaCents !== null &&
    rendaSimuladaCents !== undefined &&
    rendaSimuladaCents >= 0;
  const rendaBaseCents = isRendaSimulada ? Math.round(rendaSimuladaCents!) : rendaExtratoCents;
  const rendaAporteCents = Math.round(rendaBaseCents * 0.33);

  // 2. Dividendos líquidos do mês (registros explícitos do mês ou fallback por div/cota * cotas atuais)
  const dividendosDetalhados: MonthlyDividendSummaryItem[] = [];
  const fixedAssetsMap = new Map<FixedPortfolioTicker, InvestmentAsset>();
  for (const inv of investments) {
    if (isFixedPortfolioTicker(inv.ticker)) {
      fixedAssetsMap.set(inv.ticker, inv);
    }
  }

  for (const ticker of FIXED_TICKER_ORDER) {
    const spec = FIXED_UNIVERSE[ticker];
    if (!spec.paysDividends) continue;

    const monthRecords = dividendRecords.filter(
      (r) => r.ticker === ticker && r.monthYear === monthYear
    );

    if (monthRecords.length > 0) {
      const grossTotal = monthRecords.reduce((s, r) => s + r.grossTotalCents, 0);
      const { grossCents, irWithheldCents, netCents } = calcularProventoLiquido(ticker, grossTotal);
      const latest = monthRecords[monthRecords.length - 1];
      dividendosDetalhados.push({
        ticker,
        shares: latest.sharesAtDataCom,
        grossPerShareCents: latest.grossPerShareCents,
        grossTotalCents: grossCents,
        irWithheldCents,
        netTotalCents: netCents,
        dataCom: latest.dataCom,
        source: 'RECORD',
      });
    } else {
      const asset = fixedAssetsMap.get(ticker);
      const perShare = asset?.lastDividendPerShareCents ?? 0;
      const qty = asset?.quantity ?? 0;
      if (perShare > 0 && qty > 0) {
        const grossTotal = Math.round(perShare * qty);
        const { grossCents, irWithheldCents, netCents } = calcularProventoLiquido(ticker, grossTotal);
        dividendosDetalhados.push({
          ticker,
          shares: qty,
          grossPerShareCents: perShare,
          grossTotalCents: grossCents,
          irWithheldCents,
          netTotalCents: netCents,
          dataCom: asset?.lastDividendDataCom,
          source: 'ESTIMATED_PER_SHARE',
        });
      }
    }
  }

  const dividendosBrutosCents = dividendosDetalhados.reduce((s, d) => s + d.grossTotalCents, 0);
  const dividendosIrRetidoCents = dividendosDetalhados.reduce((s, d) => s + d.irWithheldCents, 0);
  const dividendosLiquidosCents = dividendosDetalhados.reduce((s, d) => s + d.netTotalCents, 0);
  const dividendosAporteCents = Math.round(dividendosLiquidosCents * 0.5);
  const dividendosRendaLivreCents = dividendosLiquidosCents - dividendosAporteCents;

  // 3. Vendas de remanejamento (100% apenas das vendas marcadas com directToFunnel = true no mês)
  let vendasRemanejamentoCents = 0;
  let vendasExcluidasCents = 0;
  for (const sale of salesRecords) {
    if (!sale.date.startsWith(monthYear)) continue;
    if (sale.directToFunnel) {
      vendasRemanejamentoCents += sale.totalCents;
    } else {
      vendasExcluidasCents += sale.totalCents;
    }
  }

  const caixaAporteTotalCents =
    rendaAporteCents + dividendosAporteCents + vendasRemanejamentoCents;

  return {
    monthYear,
    rendaExtratoCents,
    rendaBaseCents,
    isRendaSimulada,
    rendaAporteCents,
    dividendosBrutosCents,
    dividendosIrRetidoCents,
    dividendosLiquidosCents,
    dividendosAporteCents,
    dividendosRendaLivreCents,
    dividendosDetalhados,
    vendasRemanejamentoCents,
    vendasExcluidasCents,
    caixaAporteTotalCents,
  };
}

// ============================================================================
// MOTOR DETERMINÍSTICO: calcularPlanoAporte
// ============================================================================

export interface CarteiraAtivoInput {
  ticker: FixedPortfolioTicker;
  cotas: number; // para RF, ignorado se saldoRfCents informado (ou 1)
  saldoCents?: number; // usado para RF diretamente em centavos
  custoAquisicaoCents?: number;
}

export interface DadosMercadoAtivo {
  precoAtualCents: number;
  pvp?: number | null; // relevante para FIIs
  ultimoDividendoCotaCents?: number;
  dataCom?: string;
}

export type DadosMercadoMap = Partial<Record<FixedPortfolioTicker, DadosMercadoAtivo>>;

export interface PosicaoAtivoCalculada {
  ticker: FixedPortfolioTicker;
  name: string;
  macroBlock: MacroBlockId;
  cotas: number;
  precoAtualCents: number;
  saldoCents: number;
  custoAquisicaoCents: number;
  atualPct: number; // 4 casas
  metaPct: number;
  desvioPp: number; // atualPct - metaPct (negativo = abaixo da meta)
  deficitPct: number; // metaPct - atualPct (positivo = atrasado)
  pvp: number | null;
  pvpBloqueado: boolean;
  isExchangeTraded: boolean;
}

export interface PosicaoBlocoCalculada {
  blockId: MacroBlockId;
  label: string;
  saldoCents: number;
  atualPct: number;
  metaPct: number;
  desvioPp: number; // atualPct - metaPct
  deficitPct: number; // metaPct - atualPct
  foraDaBanda5pp: boolean; // deficitPct > 5.0
  acimaDaBanda5pp: boolean; // atualPct - metaPct > 5.0
}

export interface OrdemSugerida {
  ticker: FixedPortfolioTicker;
  name: string;
  macroBlock: MacroBlockId;
  macroBlockLabel: string;
  isExchangeTraded: boolean;
  valorAlocadoCents: number;
  precoUnitarioCents: number;
  cotasInteiras: number; // 0 para RF (usa valorDiretoCents)
  valorEstimadoCents: number; // cotasInteiras * precoUnitarioCents (ou valorAlocadoCents para RF)
  trocoCents: number;
  motivo: string;
  isTrocoSweepRf?: boolean;
}

export interface PlanoAporteResultado {
  selicAtual: number;
  modoSelic: SelicMode;
  modoOperacao: 'CORRECAO_BANDA_5PP' | 'NORMAL' | 'SEM_CAIXA';
  patrimonioTotalCents: number;
  caixaAporteCents: number;
  blocos: PosicaoBlocoCalculada[];
  ativos: PosicaoAtivoCalculada[];
  ordens: OrdemSugerida[];
  totalInvestidoSugeridoCents: number;
  trocoResidualCents: number;
  trocoDirecionadoParaRf: boolean;
  todosFiisBloqueadosPorPvp: boolean;
  avisoFiisBloqueados: string | null;
}

export interface PlanoAporteOptions {
  maxAtivos?: 1 | 2 | 6;
  sweepRemainderToRf?: boolean;
}

/**
 * Converte InvestmentAsset[] do estado do app para CarteiraAtivoInput[] isolando estritamente
 * os 6 ativos fixos (Reserva de Emergência e Cofrinhos nunca entram).
 */
export function extractFixedPortfolioInputs(
  investments: InvestmentAsset[]
): { carteira: CarteiraAtivoInput[]; dadosMercado: DadosMercadoMap } {
  const byTicker = new Map<FixedPortfolioTicker, InvestmentAsset>();
  for (const asset of investments) {
    if (isFixedPortfolioTicker(asset.ticker)) {
      byTicker.set(asset.ticker, asset);
    }
  }

  const carteira: CarteiraAtivoInput[] = [];
  const dadosMercado: DadosMercadoMap = {};

  for (const ticker of FIXED_TICKER_ORDER) {
    const existing = byTicker.get(ticker);
    if (ticker === 'RF') {
      const saldoCents = existing
        ? Math.round(existing.quantity * existing.currentPriceCents)
        : 0;
      carteira.push({
        ticker: 'RF',
        cotas: 1,
        saldoCents,
        custoAquisicaoCents: existing?.costBasisCents ?? saldoCents,
      });
      dadosMercado.RF = {
        precoAtualCents: saldoCents,
      };
    } else {
      const cotas = existing ? round4(existing.quantity) : 0;
      const precoAtualCents = existing?.currentPriceCents ?? 0;
      carteira.push({
        ticker,
        cotas,
        custoAquisicaoCents: existing?.costBasisCents ?? 0,
      });
      dadosMercado[ticker] = {
        precoAtualCents,
        pvp: FIXED_UNIVERSE[ticker].requiresPvpFilter ? (existing?.pvp ?? null) : null,
        ultimoDividendoCotaCents: existing?.lastDividendPerShareCents ?? 0,
        dataCom: existing?.lastDividendDataCom,
      };
    }
  }

  return { carteira, dadosMercado };
}

/**
 * Função pura e determinística que calcula o plano mensal de aporte seguindo estritamente
 * as 5 etapas da especificação.
 */
export function calcularPlanoAporte(
  carteira: CarteiraAtivoInput[],
  caixaAporteCents: number,
  selicAtual: number,
  dadosMercado: DadosMercadoMap,
  options: PlanoAporteOptions = {}
): PlanoAporteResultado {
  const maxAtivos = options.maxAtivos ?? 2;
  const sweepRemainderToRf = options.sweepRemainderToRf ?? false;
  const safeCaixaCents = Math.max(0, Math.round(caixaAporteCents));

  // Etapa 1: Definir metas ativas pelo gatilho da Selic (> 12,00% -> Juros Altos)
  const modoSelic = getSelicMode(selicAtual);
  const targets = TARGET_TABLES[modoSelic];

  // Indexar carteira apenas para os 6 ativos fixos (regra estrita de isolamento)
  const carteiraMap = new Map<FixedPortfolioTicker, CarteiraAtivoInput>();
  for (const item of carteira) {
    if (isFixedPortfolioTicker(item.ticker)) {
      carteiraMap.set(item.ticker, item);
    }
  }

  // Etapa 2: Calcular posição atual em centavos
  const rawSaldos: Record<FixedPortfolioTicker, { cotas: number; precoCents: number; saldoCents: number; custoCents: number; pvp: number | null }> =
    {} as Record<FixedPortfolioTicker, { cotas: number; precoCents: number; saldoCents: number; custoCents: number; pvp: number | null }>;

  let patrimonioTotalCents = 0;

  for (const ticker of FIXED_TICKER_ORDER) {
    const spec = FIXED_UNIVERSE[ticker];
    const item = carteiraMap.get(ticker);
    const mkt = dadosMercado[ticker];

    if (!spec.isExchangeTraded) {
      // RF: saldo direto
      const saldoCents = Math.max(
        0,
        Math.round(
          item?.saldoCents !== undefined
            ? item.saldoCents
            : (item?.cotas ?? 0) * (mkt?.precoAtualCents ?? 0)
        )
      );
      rawSaldos[ticker] = {
        cotas: 1,
        precoCents: saldoCents,
        saldoCents,
        custoCents: item?.custoAquisicaoCents ?? saldoCents,
        pvp: null,
      };
      patrimonioTotalCents += saldoCents;
    } else {
      const cotas = Math.max(0, round4(item?.cotas ?? 0));
      const precoCents = Math.max(0, Math.round(mkt?.precoAtualCents ?? 0));
      const saldoCents = Math.round(cotas * precoCents);
      const pvp = spec.requiresPvpFilter && mkt?.pvp !== undefined ? mkt.pvp : null;
      rawSaldos[ticker] = {
        cotas,
        precoCents,
        saldoCents,
        custoCents: item?.custoAquisicaoCents ?? 0,
        pvp: pvp !== null ? round4(pvp) : null,
      };
      patrimonioTotalCents += saldoCents;
    }
  }

  // Posição de cada ativo individual
  const ativos: PosicaoAtivoCalculada[] = FIXED_TICKER_ORDER.map((ticker) => {
    const spec = FIXED_UNIVERSE[ticker];
    const r = rawSaldos[ticker];
    const atualPct =
      patrimonioTotalCents > 0 ? round4((r.saldoCents / patrimonioTotalCents) * 100) : 0;
    const metaPct = targets.assets[ticker];
    const desvioPp = round4(atualPct - metaPct);
    const deficitPct = round4(metaPct - atualPct);
    const pvpBloqueado = spec.requiresPvpFilter && r.pvp !== null && round4(r.pvp) > FII_MAX_PVP;

    return {
      ticker,
      name: spec.name,
      macroBlock: spec.macroBlock,
      cotas: r.cotas,
      precoAtualCents: r.precoCents,
      saldoCents: r.saldoCents,
      custoAquisicaoCents: r.custoCents,
      atualPct,
      metaPct,
      desvioPp,
      deficitPct,
      pvp: r.pvp,
      pvpBloqueado,
      isExchangeTraded: spec.isExchangeTraded,
    };
  });

  // Posição dos 4 blocos macro
  const blocos: PosicaoBlocoCalculada[] = MACRO_BLOCK_ORDER.map((blockId) => {
    const meta = MACRO_BLOCK_META[blockId];
    const saldoCents = meta.tickers.reduce((sum, t) => sum + rawSaldos[t].saldoCents, 0);
    const atualPct =
      patrimonioTotalCents > 0 ? round4((saldoCents / patrimonioTotalCents) * 100) : 0;
    const metaPct = targets.blocks[blockId];
    const desvioPp = round4(atualPct - metaPct);
    const deficitPct = round4(metaPct - atualPct);
    return {
      blockId,
      label: meta.label,
      saldoCents,
      atualPct,
      metaPct,
      desvioPp,
      deficitPct,
      foraDaBanda5pp: deficitPct > BAND_THRESHOLD_PP,
      acimaDaBanda5pp: desvioPp > BAND_THRESHOLD_PP,
    };
  });

  // Etapa 4 (pré-análise): Verificar elegibilidade dos FIIs (P/VP <= 1,00)
  const fiisAtivos = ativos
    .filter((a) => a.macroBlock === 'fiis')
    .sort((a, b) => b.deficitPct - a.deficitPct);
  const fiisElegiveis = fiisAtivos.filter((a) => !a.pvpBloqueado && a.precoAtualCents > 0);
  const fiisBloqueados = fiisAtivos.filter((a) => a.pvpBloqueado);
  const todosFiisBloqueadosPorPvp = fiisBloqueados.length === fiisAtivos.length && fiisAtivos.length > 0;

  if (safeCaixaCents <= 0) {
    return {
      selicAtual: round4(selicAtual),
      modoSelic,
      modoOperacao: 'SEM_CAIXA',
      patrimonioTotalCents,
      caixaAporteCents: 0,
      blocos,
      ativos,
      ordens: [],
      totalInvestidoSugeridoCents: 0,
      trocoResidualCents: 0,
      trocoDirecionadoParaRf: false,
      todosFiisBloqueadosPorPvp,
      avisoFiisBloqueados: todosFiisBloqueadosPorPvp
        ? `Todos os FIIs estão com P/VP acima de 1,00 (${fiisBloqueados.map((f) => `${f.ticker}: ${formatNumberBR(f.pvp ?? 0, 2)}`).join(', ')}).`
        : null,
    };
  }

  // Helper: resolve qual ativo comprar dado um bloco macro
  const resolveAssetForBlock = (
    blockId: MacroBlockId
  ): { ativo: PosicaoAtivoCalculada; detalheFii?: string } | null => {
    if (blockId === 'fiis') {
      if (fiisElegiveis.length === 0) return null;
      const chosen = fiisElegiveis[0];
      // Checar se algum FII com déficit MAIOR (ou bloqueado) foi pulado
      const puladosAntes = fiisAtivos.filter(
        (f) => f.pvpBloqueado && f.deficitPct >= chosen.deficitPct
      );
      const puladosGeral = puladosAntes.length > 0 ? puladosAntes : fiisBloqueados;
      const detalheFii =
        puladosGeral.length > 0
          ? `${chosen.ticker} escolhido (P/VP ${formatNumberBR(chosen.pvp ?? 0, 2)}); ${puladosGeral
              .map((p) => `${p.ticker} pulado por P/VP ${formatNumberBR(p.pvp ?? 0, 2)}`)
              .join(', ')}`
          : `${chosen.ticker} escolhido por maior déficit nos FIIs (P/VP ${formatNumberBR(chosen.pvp ?? 0, 2)})`;
      return { ativo: chosen, detalheFii };
    }

    const ticker = MACRO_BLOCK_META[blockId].tickers[0];
    const ativo = ativos.find((a) => a.ticker === ticker)!;
    // Para ativos de bolsa sem preço cadastrado, não dá para comprar cotas
    if (ativo.isExchangeTraded && ativo.precoAtualCents <= 0) return null;
    return { ativo };
  };

  // Etapa 3: Checar a banda de 5 pontos percentuais nos 4 blocos macro
  const blocosOrdenadosPorDeficit = [...blocos].sort((a, b) => b.deficitPct - a.deficitPct);
  const blocosEmCorrecao = blocosOrdenadosPorDeficit.filter((b) => b.foraDaBanda5pp);
  const modoOperacao: 'CORRECAO_BANDA_5PP' | 'NORMAL' =
    blocosEmCorrecao.length > 0 ? 'CORRECAO_BANDA_5PP' : 'NORMAL';

  let avisoFiisBloqueados: string | null = null;
  const fiiBloco = blocos.find((b) => b.blockId === 'fiis')!;
  const fiiPrecisavaAporte =
    modoOperacao === 'CORRECAO_BANDA_5PP'
      ? fiiBloco.foraDaBanda5pp
      : fiiBloco.deficitPct > 0;

  if (todosFiisBloqueadosPorPvp && fiiPrecisavaAporte) {
    avisoFiisBloqueados = `Bloco FIIs pulado neste mês: todos os 3 FIIs estão com P/VP > 1,00 (${fiisBloqueados
      .map((f) => `${f.ticker} ${formatNumberBR(f.pvp ?? 0, 2)}`)
      .join(' · ')}). Valor redirecionado para o próximo bloco mais atrasado.`;
  } else if (todosFiisBloqueadosPorPvp) {
    avisoFiisBloqueados = `Todos os FIIs estão bloqueados por P/VP > 1,00 (${fiisBloqueados
      .map((f) => `${f.ticker} ${formatNumberBR(f.pvp ?? 0, 2)}`)
      .join(' · ')}).`;
  }

  // Mapa de alocações em centavos por bloco selecionado
  const alocacoes: {
    block: PosicaoBlocoCalculada;
    ativo: PosicaoAtivoCalculada;
    valorAlocadoCents: number;
    motivo: string;
  }[] = [];

  if (modoOperacao === 'CORRECAO_BANDA_5PP') {
    let caixaRestante = safeCaixaCents;
    const totalPosAporte = patrimonioTotalCents + safeCaixaCents;

    // 1. Primeiro, atender blocos fora da banda (> 5 p.p. abaixo da meta) em ordem de maior déficit
    for (const bloco of blocosEmCorrecao) {
      if (caixaRestante <= 0) break;
      const resolved = resolveAssetForBlock(bloco.blockId);
      if (!resolved) continue; // ex: FIIs todos bloqueados -> pula para próximo bloco

      // Quanto é necessário para trazer o bloco de volta para a fronteira da banda (meta - 5 p.p.)
      const floorRatio = Math.max(0, (bloco.metaPct - BAND_THRESHOLD_PP) / 100);
      const alvoMinimoCents = Math.ceil(floorRatio * totalPosAporte);
      const necessarioParaBandaCents = Math.max(0, alvoMinimoCents - bloco.saldoCents);

      // Se estamos com carteira zerada ou há apenas este bloco em correção e o resto não excede a banda,
      // alocar o necessário para zerar o excesso da banda; se sobrar, continua para o próximo bloco atrasado.
      const alocado = Math.min(caixaRestante, Math.max(necessarioParaBandaCents, 1));
      const motivoBase = `Bloco ${bloco.label} está ${formatNumberBR(bloco.desvioPp, 1)} p.p. abaixo da meta (gatilho >5 p.p.)`;
      const motivo = resolved.detalheFii ? `${motivoBase} — ${resolved.detalheFii}` : motivoBase;

      alocacoes.push({
        block: bloco,
        ativo: resolved.ativo,
        valorAlocadoCents: alocado,
        motivo,
      });
      caixaRestante -= alocado;
    }

    // 2. Se ainda sobrar caixa após trazer todos os blocos críticos de volta para dentro da banda de 5 p.p.
    if (caixaRestante > 0) {
      // Buscar próximo bloco mais atrasado que ainda pode receber (preferindo já alocados ou próximos com déficit)
      const candidatosRestantes = blocosOrdenadosPorDeficit.filter((b) => resolveAssetForBlock(b.blockId) !== null);
      for (const bloco of candidatosRestantes) {
        if (caixaRestante <= 0) break;
        const resolved = resolveAssetForBlock(bloco.blockId)!;
        const existingIdx = alocacoes.findIndex((a) => a.ativo.ticker === resolved.ativo.ticker);
        if (existingIdx >= 0) {
          alocacoes[existingIdx].valorAlocadoCents += caixaRestante;
          caixaRestante = 0;
          break;
        }
        if (alocacoes.length < maxAtivos) {
          const motivoBase =
            bloco.deficitPct > 0
              ? `Saldo excedente direcionado ao próximo bloco atrasado (${bloco.label}: ${formatNumberBR(bloco.desvioPp, 1)} p.p.)`
              : `Saldo excedente direcionado a ${bloco.label}`;
          alocacoes.push({
            block: bloco,
            ativo: resolved.ativo,
            valorAlocadoCents: caixaRestante,
            motivo: resolved.detalheFii ? `${motivoBase} — ${resolved.detalheFii}` : motivoBase,
          });
          caixaRestante = 0;
          break;
        }
      }
      // Se ainda restou (porque atingiu maxAtivos), concentra no primeiro bloco já escolhido
      if (caixaRestante > 0 && alocacoes.length > 0) {
        alocacoes[0].valorAlocadoCents += caixaRestante;
        caixaRestante = 0;
      }
    }
  } else {
    // MODO NORMAL: todos os blocos dentro de ±5 p.p.
    // Direcionar para os 1 ou 2 blocos (ou maxAtivos) com maior déficit positivo
    const elegiveisPositivos = blocosOrdenadosPorDeficit
      .filter((b) => b.deficitPct > 0 && resolveAssetForBlock(b.blockId) !== null)
      .slice(0, maxAtivos);

    const selecionados =
      elegiveisPositivos.length > 0
        ? elegiveisPositivos
        : blocosOrdenadosPorDeficit
            .filter((b) => resolveAssetForBlock(b.blockId) !== null)
            .slice(0, Math.min(1, maxAtivos));

    const somaDeficits = selecionados.reduce((s, b) => s + Math.max(0.01, b.deficitPct), 0);
    let distribuido = 0;

    selecionados.forEach((bloco, idx) => {
      const resolved = resolveAssetForBlock(bloco.blockId)!;
      const isLast = idx === selecionados.length - 1;
      const peso = somaDeficits > 0 ? Math.max(0.01, bloco.deficitPct) / somaDeficits : 1 / selecionados.length;
      const valorAlocadoCents = isLast
        ? safeCaixaCents - distribuido
        : Math.round(safeCaixaCents * peso);
      distribuido += valorAlocadoCents;

      const motivoBase =
        bloco.deficitPct > 0
          ? `Bloco ${bloco.label} está ${formatNumberBR(bloco.desvioPp, 1)} p.p. da meta (Modo Normal)`
          : `Manutenção de proporção em ${bloco.label} (Modo Normal)`;
      const motivo = resolved.detalheFii ? `${motivoBase} — ${resolved.detalheFii}` : motivoBase;

      if (valorAlocadoCents > 0) {
        alocacoes.push({
          block: bloco,
          ativo: resolved.ativo,
          valorAlocadoCents,
          motivo,
        });
      }
    });
  }

  // Etapa 5: Conversão em ordens reais (cotas inteiras para bolsa + troco residual)
  const ordens: OrdemSugerida[] = [];
  let totalInvestidoSugeridoCents = 0;
  let trocoResidualCents = 0;

  for (const item of alocacoes) {
    if (item.ativo.isExchangeTraded) {
      const preco = item.ativo.precoAtualCents;
      const cotasInteiras = preco > 0 ? Math.floor(item.valorAlocadoCents / preco) : 0;
      const valorEstimadoCents = cotasInteiras * preco;
      const trocoCents = item.valorAlocadoCents - valorEstimadoCents;
      totalInvestidoSugeridoCents += valorEstimadoCents;
      trocoResidualCents += trocoCents;

      ordens.push({
        ticker: item.ativo.ticker,
        name: item.ativo.name,
        macroBlock: item.block.blockId,
        macroBlockLabel: item.block.label,
        isExchangeTraded: true,
        valorAlocadoCents: item.valorAlocadoCents,
        precoUnitarioCents: preco,
        cotasInteiras,
        valorEstimadoCents,
        trocoCents,
        motivo: item.motivo,
      });
    } else {
      // RF: sem arredondamento de cotas inteiras
      totalInvestidoSugeridoCents += item.valorAlocadoCents;
      ordens.push({
        ticker: item.ativo.ticker,
        name: item.ativo.name,
        macroBlock: item.block.blockId,
        macroBlockLabel: item.block.label,
        isExchangeTraded: false,
        valorAlocadoCents: item.valorAlocadoCents,
        precoUnitarioCents: item.valorAlocadoCents,
        cotasInteiras: 0,
        valorEstimadoCents: item.valorAlocadoCents,
        trocoCents: 0,
        motivo: item.motivo,
      });
    }
  }

  // Opcional: direcionar o troco residual para Renda Fixa (RF)
  let trocoDirecionadoParaRf = false;
  if (sweepRemainderToRf && trocoResidualCents > 0) {
    const existingRf = ordens.find((o) => o.ticker === 'RF');
    if (existingRf) {
      existingRf.valorAlocadoCents += trocoResidualCents;
      existingRf.valorEstimadoCents += trocoResidualCents;
      existingRf.precoUnitarioCents = existingRf.valorEstimadoCents;
      existingRf.motivo = `${existingRf.motivo} (+ troco residual incorporado)`;
    } else {
      ordens.push({
        ticker: 'RF',
        name: FIXED_UNIVERSE.RF.name,
        macroBlock: 'renda_fixa',
        macroBlockLabel: MACRO_BLOCK_META.renda_fixa.label,
        isExchangeTraded: false,
        valorAlocadoCents: trocoResidualCents,
        precoUnitarioCents: trocoResidualCents,
        cotasInteiras: 0,
        valorEstimadoCents: trocoResidualCents,
        trocoCents: 0,
        motivo: 'Troco residual de cotas inteiras direcionado para Renda Fixa',
        isTrocoSweepRf: true,
      });
    }
    totalInvestidoSugeridoCents += trocoResidualCents;
    trocoResidualCents = 0;
    trocoDirecionadoParaRf = true;
  }

  return {
    selicAtual: round4(selicAtual),
    modoSelic,
    modoOperacao,
    patrimonioTotalCents,
    caixaAporteCents: safeCaixaCents,
    blocos,
    ativos,
    ordens,
    totalInvestidoSugeridoCents,
    trocoResidualCents,
    trocoDirecionadoParaRf,
    todosFiisBloqueadosPorPvp,
    avisoFiisBloqueados,
  };
}
