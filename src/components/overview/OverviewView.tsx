import React from 'react';
import {
  TrendingUp,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  Calendar,
  CreditCard,
  Stethoscope,
  ChevronRight,
  PieChart,
  ArrowRight,
  Clock,
  Landmark,
} from 'lucide-react';
import { AppState } from '../../services/storage';
import {
  formatCurrency,
  calculateNetWorth,
  calculateCashFlow,
  calculatePortfolioAllocation,
} from '../../domain/financial';

interface OverviewViewProps {
  state: AppState;
  onOpenQuickAdd: () => void;
  onNavigateTab: (tab: any) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  state,
  onOpenQuickAdd,
  onNavigateTab,
}) => {
  const netWorth = calculateNetWorth(state.accounts, state.transactions, state.investments);
  const currentMonthPrefix = new Date().toISOString().slice(0, 7);
  const cashFlow = calculateCashFlow(state.transactions, `${currentMonthPrefix}-01`);
  const portfolio = calculatePortfolioAllocation(state.investments);

  // Upcoming obligations and shifts
  const upcomingEvents = state.calendarEvents
    .filter((e) => e.status === 'EXPECTED')
    .slice(0, 4);

  // Recent transactions
  const recentTransactions = [...state.transactions]
    .filter((t) => t.status !== 'VOIDED')
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);

  return (
    <div className="space-y-6 pb-20 md:pb-8 animate-in fade-in duration-300">
      {/* 1. Primary Anchor: Net Worth & Financial Position */}
      <section className="relative overflow-hidden rounded-3xl bg-white dark:bg-[#0d0f12] border border-neutral-200 dark:border-[#1f232b] p-6 md:p-8 shadow-xs">
        {/* Subtle background glow */}
        <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none -z-0" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <span className="text-xs uppercase font-bold tracking-wider text-indigo-600 dark:text-indigo-400 block mb-1">
              Posição Consolidada
            </span>
            <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight text-neutral-900 dark:text-white font-mono">
              {formatCurrency(netWorth.netWorthCents)}
            </h1>
            <div className="text-xs md:text-sm text-neutral-500 mt-2 flex items-center gap-2">
              <span>Patrimônio Líquido</span>
              <span className="text-neutral-300 dark:text-neutral-700">•</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1 font-mono">
                <TrendingUp className="w-3.5 h-3.5" />
                +{portfolio.totalReturnPct}% em carteira
              </span>
            </div>
          </div>

          {/* Consolidated Position Trio Breakdown */}
          <div className="grid grid-cols-3 gap-2 sm:gap-4 border-t md:border-t-0 md:border-l border-neutral-200 dark:border-[#20242d] pt-4 md:pt-0 md:pl-8">
            {/* Liquidity in cash accounts */}
            <button
              onClick={() => onNavigateTab('contas')}
              className="text-left bg-neutral-50 dark:bg-[#12151a] p-3 sm:p-4 rounded-2xl border border-neutral-200/80 dark:border-[#232832] hover:border-neutral-300 dark:hover:border-[#353c4b] transition-all cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-neutral-500 mb-1">
                <Wallet className="w-3.5 h-3.5" />
                <span className="text-[11px] font-semibold uppercase tracking-wider">
                  Liquidez
                </span>
              </div>
              <span className="text-sm sm:text-base font-bold text-neutral-900 dark:text-white font-mono block truncate">
                {formatCurrency(netWorth.liquidAssetsCents)}
              </span>
              <span className="text-[10px] text-neutral-400 block mt-0.5">
                Contas bancárias
              </span>
            </button>

            {/* Custody in investments */}
            <button
              onClick={() => onNavigateTab('investments')}
              className="text-left bg-neutral-50 dark:bg-[#12151a] p-3 sm:p-4 rounded-2xl border border-neutral-200/80 dark:border-[#232832] hover:border-neutral-300 dark:hover:border-[#353c4b] transition-all cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 mb-1">
                <Landmark className="w-3.5 h-3.5" />
                <span className="text-[11px] font-semibold uppercase tracking-wider">
                  Custódia
                </span>
              </div>
              <span className="text-sm sm:text-base font-bold text-neutral-900 dark:text-white font-mono block truncate">
                {formatCurrency(netWorth.investmentAssetsCents)}
              </span>
              <span className="text-[10px] text-neutral-400 block mt-0.5">
                Investimentos
              </span>
            </button>

            {/* Passivos / Credit card obligations */}
            <div className="bg-neutral-50 dark:bg-[#12151a] p-3 sm:p-4 rounded-2xl border border-neutral-200/80 dark:border-[#232832]">
              <div className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400 mb-1">
                <CreditCard className="w-3.5 h-3.5" />
                <span className="text-[11px] font-semibold uppercase tracking-wider">
                  Passivos
                </span>
              </div>
              <span className="text-sm sm:text-base font-bold text-neutral-900 dark:text-white font-mono block truncate">
                {formatCurrency(netWorth.totalLiabilitiesCents)}
              </span>
              <span className="text-[10px] text-neutral-400 block mt-0.5">
                Faturas abertas
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Month-to-Date Cash Flow (Decluttered, minimal Swiss style) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Inflow */}
        <div className="bg-white dark:bg-[#0f1115] border border-neutral-200 dark:border-[#1f232b] rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Entradas do Mês
            </span>
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono">
            {formatCurrency(cashFlow.inflowCents)}
          </div>
        </div>

        {/* Outflow */}
        <div className="bg-white dark:bg-[#0f1115] border border-neutral-200 dark:border-[#1f232b] rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Saídas do Mês
            </span>
            <div className="p-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-neutral-900 dark:text-white font-mono">
            {formatCurrency(cashFlow.outflowCents)}
          </div>
        </div>

        {/* Net Flow */}
        <div className="bg-white dark:bg-[#0f1115] border border-neutral-200 dark:border-[#1f232b] rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Saldo Líquido
            </span>
            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div
            className={`text-2xl font-bold font-mono ${
              cashFlow.netCents >= 0
                ? 'text-indigo-600 dark:text-indigo-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatCurrency(cashFlow.netCents)}
          </div>
        </div>

        {/* Savings Rate */}
        <div className="bg-white dark:bg-[#0f1115] border border-neutral-200 dark:border-[#1f232b] rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Taxa de Poupança
            </span>
            <div className="p-2 rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
              <PieChart className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-violet-600 dark:text-violet-400 font-mono">
            {cashFlow.savingsRatePct}%
          </div>
          <div className="w-full bg-neutral-100 dark:bg-[#1e2229] h-1.5 rounded-full mt-3 overflow-hidden">
            <div
              className="bg-indigo-600 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.max(0, Math.min(100, cashFlow.savingsRatePct))}%` }}
            />
          </div>
        </div>
      </section>

      {/* 3. Two-Column Layout: Upcoming Financial Obligations & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Upcoming Calendar Obligations & Medical Shifts */}
        <section className="bg-white dark:bg-[#0e1013] border border-neutral-200 dark:border-[#1e2228] rounded-3xl p-6 flex flex-col justify-between shadow-xs">
          <div>
            <div className="flex items-center justify-between mb-4 border-b border-neutral-100 dark:border-[#1e2228] pb-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h2 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">
                  Próximos Compromissos
                </h2>
              </div>
              <button
                onClick={() => onNavigateTab('calendar')}
                className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 font-semibold cursor-pointer"
              >
                <span>Ver calendário</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-2.5">
              {upcomingEvents.map((evt) => (
                <div
                  key={evt.id}
                  className="flex items-center justify-between p-3.5 rounded-2xl bg-neutral-50 dark:bg-[#13161c] border border-neutral-200/80 dark:border-[#222630] transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#1a1e27] flex items-center justify-center shrink-0 border border-neutral-200 dark:border-[#2a303d]">
                      {evt.isMedicalShift ? (
                        <Stethoscope className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      ) : evt.type === 'CARD_DUE' ? (
                        <CreditCard className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                      ) : (
                        <Clock className="w-4 h-4 text-amber-500" />
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-200 line-clamp-1">
                        {evt.title}
                      </div>
                      <div className="text-[11px] text-neutral-400 flex items-center gap-1.5 mt-0.5 font-mono">
                        <span>{evt.date.split('-').reverse().join('/')}</span>
                        {evt.sourceOrPayee && (
                          <>
                            <span>•</span>
                            <span>{evt.sourceOrPayee}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    {evt.amountCents ? (
                      <span className="text-xs font-bold text-neutral-900 dark:text-white font-mono block">
                        {formatCurrency(evt.amountCents)}
                      </span>
                    ) : null}
                    <span
                      className={`text-[9px] uppercase font-bold px-1.5 py-0.5 rounded ${
                        evt.isMedicalShift
                          ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20'
                          : evt.type === 'CARD_DUE'
                          ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                      }`}
                    >
                      {evt.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {state.googleSettings.isConnected && (
            <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-[#1a1d24] flex items-center justify-between text-xs text-neutral-500">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Sincronizado com Google Calendar
              </span>
              <button
                onClick={() => onNavigateTab('settings')}
                className="text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Gerenciar
              </button>
            </div>
          )}
        </section>

        {/* Right: Recent Ledger Activity */}
        <section className="bg-white dark:bg-[#0e1013] border border-neutral-200 dark:border-[#1e2228] rounded-3xl p-6 flex flex-col justify-between shadow-xs">
          <div>
            <div className="flex items-center justify-between mb-4 border-b border-neutral-100 dark:border-[#1e2228] pb-3">
              <h2 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">
                Lançamentos Recentes
              </h2>
              <button
                onClick={() => onNavigateTab('activity')}
                className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 font-semibold cursor-pointer"
              >
                <span>Ver extrato</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-2.5">
              {recentTransactions.map((tx) => {
                const isPositive = tx.type === 'INCOME' || tx.type === 'REFUND';
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between p-3.5 rounded-2xl bg-neutral-50 dark:bg-[#13161c] border border-neutral-200/80 dark:border-[#222630] transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                          isPositive
                            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                            : 'bg-neutral-100 dark:bg-[#1a1e27] border-neutral-200 dark:border-[#2a303d] text-neutral-500 dark:text-neutral-400'
                        }`}
                      >
                        {isPositive ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-200 line-clamp-1">
                          {tx.description}
                        </div>
                        <div className="text-[11px] text-neutral-400 flex items-center gap-1.5 mt-0.5 font-mono">
                          <span>{tx.category}</span>
                          <span>•</span>
                          <span>{tx.date.split('-').reverse().join('/')}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <span
                        className={`text-xs font-bold font-mono block ${
                          isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-900 dark:text-white'
                        }`}
                      >
                        {isPositive ? '+' : '-'} {formatCurrency(tx.amountCents)}
                      </span>
                      <span className="text-[10px] text-neutral-400 uppercase font-mono">
                        {tx.paymentMethod}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-[#1a1d24]">
            <button
              onClick={onOpenQuickAdd}
              className="w-full py-2.5 rounded-xl bg-neutral-100 dark:bg-[#161a22] hover:bg-neutral-200 dark:hover:bg-[#1e232d] text-neutral-800 dark:text-neutral-200 text-xs font-semibold border border-neutral-200 dark:border-[#262c37] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Registrar lançamento</span>
              <ArrowRight className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
