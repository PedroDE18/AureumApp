import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Sparkles,
  TrendingUp,
  Percent,
  Calendar,
  Layers,
} from 'lucide-react';
import { AppState } from '../../services/storage';
import { calculateFlowAnalysis, formatCurrency } from '../../domain/financial';

interface FluxoViewProps {
  state: AppState;
}

export const FluxoView: React.FC<FluxoViewProps> = ({ state }) => {
  const [periodFilter, setPeriodFilter] = useState<'MONTH' | 'ALL'>('MONTH');

  const now = new Date();
  const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const report = calculateFlowAnalysis(
    state.transactions,
    periodFilter === 'MONTH' ? `${currentMonthPrefix}-01` : undefined,
    periodFilter === 'MONTH' ? `${currentMonthPrefix}-31` : undefined
  );

  const savingsRate =
    report.totalInflowCents > 0
      ? Math.max(0, Number(((report.netCents / report.totalInflowCents) * 100).toFixed(1)))
      : 0;

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white">
            Análise de Fluxo
          </h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Mapeamento analítico de onde seu dinheiro vem e para onde vai.
          </p>
        </div>

        {/* Period Selector */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-neutral-100 dark:bg-[#12141A] border border-neutral-200 dark:border-[#1E222A] w-fit">
          <button
            onClick={() => setPeriodFilter('MONTH')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              periodFilter === 'MONTH'
                ? 'bg-white dark:bg-[#202530] text-neutral-900 dark:text-white shadow-xs'
                : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            Mês Vigente
          </button>
          <button
            onClick={() => setPeriodFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              periodFilter === 'ALL'
                ? 'bg-white dark:bg-[#202530] text-neutral-900 dark:text-white shadow-xs'
                : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            Todo o Histórico
          </button>
        </div>
      </div>

      {/* Primary Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Total Inflows */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0E1015] border border-neutral-200 dark:border-[#1E222A] shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Entradas Totais
            </span>
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 font-mono">
            +{formatCurrency(report.totalInflowCents)}
          </div>
          <span className="text-[11px] text-neutral-500 mt-1 block">
            {report.inflowsBySource.length} fontes registradas
          </span>
        </div>

        {/* Total Outflows */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0E1015] border border-neutral-200 dark:border-[#1E222A] shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Saídas Totais
            </span>
            <div className="p-2 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white font-mono">
            -{formatCurrency(report.totalOutflowCents)}
          </div>
          <span className="text-[11px] text-neutral-500 mt-1 block">
            {report.outflowsByCategory.length} categorias de despesas
          </span>
        </div>

        {/* Net Flow / Savings Rate */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0E1015] border border-neutral-200 dark:border-[#1E222A] shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Retenção Líquida
            </span>
            <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Percent className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white font-mono">
            {formatCurrency(report.netCents)}
          </div>
          <span className="text-[11px] text-neutral-500 mt-1 block">
            Taxa de poupança: <strong className="text-indigo-600 dark:text-indigo-400">{savingsRate}%</strong>
          </span>
        </div>
      </div>

      {/* Deep Flow Breakdown: Inflows & Outflows */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* De onde vem seu dinheiro */}
        <div className="p-6 rounded-2xl bg-white dark:bg-[#0E1015] border border-neutral-200 dark:border-[#1E222A] space-y-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-neutral-100 dark:border-[#1E222A] pb-3">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500" />
              <h2 className="text-base font-bold text-neutral-900 dark:text-white">
                De onde vem seu dinheiro
              </h2>
            </div>
            <span className="text-xs font-mono font-medium text-neutral-500">
              {report.inflowsBySource.length} origens
            </span>
          </div>

          {report.inflowsBySource.length === 0 ? (
            <p className="text-xs text-neutral-500 py-8 text-center">
              Nenhuma entrada registrada neste período.
            </p>
          ) : (
            <div className="space-y-4">
              {report.inflowsBySource.map((item) => (
                <div key={item.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-neutral-800 dark:text-neutral-200 truncate pr-2">
                      {item.name}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold text-neutral-900 dark:text-white">
                        {formatCurrency(item.totalCents)}
                      </span>
                      <span className="font-mono text-neutral-400 text-[11px] w-10 text-right">
                        {item.percentage}%
                      </span>
                    </div>
                  </div>
                  {/* Proportional bar */}
                  <div className="w-full h-1.5 rounded-full bg-neutral-100 dark:bg-[#1A1E26] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(2, item.percentage))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Para onde vai seu dinheiro */}
        <div className="p-6 rounded-2xl bg-white dark:bg-[#0E1015] border border-neutral-200 dark:border-[#1E222A] space-y-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-neutral-100 dark:border-[#1E222A] pb-3">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-rose-500" />
              <h2 className="text-base font-bold text-neutral-900 dark:text-white">
                Para onde vai seu dinheiro
              </h2>
            </div>
            <span className="text-xs font-mono font-medium text-neutral-500">
              {report.outflowsByCategory.length} categorias
            </span>
          </div>

          {report.outflowsByCategory.length === 0 ? (
            <p className="text-xs text-neutral-500 py-8 text-center">
              Nenhuma despesa registrada neste período.
            </p>
          ) : (
            <div className="space-y-4">
              {report.outflowsByCategory.map((item) => (
                <div key={item.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-neutral-800 dark:text-neutral-200 truncate pr-2">
                      {item.name}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold text-neutral-900 dark:text-white">
                        {formatCurrency(item.totalCents)}
                      </span>
                      <span className="font-mono text-neutral-400 text-[11px] w-10 text-right">
                        {item.percentage}%
                      </span>
                    </div>
                  </div>
                  {/* Proportional bar */}
                  <div className="w-full h-1.5 rounded-full bg-neutral-100 dark:bg-[#1A1E26] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-rose-500 transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(2, item.percentage))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* AI Analytical Insights Preview Card */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-neutral-50 to-indigo-50/30 dark:from-[#0E1015] dark:to-[#121422] border border-neutral-200 dark:border-[#1E222A] space-y-3 shadow-xs">
        <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
          <Sparkles className="w-4 h-4" />
          <h3 className="text-sm font-bold uppercase tracking-wider">
            Visão Analítica de Fluxo & Prontidão de IA
          </h3>
        </div>

        <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed max-w-3xl">
          Sua margem de retenção operacional está em <strong className="font-semibold text-neutral-900 dark:text-white">{savingsRate}%</strong> das receitas do período. As três maiores fontes de entrada concentram a maior parte do seu faturamento profissional PJ. Este modelo analítico prepara sua base para diagnósticos preditivos de sazonalidade médica e recomendações de alocação de caixa tributário.
        </p>
      </div>
    </div>
  );
};
