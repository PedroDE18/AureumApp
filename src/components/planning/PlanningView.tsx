import React, { useState } from 'react';
import { Target, TrendingUp, AlertTriangle, ShieldCheck, Plus, CheckCircle2 } from 'lucide-react';
import { AppState } from '../../services/storage';
import { formatCurrency, calculateCashFlow } from '../../domain/financial';

interface PlanningViewProps {
  state: AppState;
  onOpenQuickAdd: () => void;
}

export const PlanningView: React.FC<PlanningViewProps> = ({ state, onOpenQuickAdd }) => {
  const currentMonthPrefix = new Date().toISOString().slice(0, 7);
  const cashFlow = calculateCashFlow(state.transactions, `${currentMonthPrefix}-01`);

  // Calculate actual spending per category in current month
  const spendingByCategory: Record<string, number> = {};
  state.transactions.forEach((tx) => {
    if (tx.status === 'VOIDED') return;
    if (!tx.date.startsWith(currentMonthPrefix)) return;
    if (tx.type === 'EXPENSE' || tx.type === 'CARD_PURCHASE' || tx.type === 'FEE') {
      spendingByCategory[tx.category] = (spendingByCategory[tx.category] || 0) + tx.amountCents;
    }
  });

  return (
    <div className="space-y-6 pb-20 md:pb-8">
      {/* 1. Header */}
      <div>
        <h1 className="text-2xl font-black text-white tracking-tight">Planejamento & Orçamento</h1>
        <p className="text-xs text-neutral-400 mt-1">
          Tetos de gastos mensais, metas de reserva e disciplina de alocação de recursos
        </p>
      </div>

      {/* 2. Budgets by Category */}
      <div className="bg-[#0e1014] border border-[#1e2229] rounded-3xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">
              Orçamento Mensal ({currentMonthPrefix.split('-').reverse().join('/')})
            </h2>
            <p className="text-[11px] text-neutral-400 mt-0.5">
              Consumo baseado exclusivamente em despesas e compras no cartão já realizadas
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {state.budgets.map((budget) => {
            const spentCents = spendingByCategory[budget.category] || 0;
            const pct = Math.min(100, Math.round((spentCents / budget.monthlyLimitCents) * 100));
            const isOver = spentCents > budget.monthlyLimitCents;

            return (
              <div key={budget.id} className="p-4 rounded-2xl bg-[#13161c] border border-[#222630] space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-white">{budget.category}</span>
                    <span className="text-[11px] text-neutral-400 ml-2">
                      Limite: {formatCurrency(budget.monthlyLimitCents)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className={`text-xs font-bold tabular-nums ${isOver ? 'text-rose-400' : 'text-neutral-200'}`}>
                      {formatCurrency(spentCents)}
                    </span>
                    <span className="text-[10px] text-neutral-400 ml-1 font-mono">({pct}%)</span>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="w-full bg-[#1b1e25] h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isOver ? 'bg-rose-500' : pct > 80 ? 'bg-amber-500' : 'bg-indigo-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {isOver && (
                  <p className="text-[10px] text-rose-400 flex items-center gap-1 font-medium">
                    <AlertTriangle className="w-3 h-3" />
                    Teto orçamentário ultrapassado em {formatCurrency(spentCents - budget.monthlyLimitCents)}.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Savings Goals (Metas Financeiras) */}
      <div className="bg-[#0e1014] border border-[#1e2229] rounded-3xl p-6 shadow-xl space-y-4">
        <div>
          <h2 className="text-sm font-bold text-white uppercase tracking-wider">
            Metas de Poupança & Objetivos
          </h2>
          <p className="text-[11px] text-neutral-400 mt-0.5">
            Reservas de segurança e investimentos com horizonte definido
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {state.goals.map((goal) => {
            const pct = Math.min(100, Math.round((goal.currentCents / goal.targetCents) * 100));
            return (
              <div
                key={goal.id}
                className="p-4 rounded-2xl bg-[#13161c] border border-[#222630] flex flex-col justify-between space-y-3"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{goal.name}</span>
                    <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-[#1a1e27] text-indigo-300 border border-indigo-800/40">
                      {goal.category}
                    </span>
                  </div>
                  <div className="text-[11px] text-neutral-400 mt-1">
                    Prazo alvo: {goal.targetDate.split('-').reverse().join('/')}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-bold text-white tabular-nums">
                      {formatCurrency(goal.currentCents)}
                    </span>
                    <span className="text-neutral-400 tabular-nums">
                      Meta: {formatCurrency(goal.targetCents)} ({pct}%)
                    </span>
                  </div>

                  <div className="w-full bg-[#1b1e25] h-2.5 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 rounded-full transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
