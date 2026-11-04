import React, { useState } from 'react';
import {
  Wallet,
  TrendingUp,
  Building2,
  User,
  Plus,
  ArrowRightLeft,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { AppState } from '../../services/storage';
import {
  calculateCashAccountsSummary,
  formatCurrency,
} from '../../domain/financial';
import { FinancialAccount, AccountOwnership } from '../../types';

interface ContasViewProps {
  state: AppState;
  onOpenQuickAdd: () => void;
}

export const ContasView: React.FC<ContasViewProps> = ({ state, onOpenQuickAdd }) => {
  const [filterOwnership, setFilterOwnership] = useState<'ALL' | AccountOwnership>('ALL');

  const summary = calculateCashAccountsSummary(state.accounts, state.transactions);

  const filteredAccounts = summary.accountsWithBalances.filter((item) => {
    if (filterOwnership === 'ALL') return true;
    return item.account.ownership === filterOwnership;
  });

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white">
            Dinheiro em Conta
          </h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Gestão segregada de liquidez imediata, contas PF e PJ e rentabilidade CDI.
          </p>
        </div>

        <button
          onClick={onOpenQuickAdd}
          className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-sm transition-all active:scale-95 cursor-pointer w-fit"
        >
          <Plus className="w-4 h-4" />
          <span>Transferência / Movimentação</span>
        </button>
      </div>

      {/* Hero Financial Summary Banner */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Total Liquidity */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0E1015] border border-neutral-200 dark:border-[#1E222A] shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Total em Contas
            </span>
            <div className="p-2 rounded-lg bg-neutral-100 dark:bg-[#161922] text-neutral-600 dark:text-neutral-300">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white font-mono">
            {formatCurrency(summary.totalCashCents)}
          </div>
          <span className="text-[11px] text-neutral-500 mt-1 block">
            {summary.accountsWithBalances.length} contas ativas
          </span>
        </div>

        {/* PF Cash */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0E1015] border border-neutral-200 dark:border-[#1E222A] shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Pessoa Física (PF)
            </span>
            <div className="p-2 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <User className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white font-mono">
            {formatCurrency(summary.totalPFCashCents)}
          </div>
          <span className="text-[11px] text-neutral-500 mt-1 block">
            Gastos pessoais e reserva
          </span>
        </div>

        {/* PJ Cash */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0E1015] border border-neutral-200 dark:border-[#1E222A] shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Pessoa Jurídica (PJ)
            </span>
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white font-mono">
            {formatCurrency(summary.totalPJCashCents)}
          </div>
          <span className="text-[11px] text-neutral-500 mt-1 block">
            Honorários médicos e plantões
          </span>
        </div>

        {/* CDI Accrued Yield */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0E1015] border border-neutral-200 dark:border-[#1E222A] shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Rendimento CDI Mês
            </span>
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 font-mono">
            +{formatCurrency(summary.totalAccruedYieldCents)}
          </div>
          <span className="text-[11px] text-neutral-500 mt-1 block">
            Remuneração automática em conta
          </span>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-neutral-200 dark:border-[#1E222A] pb-3">
        <button
          onClick={() => setFilterOwnership('ALL')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            filterOwnership === 'ALL'
              ? 'bg-neutral-900 dark:bg-white text-white dark:text-black shadow-xs'
              : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
          }`}
        >
          Todas as Contas ({summary.accountsWithBalances.length})
        </button>
        <button
          onClick={() => setFilterOwnership('PF')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            filterOwnership === 'PF'
              ? 'bg-neutral-900 dark:bg-white text-white dark:text-black shadow-xs'
              : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
          }`}
        >
          <User className="w-3.5 h-3.5" />
          <span>Pessoa Física (PF)</span>
        </button>
        <button
          onClick={() => setFilterOwnership('PJ')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            filterOwnership === 'PJ'
              ? 'bg-neutral-900 dark:bg-white text-white dark:text-black shadow-xs'
              : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>Pessoa Jurídica (PJ)</span>
        </button>
      </div>

      {/* Accounts List / Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredAccounts.map(({ account, currentBalanceCents, yieldEstimateAnnualCents }) => {
          const isPJ = account.ownership === 'PJ';
          const yieldConfig = account.yieldConfig;
          const hasYield = yieldConfig && yieldConfig.type !== 'NONE';

          return (
            <div
              key={account.id}
              className="p-6 rounded-2xl bg-white dark:bg-[#0E1015] border border-neutral-200 dark:border-[#1E222A] hover:border-neutral-300 dark:hover:border-[#2C323E] transition-all space-y-5 shadow-xs"
            >
              {/* Account Header */}
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm text-white shadow-xs"
                    style={{ backgroundColor: account.color || '#6366F1' }}
                  >
                    {account.institution.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-neutral-900 dark:text-white">
                      {account.name}
                    </h3>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {account.institution}
                    </p>
                  </div>
                </div>

                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider ${
                    isPJ
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20'
                      : 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20'
                  }`}
                >
                  {isPJ ? 'PJ · Jurídica' : 'PF · Física'}
                </span>
              </div>

              {/* Balance */}
              <div>
                <span className="text-xs text-neutral-500 dark:text-neutral-400 block mb-1">
                  Saldo Disponível
                </span>
                <div className="text-3xl font-extrabold tracking-tight text-neutral-900 dark:text-white font-mono">
                  {formatCurrency(currentBalanceCents)}
                </div>
              </div>

              {/* Yield Section if configured */}
              {hasYield ? (
                <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-[#14171E] border border-neutral-200/80 dark:border-[#202530] flex items-center justify-between text-xs">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-neutral-700 dark:text-neutral-300 font-medium">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      <span>Rendimento: {yieldConfig.ratePct}% do CDI</span>
                    </div>
                    <span className="text-[11px] text-neutral-500">
                      Est. Anual: ~{formatCurrency(yieldEstimateAnnualCents)} / ano
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] uppercase tracking-wider text-neutral-400 block">
                      Rendimento Mês
                    </span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      +{formatCurrency(yieldConfig.accruedYieldCents)}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-[#14171E] border border-neutral-200/80 dark:border-[#202530] text-xs text-neutral-500 flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-neutral-400" />
                  <span>Conta corrente operacional padrão (sem remuneração automática).</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
