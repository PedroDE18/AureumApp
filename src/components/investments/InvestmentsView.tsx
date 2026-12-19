import React, { useState, useMemo } from 'react';
import {
  RefreshCw,
  SlidersHorizontal,
  Plus,
  Check,
  AlertTriangle,
  Edit3,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  ArrowRight,
} from 'lucide-react';
import { AppState } from '../../services/storage';
import {
  FixedPortfolioTicker,
  InvestmentEngineSettings,
  ValuationSource,
} from '../../types';
import { formatCurrency, parseCurrencyToCents } from '../../domain/financial';
import {
  FIXED_UNIVERSE,
  MACRO_BLOCK_META,
  calcularCaixaAporte,
  calcularPlanoAporte,
  extractFixedPortfolioInputs,
  formatDateBR,
  formatNumberBR,
  formatPctBR,
  OrdemSugerida,
} from '../../domain/investmentEngine';
import { buildInvestmentsFlowGraph } from '../../domain/flowGraph';
import { parseFlexibleDecimal } from '../../services/marketDataService';
import { InvestmentsFlowGraph } from './InvestmentsFlowGraph';
import {
  InvestmentOperationModal,
  OperationModalTab,
  OperationSubmitPayload,
} from './InvestmentOperationModal';
import { MarketSettingsModal } from './MarketSettingsModal';
import { TabType } from '../Navigation';

export interface InlineAssetOverride {
  priceCents?: number;
  pvp?: number | null;
  lastDividendPerShareCents?: number;
  provenanceSource?: ValuationSource;
}

interface InvestmentsViewProps {
  state: AppState;
  onUpdateAssetInline: (ticker: FixedPortfolioTicker, updates: InlineAssetOverride) => void;
  onUpdateEngineSettings: (updates: Partial<InvestmentEngineSettings>) => void;
  onSyncMarketData: (overrideCsvUrl?: string) => Promise<void>;
  onImportMarketCsvText: (csvText: string) => { ok: boolean; message: string };
  onRecordOperation: (payload: OperationSubmitPayload) => void;
  onConfirmContributionPlan: (ordens: OrdemSugerida[], dateIso: string) => void;
  onNavigateTab?: (tab: TabType) => void;
  isSyncingMarket?: boolean;
}

type InlineEditField = 'PRICE' | 'PVP' | 'DIVIDEND';

