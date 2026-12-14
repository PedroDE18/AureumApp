import React, { useState, useMemo } from 'react';
import { AppState } from '../../services/storage';
import { calculateFlowAnalysis, formatCurrency } from '../../domain/financial';
import { buildSplitCashFlowGraph } from '../../domain/flowGraph';
import { SplitCashFlowGraph } from './SplitCashFlowGraph';
import { TabType } from '../Navigation';

interface FluxoViewProps {
  state: AppState;
  onNavigateTab: (tab: TabType) => void;
}

export const FluxoView: React.FC<FluxoViewProps> = ({ state, onNavigateTab }) => {
  const [periodFilter, setPeriodFilter] = useState<'MONTH' | 'ALL'>('MONTH');

  const now = new Date();
  const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const startDate = periodFilter === 'MONTH' ? `${currentMonthPrefix}-01` : undefined;
  const endDate = periodFilter === 'MONTH' ? `${currentMonthPrefix}-31` : undefined;

  const report = useMemo(
    () => calculateFlowAnalysis(state.transactions, startDate, endDate),
    [state.transactions, startDate, endDate]
  );

  const splitGraphData = useMemo(
    () =>
      buildSplitCashFlowGraph(
        state.accounts,
        state.transactions,
        startDate,
        endDate,
        state.creditCards
      ),
    [state.accounts, state.transactions, startDate, endDate, state.creditCards]
  );

  const savingsRate =
    report.totalInflowCents > 0
      ? Math.max(0, Number(((report.netCents / report.totalInflowCents) * 100).toFixed(1)))
      : 0;

  return (
    <div className="space-y-8 pb-24 md:pb-8 animate-swiss">
      {/* Header & Period Segmented Control */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F5]">
            Análise de Fluxo
          </h1>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EBEBE6] dark:bg-[#18181B] w-fit">
          <button
            type="button"
            onClick={() => setPeriodFilter('MONTH')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              periodFilter === 'MONTH'
                ? 'bg-white dark:bg-[#27272A] text-[#111111] dark:text-[#F5F5F5] shadow-xs'
                : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white'
            }`}
          >
            Mês Vigente
          </button>
          <button
            type="button"
            onClick={() => setPeriodFilter('ALL')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              periodFilter === 'ALL'
                ? 'bg-white dark:bg-[#27272A] text-[#111111] dark:text-[#F5F5F5] shadow-xs'
                : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white'
            }`}
          >
            Todo o Histórico
          </button>
        </div>
      </div>

      {/* Primary Quantitative Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-5">
          <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
            Entradas Totais
          </span>
          <div className="text-2xl font-semibold text-[#166534] dark:text-[#4ADE80] font-mono tabular-nums mt-2">
            +{formatCurrency(report.totalInflowCents)}
          </div>
          <span className="text-xs text-[#98989D] dark:text-[#636366] mt-1 block">
            {report.inflowsBySource.length} {report.inflowsBySource.length === 1 ? 'origem' : 'origens'}
          </span>
        </div>

        <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-5">
          <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
            Saídas Totais
          </span>
          <div className="text-2xl font-semibold text-[#991B1B] dark:text-[#F87171] font-mono tabular-nums mt-2">
            -{formatCurrency(report.totalOutflowCents)}
          </div>
          <span className="text-xs text-[#98989D] dark:text-[#636366] mt-1 block">
            {report.outflowsByCategory.length} categorias
          </span>
        </div>

        <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-5">
          <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
            Retenção Líquida
          </span>
          <div className="text-2xl font-semibold text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums mt-2">
            {formatCurrency(report.netCents)}
          </div>
          <span className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-1 block font-mono tabular-nums">
            Taxa de poupança: {savingsRate.toFixed(1).replace('.', ',')}%
          </span>
        </div>
      </div>

      {/* Centerpiece: Dual-Subgraph Split Cash-Flow Sankey Graph */}
      <SplitCashFlowGraph
        data={splitGraphData}
        onNavigateInvestments={() => onNavigateTab('investments')}
      />

      {/* Detailed Tabular Flow Breakdown: Sources & Destinations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* De onde vem */}
        <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
            <h2 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
              De onde vem seu dinheiro
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#6E6E73] dark:text-[#8E8E93]">
              {report.inflowsBySource.length} {report.inflowsBySource.length === 1 ? 'origem' : 'origens'}
            </span>
          </div>

          {report.inflowsBySource.length === 0 ? (
            <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] py-6 text-center">
              Nenhuma entrada registrada neste período.
            </p>
          ) : (
            <div className="space-y-4">
              {report.inflowsBySource.map((item) => (
                <div key={item.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-medium text-[#111111] dark:text-[#F5F5F5] truncate">
                      {item.name}
                    </span>
                    <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                      <span className="font-semibold text-[#111111] dark:text-[#F5F5F5]">
                        {formatCurrency(item.totalCents)}
                      </span>
                      <span className="text-[#6E6E73] dark:text-[#8E8E93] w-11 text-right">
                        {item.percentage.toFixed(1).replace('.', ',')}%
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-1 rounded-full bg-[#EBEBE6] dark:bg-[#222225] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#2D6A4F] dark:bg-[#3E8E5A]"
                      style={{ width: `${Math.min(100, Math.max(2, item.percentage))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Para onde vai */}
        <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
            <h2 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
              Para onde vai seu dinheiro
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#6E6E73] dark:text-[#8E8E93]">
              {report.outflowsByCategory.length} categorias
            </span>
          </div>

          {report.outflowsByCategory.length === 0 ? (
            <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] py-6 text-center">
              Nenhuma despesa registrada neste período.
            </p>
          ) : (
            <div className="space-y-4">
              {report.outflowsByCategory.map((item) => (
                <div key={item.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-medium text-[#111111] dark:text-[#F5F5F5] truncate">
                      {item.name}
                    </span>
                    <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                      <span className="font-semibold text-[#111111] dark:text-[#F5F5F5]">
                        {formatCurrency(item.totalCents)}
                      </span>
                      <span className="text-[#6E6E73] dark:text-[#8E8E93] w-11 text-right">
                        {item.percentage.toFixed(1).replace('.', ',')}%
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-1 rounded-full bg-[#EBEBE6] dark:bg-[#222225] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#7A2020] dark:bg-[#B93838]"
                      style={{ width: `${Math.min(100, Math.max(2, item.percentage))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
