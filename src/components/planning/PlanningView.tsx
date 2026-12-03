import React, { useState } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  X,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { AppState } from '../../services/storage';
import { formatCurrency, parseCurrencyToCents } from '../../domain/financial';
import { SavingsGoal, Budget } from '../../types';

interface PlanningViewProps {
  state: AppState;
  onOpenQuickAdd: () => void;
  onAddGoal: (goal: SavingsGoal) => void;
  onUpdateGoal: (goal: SavingsGoal) => void;
  onDeleteGoal: (goalId: string) => void;
  onUpdateBudget?: (budget: Budget) => void;
}

export const PlanningView: React.FC<PlanningViewProps> = ({
  state,
  onAddGoal,
  onUpdateGoal,
  onDeleteGoal,
  onUpdateBudget,
}) => {
  const currentMonthPrefix = new Date().toISOString().slice(0, 7);

  // Goal modal states
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [goalName, setGoalName] = useState('');
  const [goalCategory, setGoalCategory] = useState('Segurança');
  const [goalCurrentInput, setGoalCurrentInput] = useState('');
  const [goalTargetInput, setGoalTargetInput] = useState('');
  const [goalDate, setGoalDate] = useState('2027-12-31');
  const [goalError, setGoalError] = useState<string | null>(null);
  const [confirmDeleteGoalId, setConfirmDeleteGoalId] = useState<string | null>(null);

  // Budget inline edit
  const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null);
  const [budgetLimitInput, setBudgetLimitInput] = useState('');

  // Calculate actual spending per category in current month
  const spendingByCategory: Record<string, number> = {};
  state.transactions.forEach((tx) => {
    if (tx.status === 'VOIDED') return;
    if (!tx.date.startsWith(currentMonthPrefix)) return;
    if (tx.type === 'EXPENSE' || tx.type === 'CARD_PURCHASE' || tx.type === 'FEE') {
      spendingByCategory[tx.category] = (spendingByCategory[tx.category] || 0) + tx.amountCents;
    }
  });

  const openNewGoalModal = () => {
    setEditingGoalId(null);
    setGoalName('');
    setGoalCategory('Segurança');
    setGoalCurrentInput('0,00');
    setGoalTargetInput('');
    setGoalDate('2027-12-31');
    setGoalError(null);
    setIsGoalModalOpen(true);
  };

  const openEditGoalModal = (goal: SavingsGoal) => {
    setEditingGoalId(goal.id);
    setGoalName(goal.name);
    setGoalCategory(goal.category);
    setGoalCurrentInput((goal.currentCents / 100).toFixed(2).replace('.', ','));
    setGoalTargetInput((goal.targetCents / 100).toFixed(2).replace('.', ','));
    setGoalDate(goal.targetDate);
    setGoalError(null);
    setIsGoalModalOpen(true);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const targetCents = parseCurrencyToCents(goalTargetInput);
    const currentCents = parseCurrencyToCents(goalCurrentInput);

    if (!goalName.trim()) {
      setGoalError('Informe um nome para a meta.');
      return;
    }
    if (targetCents <= 0) {
      setGoalError('O valor alvo deve ser maior que zero.');
      return;
    }

    const payload: SavingsGoal = {
      id: editingGoalId || `goal_${Date.now()}`,
      name: goalName.trim(),
      category: goalCategory.trim() || 'Patrimônio',
      currentCents: Math.max(0, currentCents),
      targetCents,
      targetDate: goalDate,
      color: '#3F3F46',
    };

    if (editingGoalId) {
      onUpdateGoal(payload);
    } else {
      onAddGoal(payload);
    }
    setIsGoalModalOpen(false);
  };

  const handleSaveBudget = (budget: Budget) => {
    const newLimit = parseCurrencyToCents(budgetLimitInput);
    if (newLimit > 0 && onUpdateBudget) {
      onUpdateBudget({ ...budget, monthlyLimitCents: newLimit });
    }
    setEditingBudgetId(null);
  };

  return (
    <div className="space-y-8 pb-24 md:pb-8 animate-swiss">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F5]">
            Metas & Orçamento
          </h1>
        </div>

        <button
          type="button"
          onClick={openNewGoalModal}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold transition-colors whitespace-nowrap w-fit cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Nova Meta</span>
        </button>
      </div>

      {/* Savings Goals (Metas Financeiras — Full CRUD) */}
      <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
          <h2 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
            Metas de Poupança & Objetivos
          </h2>
          <span className="text-xs font-mono text-[#6E6E73] dark:text-[#8E8E93]">
            {state.goals.length} {state.goals.length === 1 ? 'meta' : 'metas'}
          </span>
        </div>

        {state.goals.length === 0 ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93]">
              Nenhuma meta financeira definida.
            </p>
            <button
              type="button"
              onClick={openNewGoalModal}
              className="px-3.5 py-2 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
            >
              Criar primeira meta
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {state.goals.map((goal) => {
              const pct =
                goal.targetCents > 0
                  ? Math.min(100, Math.round((goal.currentCents / goal.targetCents) * 100))
                  : 0;
              const isConfirmingDelete = confirmDeleteGoalId === goal.id;

              return (
                <div
                  key={goal.id}
                  className="p-5 rounded-xl bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225] flex flex-col justify-between space-y-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[#111111] dark:text-[#F5F5F5] truncate">
                        {goal.name}
                      </h3>
                      <div className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5 flex items-center gap-1.5">
                        <span>{goal.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Prazo {goal.targetDate.split('-').reverse().join('/')}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {isConfirmingDelete ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteGoal(goal.id);
                              setConfirmDeleteGoalId(null);
                            }}
                            className="px-2 py-1 rounded bg-[#991B1B] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Excluir
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteGoalId(null)}
                            className="px-1.5 py-1 text-[11px] text-[#6E6E73] cursor-pointer"
                          >
                            Não
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditGoalModal(goal)}
                            aria-label={`Editar meta ${goal.name}`}
                            className="p-1.5 rounded-lg text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white hover:bg-[#EBEBE6] dark:hover:bg-[#222225] transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteGoalId(goal.id)}
                            aria-label={`Remover meta ${goal.name}`}
                            className="p-1.5 rounded-lg text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#991B1B] dark:hover:text-[#F87171] hover:bg-[#EBEBE6] dark:hover:bg-[#222225] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-2 font-mono tabular-nums">
                      <span className="font-semibold text-[#111111] dark:text-[#F5F5F5]">
                        {formatCurrency(goal.currentCents)}
                      </span>
                      <span className="text-[#6E6E73] dark:text-[#8E8E93]">
                        {formatCurrency(goal.targetCents)} ({pct}%)
                      </span>
                    </div>

                    <div className="w-full bg-[#E5E5E0] dark:bg-[#27272A] h-1.5 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#111111] dark:bg-[#F5F5F5] rounded-full transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Monthly Budgets by Category */}
      <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
          <h2 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
            Orçamento Mensal ({currentMonthPrefix.split('-').reverse().join('/')})
          </h2>
        </div>

        <div className="divide-y divide-[#E5E5E0] dark:divide-[#222225]">
          {state.budgets.map((budget) => {
            const spentCents = spendingByCategory[budget.category] || 0;
            const pct =
              budget.monthlyLimitCents > 0
                ? Math.min(100, Math.round((spentCents / budget.monthlyLimitCents) * 100))
                : 0;
            const isOver = spentCents > budget.monthlyLimitCents;
            const isEditing = editingBudgetId === budget.id;

            return (
              <div key={budget.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-medium text-[#111111] dark:text-[#F5F5F5] truncate">
                      {budget.category}
                    </span>
                    {!isEditing && onUpdateBudget && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBudgetId(budget.id);
                          setBudgetLimitInput((budget.monthlyLimitCents / 100).toFixed(2).replace('.', ','));
                        }}
                        aria-label={`Editar teto de ${budget.category}`}
                        className="p-1 text-[#98989D] hover:text-[#111111] dark:hover:text-white cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={budgetLimitInput}
                        onChange={(e) => setBudgetLimitInput(e.target.value)}
                        className="w-24 px-2 py-1 rounded bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveBudget(budget)}
                        aria-label="Confirmar teto"
                        className="p-1 rounded bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingBudgetId(null)}
                        aria-label="Cancelar edição"
                        className="p-1 text-[#6E6E73] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="text-right font-mono tabular-nums text-xs shrink-0">
                      <span className={isOver ? 'text-[#991B1B] dark:text-[#F87171] font-semibold' : 'text-[#111111] dark:text-[#F5F5F5] font-semibold'}>
                        {formatCurrency(spentCents)}
                      </span>
                      <span className="text-[#6E6E73] dark:text-[#8E8E93]">
                        {' '}/ {formatCurrency(budget.monthlyLimitCents)} ({pct}%)
                      </span>
                    </div>
                  )}
                </div>

                <div className="w-full bg-[#EBEBE6] dark:bg-[#222225] h-1.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isOver
                        ? 'bg-[#991B1B] dark:bg-[#DC2626]'
                        : pct > 80
                        ? 'bg-[#B45309] dark:bg-[#F59E0B]'
                        : 'bg-[#111111] dark:bg-[#E4E4E7]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {isOver && (
                  <p className="text-xs text-[#991B1B] dark:text-[#F87171] flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Teto ultrapassado em {formatCurrency(spentCents - budget.monthlyLimitCents)}.
                    </span>
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Add / Edit Goal Modal */}
      {isGoalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
              <h2 className="font-editorial text-lg font-semibold text-[#111111] dark:text-[#F5F5F5]">
                {editingGoalId ? 'Editar Meta' : 'Nova Meta'}
              </h2>
              <button
                type="button"
                onClick={() => setIsGoalModalOpen(false)}
                aria-label="Fechar modal de meta"
                className="p-1 text-[#6E6E73] hover:text-[#111111] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveGoal} className="space-y-4">
              {goalError && (
                <p className="text-xs text-[#991B1B] dark:text-[#F87171]">{goalError}</p>
              )}

              <div>
                <label htmlFor="goal-name" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                  Nome da Meta
                </label>
                <input
                  id="goal-name"
                  type="text"
                  required
                  value={goalName}
                  onChange={(e) => setGoalName(e.target.value)}
                  placeholder="Ex: Reserva de Emergência (6 meses)"
                  className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="goal-category" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                    Categoria
                  </label>
                  <input
                    id="goal-category"
                    type="text"
                    value={goalCategory}
                    onChange={(e) => setGoalCategory(e.target.value)}
                    placeholder="Segurança, Carreira..."
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5]"
                  />
                </div>

                <div>
                  <label htmlFor="goal-date" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                    Data Alvo
                  </label>
                  <input
                    id="goal-date"
                    type="date"
                    value={goalDate}
                    onChange={(e) => setGoalDate(e.target.value)}
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm font-mono text-[#111111] dark:text-[#F5F5F5]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="goal-current" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                    Acumulado Atual (R$)
                  </label>
                  <input
                    id="goal-current"
                    type="text"
                    value={goalCurrentInput}
                    onChange={(e) => setGoalCurrentInput(e.target.value)}
                    placeholder="0,00"
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
                  />
                </div>

                <div>
                  <label htmlFor="goal-target" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                    Valor Alvo (R$)
                  </label>
                  <input
                    id="goal-target"
                    type="text"
                    required
                    value={goalTargetInput}
                    onChange={(e) => setGoalTargetInput(e.target.value)}
                    placeholder="50.000,00"
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsGoalModalOpen(false)}
                  className="flex-1 py-2.5 rounded-lg bg-[#F0F0EC] dark:bg-[#18181B] text-[#6E6E73] dark:text-[#8E8E93] text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
                >
                  {editingGoalId ? 'Salvar Meta' : 'Criar Meta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