export const InvestmentsView: React.FC<InvestmentsViewProps> = ({
  state,
  onUpdateAssetInline,
  onUpdateEngineSettings,
  onSyncMarketData,
  onImportMarketCsvText,
  onRecordOperation,
  onConfirmContributionPlan,
  onNavigateTab,
  isSyncingMarket = false,
}) => {
  const now = new Date();
  const currentMonthYear = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const todayIso = now.toISOString().slice(0, 10);

  // Simulation state for Top of Funnel monthly income (does NOT mutate ledger)
  const [simulatedIncomeInput, setSimulatedIncomeInput] = useState<string>('');
  const [isEditingIncomeSim, setIsEditingIncomeSim] = useState(false);

  // Quick inline Selic edit
  const [isEditingSelic, setIsEditingSelic] = useState(false);
  const [selicDraft, setSelicDraft] = useState('');

  // Inline table cell edit (Preço, P/VP, Dividendo/cota)
  const [editingCell, setEditingCell] = useState<{
    ticker: FixedPortfolioTicker;
    field: InlineEditField;
  } | null>(null);
  const [cellDraft, setCellDraft] = useState('');

  // Modals & Flow Graph disclosure
  const [opModalOpen, setOpModalOpen] = useState(false);
  const [opModalTab, setOpModalTab] = useState<OperationModalTab>('BUY');
  const [opModalTicker, setOpModalTicker] = useState<FixedPortfolioTicker | undefined>(undefined);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [showFlowGraph, setShowFlowGraph] = useState(false);

  const simulatedIncomeCents = useMemo(() => {
    if (!simulatedIncomeInput.trim()) return null;
    const cents = parseCurrencyToCents(simulatedIncomeInput);
    return cents >= 0 ? cents : null;
  }, [simulatedIncomeInput]);

  // 1. Top of Funnel Calculation
  const funnel = useMemo(
    () =>
      calcularCaixaAporte({
        monthYear: currentMonthYear,
        transactions: state.transactions,
        investments: state.investments,
        dividendRecords: state.monthlyDividends,
        salesRecords: state.investmentSales,
        rendaSimuladaCents: simulatedIncomeCents,
      }),
    [
      currentMonthYear,
      state.transactions,
      state.investments,
      state.monthlyDividends,
      state.investmentSales,
      simulatedIncomeCents,
    ]
  );

  // 2. Pure Deterministic Contribution Engine
  const { carteira, dadosMercado } = useMemo(
    () => extractFixedPortfolioInputs(state.investments),
    [state.investments]
  );

  const plano = useMemo(
    () =>
      calcularPlanoAporte(
        carteira,
        funnel.caixaAporteTotalCents,
        state.investmentEngine.selicAnnualPct,
        dadosMercado,
        {
          maxAtivos: state.investmentEngine.maxAssetsPerMonth,
          sweepRemainderToRf: state.investmentEngine.sweepRemainderToRf,
        }
      ),
    [
      carteira,
      funnel.caixaAporteTotalCents,
      state.investmentEngine.selicAnnualPct,
      state.investmentEngine.maxAssetsPerMonth,
      state.investmentEngine.sweepRemainderToRf,
      dadosMercado,
    ]
  );

  // Segregated Emergency Fund & Cofrinhos (STRICTLY OUTSIDE PORTFOLIO ALLOCATION)
  const segregatedShortTermCents = useMemo(
    () => state.goals.reduce((sum, g) => sum + g.currentCents, 0),
    [state.goals]
  );

  // Cost basis & unrealized gain for the fixed 6-asset portfolio
  const totalCostBasisCents = useMemo(
    () => plano.ativos.reduce((s, a) => s + a.custoAquisicaoCents, 0),
    [plano.ativos]
  );
  const unrealizedGainCents = plano.patrimonioTotalCents - totalCostBasisCents;
  const unrealizedReturnPct =
    totalCostBasisCents > 0 ? (unrealizedGainCents / totalCostBasisCents) * 100 : 0;

  // Dividend lookup by ticker for Table column
  const dividendByTicker = useMemo(() => {
    const map = new Map<FixedPortfolioTicker, (typeof funnel.dividendosDetalhados)[number]>();
    funnel.dividendosDetalhados.forEach((d) => map.set(d.ticker, d));
    return map;
  }, [funnel.dividendosDetalhados]);

  // Flow graph data (strictly on the fixed investments)
  const flowData = useMemo(
    () => buildInvestmentsFlowGraph(state.investments),
    [state.investments]
  );

  // Inline Edit Handlers
  const startCellEdit = (
    ticker: FixedPortfolioTicker,
    field: InlineEditField,
    currentVal: string
  ) => {
    setEditingCell({ ticker, field });
    setCellDraft(currentVal);
  };

  const commitCellEdit = () => {
    if (!editingCell) return;
    const { ticker, field } = editingCell;
    if (field === 'PRICE') {
      const cents = parseCurrencyToCents(cellDraft);
      if (cents > 0) {
        onUpdateAssetInline(ticker, { priceCents: cents, provenanceSource: 'MANUAL' });
      }
    } else if (field === 'PVP') {
      const val = parseFlexibleDecimal(cellDraft);
      if (val !== null && val > 0 && val < 20) {
        onUpdateAssetInline(ticker, { pvp: val, provenanceSource: 'MANUAL' });
      }
    } else if (field === 'DIVIDEND') {
      const cents = parseCurrencyToCents(cellDraft);
      if (cents >= 0) {
        onUpdateAssetInline(ticker, {
          lastDividendPerShareCents: cents,
          provenanceSource: 'MANUAL',
        });
      }
    }
    setEditingCell(null);
    setCellDraft('');
  };

  const commitSelicInline = () => {
    const parsed = parseFlexibleDecimal(selicDraft);
    if (parsed !== null && parsed > 0 && parsed <= 50) {
      onUpdateEngineSettings({
        selicAnnualPct: parsed,
        selicSource: 'MANUAL',
        selicUpdatedAt: new Date().toISOString(),
      });
    }
    setIsEditingSelic(false);
  };

  const openOpModal = (tab: OperationModalTab, ticker?: FixedPortfolioTicker) => {
    setOpModalTab(tab);
    setOpModalTicker(ticker);
    setOpModalOpen(true);
  };

  const isHighRates = plano.modoSelic === 'JUROS_ALTOS';
  const executableOrders = plano.ordens.filter((o) =>
    o.isExchangeTraded ? o.cotasInteiras > 0 : o.valorEstimadoCents > 0
  );

  return (
    <div className="space-y-8 pb-24 md:pb-8 animate-swiss">
      {/* ===================================================================== */}
      {/* BLOCO 1: HEADER DE STATUS & RESUMO DO PATRIMÔNIO INVESTIDO            */}
      {/* ===================================================================== */}
      <section className="space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F5]">
              Investimentos & Motor de Aportes
            </h1>

            {/* Status line: Selic trigger mode + last sync timestamp */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
              {isEditingSelic ? (
                <div className="inline-flex items-center gap-1.5">
                  <label htmlFor="inline-selic-input" className="text-[#6E6E73] dark:text-[#8E8E93]">
                    Selic (% a.a.):
                  </label>
                  <input
                    id="inline-selic-input"
                    type="text"
                    value={selicDraft}
                    onChange={(e) => setSelicDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitSelicInline();
                      if (e.key === 'Escape') setIsEditingSelic(false);
                    }}
                    autoFocus
                    className="w-20 px-2 py-1 rounded border border-[#111111] dark:border-[#F5F5F5] bg-white dark:bg-[#18181B] font-mono tabular-nums text-xs text-[#111111] dark:text-[#F5F5F5]"
                  />
                  <button
                    type="button"
                    onClick={commitSelicInline}
                    aria-label="Salvar Selic"
                    className="px-2 py-1 rounded bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
                  >
                    OK
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSelicDraft(formatNumberBR(state.investmentEngine.selicAnnualPct, 2));
                    setIsEditingSelic(true);
                  }}
                  title="Clique para editar manualmente a Taxa Selic"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-mono text-xs font-medium transition-colors cursor-pointer ${
                    isHighRates
                      ? 'bg-[#FEF3C7]/60 dark:bg-[#78350F]/25 border-[#F59E0B]/40 text-[#92400E] dark:text-[#FBBF24]'
                      : 'bg-[#DCFCE7]/60 dark:bg-[#14532D]/25 border-[#16A34A]/40 text-[#166534] dark:text-[#4ADE80]'
                  }`}
                >
                  <span>
                    Selic {formatPctBR(state.investmentEngine.selicAnnualPct, 2)} →{' '}
                    {isHighRates ? 'Modo Juros Altos' : 'Modo Normal'}
                  </span>
                  <Edit3 className="w-3 h-3 opacity-70" />
                </button>
              )}

              <span className="hidden sm:inline text-[#98989D] dark:text-[#52525B]" aria-hidden="true">
                ·
              </span>

              <span className="font-mono text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                Atualizado em {formatDateBR(state.investmentEngine.lastMarketSyncAt, true)}
              </span>
            </div>
          </div>

          {/* Primary Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F0F0EC] dark:hover:bg-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#6E6E73] dark:text-[#8E8E93]" />
              <span>Fontes & Sheets</span>
            </button>

            <button
              type="button"
              onClick={() => onSyncMarketData()}
              disabled={isSyncingMarket}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F0F0EC] dark:hover:bg-[#18181B] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingMarket ? 'animate-spin' : ''}`} />
              <span>{isSyncingMarket ? 'Sincronizando...' : 'Sincronizar Cotações'}</span>
            </button>

            <button
              type="button"
              onClick={() => openOpModal('BUY')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Registrar Operação</span>
            </button>
          </div>
        </div>

        {/* Discreet Market Sync Warning (No Silent Mock Data Rule) */}
        {state.investmentEngine.lastMarketSyncError && (
          <div className="flex items-start gap-2.5 px-4 py-3 rounded-lg bg-[#FEF3C7]/40 dark:bg-[#291E08]/50 border border-[#F59E0B]/30 text-xs text-[#92400E] dark:text-[#FCD34D]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{state.investmentEngine.lastMarketSyncError}</span>
          </div>
        )}

        {/* Patrimônio Investido vs Segregated Emergency/Cofrinhos Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-5">
            <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
              Patrimônio Investido (6 Ativos)
            </span>
            <div className="text-2xl font-semibold text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums mt-2">
              {formatCurrency(plano.patrimonioTotalCents)}
            </div>
            <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mt-1 block">
              Base exclusiva dos percentuais da carteira
            </span>
          </div>

          <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-5">
            <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
              Custo de Aquisição
            </span>
            <div className="text-2xl font-semibold text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums mt-2">
              {formatCurrency(totalCostBasisCents)}
            </div>
            <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mt-1 block">
              Capital alocado na estratégia
            </span>
          </div>

          <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-5">
            <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
              Resultado Não-Realizado
            </span>
            <div
              className={`text-2xl font-semibold font-mono tabular-nums mt-2 ${
                unrealizedGainCents >= 0
                  ? 'text-[#166534] dark:text-[#4ADE80]'
                  : 'text-[#991B1B] dark:text-[#F87171]'
              }`}
            >
              {unrealizedGainCents >= 0 ? '+' : ''}
              {formatCurrency(unrealizedGainCents)}
            </div>
            <span className="text-[11px] font-mono tabular-nums text-[#6E6E73] dark:text-[#8E8E93] mt-1 block">
              Retorno: {unrealizedReturnPct >= 0 ? '+' : ''}
              {formatPctBR(unrealizedReturnPct, 2)}
            </span>
          </div>

          {/* Strictly Segregated Emergency Reserve & Cofrinhos */}
          <div className="bg-[#F7F7F5] dark:bg-[#121214] border border-dashed border-[#D4D4CE] dark:border-[#2E2E33] rounded-xl p-5 flex flex-col justify-between">
            <div>
              <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
                Reserva & Cofrinhos (Isolados)
              </span>
              <div className="text-xl font-semibold text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums mt-2">
                {formatCurrency(segregatedShortTermCents)}
              </div>
            </div>
            <div className="flex items-center justify-between mt-2">
              <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                100% CDI · fora das metas
              </span>
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('planning')}
                  className="text-[11px] font-medium text-[#111111] dark:text-[#F5F5F5] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <span>Metas</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* BLOCOS 2 & 3: TOPO DO FUNIL + PLANO DE COMPRA SUGERIDO                */}
      {/* ===================================================================== */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* BLOCO 2: CARD "TOPO DO FUNIL (APORTE DO MÊS)" */}
        <div className="xl:col-span-5 bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-2 pb-4 border-b border-[#E5E5E0] dark:border-[#222225]">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#111111] dark:text-[#F5F5F5]">
                Topo do Funil (Aporte do Mês)
              </h2>
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5">
                33% Renda + 50% Dividendos Líquidos + 100% Vendas
              </p>
            </div>
            <span className="font-mono text-xs text-[#6E6E73] dark:text-[#8E8E93] shrink-0">
              {currentMonthYear.split('-').reverse().join('/')}
            </span>
          </div>

          <div className="space-y-4 text-sm">
            {/* 1. 33% Renda do Mês */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-[#111111] dark:text-[#F5F5F5]">
                    33% Renda Mensal
                  </span>
                  {funnel.isRendaSimulada && (
                    <span className="text-[11px] font-mono text-[#B45309] dark:text-[#FBBF24]">
                      (Simulado)
                    </span>
                  )}
                </div>
                <span className="font-mono tabular-nums font-semibold text-[#111111] dark:text-[#F5F5F5]">
                  {formatCurrency(funnel.rendaAporteCents)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs text-[#6E6E73] dark:text-[#8E8E93]">
                {isEditingIncomeSim ? (
                  <div className="flex items-center gap-1.5 w-full">
                    <input
                      type="text"
                      aria-label="Simular renda mensal em reais"
                      value={simulatedIncomeInput}
                      onChange={(e) => setSimulatedIncomeInput(e.target.value)}
                      placeholder={(funnel.rendaExtratoCents / 100).toFixed(2).replace('.', ',')}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'Escape') setIsEditingIncomeSim(false);
                      }}
                      autoFocus
                      className="flex-1 px-2.5 py-1 rounded border border-[#111111] dark:border-[#F5F5F5] bg-[#F7F7F5] dark:bg-[#18181B] font-mono tabular-nums text-xs text-[#111111] dark:text-[#F5F5F5]"
                    />
                    <button
                      type="button"
                      onClick={() => setIsEditingIncomeSim(false)}
                      className="px-2.5 py-1 rounded bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
                    >
                      Aplicar
                    </button>
                  </div>
                ) : (
                  <>
                    <span className="font-mono tabular-nums">
                      Base: {formatCurrency(funnel.rendaBaseCents)}
                      {funnel.isRendaSimulada && ` (extrato: ${formatCurrency(funnel.rendaExtratoCents)})`}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      {funnel.isRendaSimulada && (
                        <button
                          type="button"
                          onClick={() => setSimulatedIncomeInput('')}
                          aria-label="Restaurar renda do extrato"
                          className="inline-flex items-center gap-1 text-[#6E6E73] hover:text-[#111111] dark:hover:text-white cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Extrato</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSimulatedIncomeInput(
                            (funnel.rendaBaseCents / 100).toFixed(2).replace('.', ',')
                          );
                          setIsEditingIncomeSim(true);
                        }}
                        className="text-[#111111] dark:text-[#F5F5F5] hover:underline font-medium cursor-pointer"
                      >
                        Simular renda
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="border-t border-[#E5E5E0] dark:border-[#222225]" />

            {/* 2. 50% Dividendos Líquidos */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#111111] dark:text-[#F5F5F5]">
                  50% Dividendos Líquidos
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#111111] dark:text-[#F5F5F5]">
                  {formatCurrency(funnel.dividendosAporteCents)}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[#6E6E73] dark:text-[#8E8E93]">
                <span className="font-mono tabular-nums">
                  Líquido total: {formatCurrency(funnel.dividendosLiquidosCents)}
                  {funnel.dividendosIrRetidoCents > 0 &&
                    ` (IR DIVD11 retido: ${formatCurrency(funnel.dividendosIrRetidoCents)})`}
                </span>
                <button
                  type="button"
                  onClick={() => openOpModal('DIVIDEND')}
                  className="text-[#111111] dark:text-[#F5F5F5] hover:underline font-medium cursor-pointer"
                >
                  + Provento
                </button>
              </div>
              {/* Discreet indicator for the other 50% ("Renda Livre / Bolso") */}
              <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#161618] text-xs">
                <span className="text-[#6E6E73] dark:text-[#8E8E93]">
                  Outros 50% — Renda Livre / Bolso
                </span>
                <span className="font-mono tabular-nums font-medium text-[#166534] dark:text-[#4ADE80]">
                  {formatCurrency(funnel.dividendosRendaLivreCents)}
                </span>
              </div>
            </div>

            <div className="border-t border-[#E5E5E0] dark:border-[#222225]" />

            {/* 3. 100% Vendas de Remanejamento */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#111111] dark:text-[#F5F5F5]">
                  100% Vendas de Remanejamento
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#111111] dark:text-[#F5F5F5]">
                  {formatCurrency(funnel.vendasRemanejamentoCents)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-[#6E6E73] dark:text-[#8E8E93]">
                <span>
                  {funnel.vendasRemanejamentoCents > 0
                    ? 'Vendas marcadas para o funil no mês'
                    : 'Nenhuma venda direcionada neste mês'}
                </span>
                <button
                  type="button"
                  onClick={() => openOpModal('SELL')}
                  className="text-[#111111] dark:text-[#F5F5F5] hover:underline font-medium cursor-pointer"
                >
                  + Registrar venda
                </button>
              </div>
            </div>

            {/* TOTAL CAIXA DISPONÍVEL PARA APORTE */}
            <div className="pt-4 border-t-2 border-[#111111] dark:border-[#F5F5F5] flex items-baseline justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                Total a Aportar
              </span>
              <span
                data-testid="caixa-aporte-total"
                className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
              >
                {formatCurrency(funnel.caixaAporteTotalCents)}
              </span>
            </div>
          </div>
        </div>

        {/* BLOCO 3: CARD "PLANO DE COMPRA SUGERIDO" */}
        <div className="xl:col-span-7 bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#E5E5E0] dark:border-[#222225]">
            <div className="space-y-1">
              <h2 className="font-editorial text-lg font-semibold text-[#111111] dark:text-[#F5F5F5]">
                Plano de Compra Sugerido
              </h2>
              <div className="text-xs font-mono text-[#6E6E73] dark:text-[#8E8E93]">
                {plano.modoOperacao === 'CORRECAO_BANDA_5PP'
                  ? 'Modo Correção (banda >5 p.p.)'
                  : plano.modoOperacao === 'NORMAL'
                  ? 'Modo Normal (dentro de ±5 p.p.)'
                  : 'Sem Caixa Disponível'}
              </div>
              <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                Apenas compras direcionadas — nunca recomenda vender posições existentes.
              </p>
            </div>

            {/* Controls: Max ativos per month (default 2) */}
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EBEBE6] dark:bg-[#18181B] shrink-0 self-start">
              {(
                [
                  { val: 1, label: '1 ativo' },
                  { val: 2, label: '2 ativos' },
                  { val: 6, label: 'Todos' },
                ] as { val: 1 | 2 | 6; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => onUpdateEngineSettings({ maxAssetsPerMonth: opt.val })}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    state.investmentEngine.maxAssetsPerMonth === opt.val
                      ? 'bg-white dark:bg-[#27272A] text-[#111111] dark:text-[#F5F5F5] shadow-xs'
                      : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* All FIIs blocked fallback warning */}
          {plano.avisoFiisBloqueados && (
            <div
              role="status"
              className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FEF2F2] dark:bg-[#2A1215] border border-[#DC2626]/30 text-xs text-[#991B1B] dark:text-[#FCA5A5]"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{plano.avisoFiisBloqueados}</span>
            </div>
          )}

          {/* Recommended Orders List */}
          {plano.ordens.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-medium text-[#111111] dark:text-[#F5F5F5]">
                Nenhum caixa disponível para aporte neste mês.
              </p>
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93]">
                Simule uma renda mensal ao lado ou registre uma receita/venda para calcular o plano.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E5E5E0] dark:divide-[#222225]">
              {plano.ordens.map((ordem) => (
                <div
                  key={`${ordem.ticker}-${ordem.isTrocoSweepRf ? 'sweep' : 'main'}`}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-base font-bold text-[#111111] dark:text-[#F5F5F5]">
                        {ordem.ticker}
                      </span>
                      <span className="text-xs text-[#6E6E73] dark:text-[#8E8E93]">
                        {ordem.macroBlockLabel}
                      </span>
                      {ordem.isExchangeTraded ? (
                        <span className="font-mono text-xs font-semibold text-[#111111] dark:text-[#F5F5F5]">
                          · {ordem.cotasInteiras} {ordem.cotasInteiras === 1 ? 'cota' : 'cotas'} ×{' '}
                          {formatCurrency(ordem.precoUnitarioCents)}
                        </span>
                      ) : (
                        <span className="font-mono text-xs text-[#6E6E73] dark:text-[#8E8E93]">
                          · Aporte direto em Renda Fixa
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] leading-relaxed">
                      {ordem.motivo}
                    </p>
                  </div>

                  <div className="sm:text-right shrink-0">
                    <div className="font-mono tabular-nums text-lg font-semibold text-[#111111] dark:text-[#F5F5F5]">
                      {formatCurrency(ordem.valorEstimadoCents)}
                    </div>
                    {ordem.isExchangeTraded && ordem.trocoCents > 0 && (
                      <div className="font-mono tabular-nums text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                        Troco desta ordem: {formatCurrency(ordem.trocoCents)}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Residual Change & Confirmation Footer */}
          {plano.ordens.length > 0 && (
            <div className="pt-4 border-t border-[#E5E5E0] dark:border-[#222225] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer text-[#6E6E73] dark:text-[#8E8E93]">
                  <input
                    type="checkbox"
                    checked={state.investmentEngine.sweepRemainderToRf}
                    onChange={(e) =>
                      onUpdateEngineSettings({ sweepRemainderToRf: e.target.checked })
                    }
                    className="rounded border-[#D4D4CE] dark:border-[#3F3F46] accent-[#111111] dark:accent-[#F5F5F5]"
                  />
                  <span>Direcionar troco residual para Renda Fixa (RF)</span>
                </label>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-[#6E6E73] dark:text-[#8E8E93]">
                  <span className="whitespace-nowrap">
                    Total ordens:{' '}
                    <strong className="text-[#111111] dark:text-[#F5F5F5]">
                      {formatCurrency(plano.totalInvestidoSugeridoCents)}
                    </strong>
                  </span>
                  <span className="whitespace-nowrap">
                    Troco residual:{' '}
                    <strong className="text-[#111111] dark:text-[#F5F5F5]">
                      {formatCurrency(plano.trocoResidualCents)}
                    </strong>
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={executableOrders.length === 0}
                onClick={() => onConfirmContributionPlan(executableOrders, todayIso)}
                className="w-full py-3 px-4 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
              >
                <Check className="w-4 h-4" />
                <span>
                  Confirmar e Registrar Aporte ({formatCurrency(plano.totalInvestidoSugeridoCents)})
                </span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* BLOCO 4: TABELA DA CARTEIRA (ATUAL VS. META) + 4 BLOCOS MACRO         */}
      {/* ===================================================================== */}
      <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-6">
        {/* Macro Blocks Bar (4 Blocks + 5 p.p. Band Status) */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#111111] dark:text-[#F5F5F5]">
                Carteira de Longo Prazo (Atual vs. Meta)
              </h2>
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5">
                Clique em Preço, P/VP ou Provento na tabela para edição rápida inline.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openOpModal('RF_CONTRIBUTION')}
                className="px-2.5 py-1.5 rounded-lg border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] transition-colors cursor-pointer"
              >
                + Aporte RF
              </button>
              <button
                type="button"
                onClick={() => openOpModal('DIVIDEND')}
                className="px-2.5 py-1.5 rounded-lg border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] transition-colors cursor-pointer"
              >
                + Dividendo
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {plano.blocos.map((bloco) => {
              const barPct = Math.min(100, Math.max(0, bloco.atualPct));
              const metaMarkerPct = Math.min(100, Math.max(0, bloco.metaPct));
              return (
                <div
                  key={bloco.blockId}
                  className="p-3.5 rounded-lg bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F5]">
                      {bloco.label}
                    </span>
                    <span
                      className={`font-mono tabular-nums text-[11px] font-semibold ${
                        bloco.foraDaBanda5pp
                          ? 'text-[#991B1B] dark:text-[#F87171]'
                          : bloco.desvioPp < 0
                          ? 'text-[#B45309] dark:text-[#FBBF24]'
                          : 'text-[#166534] dark:text-[#4ADE80]'
                      }`}
                    >
                      {bloco.desvioPp >= 0 ? '+' : ''}
                      {formatNumberBR(bloco.desvioPp, 1)} p.p.
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between font-mono tabular-nums">
                    <span className="text-sm font-semibold text-[#111111] dark:text-[#F5F5F5]">
                      {formatPctBR(bloco.atualPct, 1)}
                    </span>
                    <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                      Meta {formatPctBR(bloco.metaPct, 0)}
                    </span>
                  </div>

                  {/* Flat Swiss Hairline Progress Bar with Meta Tick */}
                  <div className="relative h-1.5 bg-[#E5E5E0] dark:bg-[#27272A] rounded-full overflow-visible">
                    <div
                      className={`h-full rounded-full ${
                        bloco.foraDaBanda5pp
                          ? 'bg-[#DC2626] dark:bg-[#F87171]'
                          : 'bg-[#111111] dark:bg-[#E4E4E7]'
                      }`}
                      style={{ width: `${barPct}%` }}
                    />
                    <div
                      title={`Meta: ${bloco.metaPct}%`}
                      className="absolute -top-0.5 w-0.5 h-2.5 bg-[#6E6E73] dark:bg-[#A1A1AA]"
                      style={{ left: `${metaMarkerPct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#6E6E73] dark:text-[#8E8E93]">
                    <span>{formatCurrency(bloco.saldoCents)}</span>
                    {bloco.foraDaBanda5pp && (
                      <span className="text-[#991B1B] dark:text-[#F87171] font-semibold">
                        Gatilho &gt;5 p.p.
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Detailed 6-Asset Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E5E0] dark:border-[#222225] text-[#6E6E73] dark:text-[#8E8E93] font-medium">
                <th className="py-2.5 pr-2">Ativo</th>
                <th className="py-2.5 px-2">Bloco</th>
                <th className="py-2.5 px-2 text-right">Cotas</th>
                <th className="py-2.5 px-2 text-right">Preço</th>
                <th className="py-2.5 px-2 text-right">Saldo</th>
                <th className="py-2.5 px-2 text-right">Atual</th>
                <th className="py-2.5 px-2 text-right">Meta</th>
                <th className="py-2.5 px-2 text-right whitespace-nowrap">Desvio</th>
                <th className="py-2.5 px-2 text-center">P/VP</th>
                <th className="py-2.5 pl-2 text-right">Proventos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E0] dark:divide-[#222225]">
              {plano.ativos.map((ativo) => {
                const spec = FIXED_UNIVERSE[ativo.ticker];
                const rawAsset = state.investments.find((i) => i.ticker === ativo.ticker);
                const divInfo = dividendByTicker.get(ativo.ticker);
                const isEditingPrice =
                  editingCell?.ticker === ativo.ticker && editingCell?.field === 'PRICE';
                const isEditingPvp =
                  editingCell?.ticker === ativo.ticker && editingCell?.field === 'PVP';
                const isEditingDiv =
                  editingCell?.ticker === ativo.ticker && editingCell?.field === 'DIVIDEND';

                return (
                  <tr
                    key={ativo.ticker}
                    className="hover:bg-[#F7F7F5] dark:hover:bg-[#161618] transition-colors"
                  >
                    {/* Ativo */}
                    <td className="py-3 pr-2">
                      <div className="font-semibold text-[#111111] dark:text-[#F5F5F5] font-mono">
                        {ativo.ticker}
                      </div>
                      <div className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] truncate max-w-[125px]">
                        {ativo.name}
                      </div>
                    </td>

                    {/* Bloco */}
                    <td className="py-3 px-2 text-[#6E6E73] dark:text-[#8E8E93] whitespace-nowrap">
                      {MACRO_BLOCK_META[ativo.macroBlock].shortLabel}
                    </td>

                    {/* Cotas */}
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5] whitespace-nowrap">
                      {ativo.isExchangeTraded ? formatNumberBR(ativo.cotas, 0) : '—'}
                    </td>

                    {/* Preço (Inline Editable for exchange-traded assets; — for RF) */}
                    <td className="py-3 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                      {!ativo.isExchangeTraded ? (
                        <span className="text-[#98989D] dark:text-[#52525B]">—</span>
                      ) : isEditingPrice ? (
                        <input
                          type="text"
                          aria-label={`Editar preço de ${ativo.ticker}`}
                          value={cellDraft}
                          onChange={(e) => setCellDraft(e.target.value)}
                          onBlur={commitCellEdit}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitCellEdit();
                            if (e.key === 'Escape') setEditingCell(null);
                          }}
                          autoFocus
                          className="w-20 text-right px-1.5 py-1 rounded border border-[#111111] dark:border-[#F5F5F5] bg-white dark:bg-[#18181B] text-[#111111] dark:text-[#F5F5F5]"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            startCellEdit(
                              ativo.ticker,
                              'PRICE',
                              (ativo.precoAtualCents / 100).toFixed(2).replace('.', ',')
                            )
                          }
                          title="Clique para editar cotação inline"
                          className="inline-flex items-center gap-1 text-[#111111] dark:text-[#F5F5F5] hover:underline cursor-pointer"
                        >
                          <span>{formatCurrency(ativo.precoAtualCents)}</span>
                          <Edit3 className="w-3 h-3 opacity-40" />
                        </button>
                      )}
                    </td>

                    {/* Saldo (Inline Editable directly for RF) */}
                    <td className="py-3 px-2 text-right font-semibold font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5] whitespace-nowrap">
                      {!ativo.isExchangeTraded ? (
                        isEditingPrice ? (
                          <input
                            type="text"
                            aria-label="Editar saldo de Renda Fixa"
                            value={cellDraft}
                            onChange={(e) => setCellDraft(e.target.value)}
                            onBlur={commitCellEdit}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitCellEdit();
                              if (e.key === 'Escape') setEditingCell(null);
                            }}
                            autoFocus
                            className="w-24 text-right px-1.5 py-1 rounded border border-[#111111] dark:border-[#F5F5F5] bg-white dark:bg-[#18181B] text-[#111111] dark:text-[#F5F5F5]"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              startCellEdit(
                                ativo.ticker,
                                'PRICE',
                                (ativo.saldoCents / 100).toFixed(2).replace('.', ',')
                              )
                            }
                            title="Clique para editar saldo em Renda Fixa inline"
                            className="inline-flex items-center gap-1 text-[#111111] dark:text-[#F5F5F5] hover:underline cursor-pointer"
                          >
                            <span>{formatCurrency(ativo.saldoCents)}</span>
                            <Edit3 className="w-3 h-3 opacity-40" />
                          </button>
                        )
                      ) : (
                        formatCurrency(ativo.saldoCents)
                      )}
                    </td>

                    {/* % Atual */}
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5] whitespace-nowrap">
                      {formatPctBR(ativo.atualPct, 2)}
                    </td>

                    {/* % Meta */}
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-[#6E6E73] dark:text-[#8E8E93] whitespace-nowrap">
                      {formatPctBR(ativo.metaPct, 0)}
                    </td>

                    {/* Desvio (p.p.) */}
                    <td className="py-3 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                      <span
                        title="Desvio em pontos percentuais (p.p.)"
                        className={
                          ativo.desvioPp < -5
                            ? 'text-[#991B1B] dark:text-[#F87171] font-semibold'
                            : ativo.desvioPp < 0
                            ? 'text-[#B45309] dark:text-[#FBBF24] font-medium'
                            : 'text-[#166534] dark:text-[#4ADE80]'
                        }
                      >
                        {ativo.desvioPp >= 0 ? '+' : ''}
                        {formatNumberBR(ativo.desvioPp, 2)}
                      </span>
                    </td>

                    {/* P/VP (FIIs with green <= 1,00 or red "Bloqueado: P/VP > 1,00" badge, inline editable) */}
                    <td className="py-3 px-2 text-center whitespace-nowrap">
                      {!spec.requiresPvpFilter ? (
                        <span className="text-[#98989D] dark:text-[#52525B]">—</span>
                      ) : isEditingPvp ? (
                        <input
                          type="text"
                          aria-label={`Editar P/VP de ${ativo.ticker}`}
                          value={cellDraft}
                          onChange={(e) => setCellDraft(e.target.value)}
                          onBlur={commitCellEdit}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitCellEdit();
                            if (e.key === 'Escape') setEditingCell(null);
                          }}
                          autoFocus
                          className="w-16 text-center px-1.5 py-1 rounded border border-[#111111] dark:border-[#F5F5F5] bg-white dark:bg-[#18181B] font-mono text-[#111111] dark:text-[#F5F5F5]"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            startCellEdit(
                              ativo.ticker,
                              'PVP',
                              ativo.pvp !== null ? formatNumberBR(ativo.pvp, 2) : '1,00'
                            )
                          }
                          title="Clique para editar P/VP inline"
                          className={`inline-flex flex-col items-center px-2 py-0.5 rounded text-[10.5px] leading-tight font-mono font-medium border cursor-pointer ${
                            ativo.pvpBloqueado
                              ? 'bg-[#FEF2F2] dark:bg-[#2A1215] border-[#DC2626]/40 text-[#991B1B] dark:text-[#FCA5A5]'
                              : 'bg-[#F0FDF4] dark:bg-[#0F2418] border-[#16A34A]/35 text-[#166534] dark:text-[#4ADE80]'
                          }`}
                        >
                          {ativo.pvpBloqueado ? (
                            <>
                              <span>Bloqueado: P/VP &gt; 1,00</span>
                              <span className="text-[10px] opacity-80">
                                ({formatNumberBR(ativo.pvp ?? 0, 2)})
                              </span>
                            </>
                          ) : (
                            <span>{formatNumberBR(ativo.pvp ?? 0, 2)} (≤ 1,00)</span>
                          )}
                        </button>
                      )}
                    </td>

                    {/* Proventos no Mês (Inline editable div/cota + 15% IR note for DIVD11) */}
                    <td className="py-3 pl-2 text-right font-mono tabular-nums whitespace-nowrap">
                      {!spec.paysDividends ? (
                        <span className="text-[11px] text-[#98989D] dark:text-[#52525B]">
                          {ativo.ticker === 'WRLD11' ? 'Acumulação' : '—'}
                        </span>
                      ) : isEditingDiv ? (
                        <input
                          type="text"
                          aria-label={`Editar dividendo por cota de ${ativo.ticker}`}
                          value={cellDraft}
                          onChange={(e) => setCellDraft(e.target.value)}
                          onBlur={commitCellEdit}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitCellEdit();
                            if (e.key === 'Escape') setEditingCell(null);
                          }}
                          autoFocus
                          className="w-20 text-right px-1.5 py-1 rounded border border-[#111111] dark:border-[#F5F5F5] bg-white dark:bg-[#18181B] text-[#111111] dark:text-[#F5F5F5]"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            startCellEdit(
                              ativo.ticker,
                              'DIVIDEND',
                              ((rawAsset?.lastDividendPerShareCents ?? 0) / 100)
                                .toFixed(2)
                                .replace('.', ',')
                            )
                          }
                          title="Clique para editar dividendo bruto por cota do mês"
                          className="text-right hover:underline cursor-pointer"
                        >
                          <div className="font-semibold text-[#166534] dark:text-[#4ADE80]">
                            {formatCurrency(divInfo?.netTotalCents ?? 0)}
                          </div>
                          <div className="text-[10px] text-[#6E6E73] dark:text-[#8E8E93]">
                            {formatCurrency(rawAsset?.lastDividendPerShareCents ?? 0)}/cota
                            {divInfo && divInfo.irWithheldCents > 0
                              ? ` · IR −${formatCurrency(divInfo.irWithheldCents)}`
                              : ' · Isento'}
                          </div>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Collapsible Swiss Flow Graph (Preserved without cluttering the 5-min workflow) */}
      <section className="space-y-3">
        <button
          type="button"
          onClick={() => setShowFlowGraph((v) => !v)}
          aria-expanded={showFlowGraph}
          className="flex items-center justify-between w-full px-5 py-3.5 rounded-xl bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F7F7F5] dark:hover:bg-[#161618] transition-colors cursor-pointer"
        >
          <span>Visualização de Fluxo de Custódia (Sankey Suíço)</span>
          {showFlowGraph ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showFlowGraph && (
          <InvestmentsFlowGraph
            data={flowData}
            onNavigateFluxo={onNavigateTab ? () => onNavigateTab('fluxo') : undefined}
            onSelectAssetId={(id) => {
              const found = state.investments.find((a) => a.id === id);
              if (found && found.ticker in FIXED_UNIVERSE) {
                openOpModal(
                  found.ticker === 'RF' ? 'RF_CONTRIBUTION' : 'BUY',
                  found.ticker as FixedPortfolioTicker
                );
              }
            }}
          />
        )}
      </section>

      {/* Modals */}
      <InvestmentOperationModal
        isOpen={opModalOpen}
        initialTab={opModalTab}
        initialTicker={opModalTicker}
        investments={state.investments}
        accounts={state.accounts}
        onClose={() => setOpModalOpen(false)}
        onSubmit={onRecordOperation}
      />

      <MarketSettingsModal
        isOpen={settingsModalOpen}
        settings={state.investmentEngine}
        isSyncing={isSyncingMarket}
        onClose={() => setSettingsModalOpen(false)}
        onSaveSettings={onUpdateEngineSettings}
        onSyncNow={(url) => onSyncMarketData(url)}
        onImportCsvText={onImportMarketCsvText}
      />
    </div>
  );
};
