import React, { useMemo, useState } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  X,
  Check,
  AlertTriangle,
  TrendingUp,
} from 'lucide-react';
import { AppState } from '../../services/storage';
import {
  calculateGoalYield,
  formatCurrency,
  parseCurrencyToCents,
} from '../../domain/financial';
import { SavingsGoal, Budget, GoalYieldType } from '../../types';

interface PlanningViewProps {
  state: AppState;
  onOpenQuickAdd: () => void;
  onAddGoal: (goal: SavingsGoal) => void;
  onUpdateGoal: (goal: SavingsGoal) => void;
  onDeleteGoal: (goalId: string) => void;
  onTransferToGoal?: (goalId: string, accountId: string, amountCents: number, dateIso: string) => void;
  onAddBudget?: (budget: Budget) => void;
  onDeleteBudget?: (budgetId: string) => void;
  onUpdateBudget?: (budget: Budget) => void;
}

export const PlanningView: React.FC<PlanningViewProps> = ({
  state,
  onAddGoal,
  onUpdateGoal,
  onDeleteGoal,
  onTransferToGoal,
  onAddBudget,
  onDeleteBudget,
  onUpdateBudget,
}) => {
  const [isAddingBudget, setIsAddingBudget] = useState(false);
  const [newBudgetCategory, setNewBudgetCategory] = useState('');
  const [newBudgetLimitInput, setNewBudgetLimitInput] = useState('');
  const bankAccounts = state.accounts.filter((a) => a.type !== 'CREDIT_CARD');
  const [transferGoalId, setTransferGoalId] = useState<string | null>(null);
  const [transferAmountInput, setTransferAmountInput] = useState('');
  const [transferAccountId, setTransferAccountId] = useState(bankAccounts[0]?.id || '');
  const [transferDate, setTransferDate] = useState(() => new Date().toISOString().slice(0, 10));
  const todayIso = new Date().toISOString().slice(0, 10);
  const currentMonthPrefix = todayIso.slice(0, 7);
  const selicAnnualPct = state.investmentEngine?.selicAnnualPct ?? 14.25;

  // Goal modal states
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [goalName, setGoalName] = useState('');
  const [goalCategory, setGoalCategory] = useState('Segurança');
  const [goalCurrentInput, setGoalCurrentInput] = useState('');
  const [goalTargetInput, setGoalTargetInput] = useState('');
  const [goalDate, setGoalDate] = useState('2027-12-31');
  const [goalYieldType, setGoalYieldType] = useState<GoalYieldType>('NONE');
  const [goalYieldRateInput, setGoalYieldRateInput] = useState('100');
  const [goalYieldAnchorDate, setGoalYieldAnchorDate] = useState(todayIso);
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

  const goalsWithYield = useMemo(
    () =>
      state.goals.map((goal) => ({
        goal,
        projection: calculateGoalYield(goal, selicAnnualPct, todayIso),
      })),
    [state.goals, selicAnnualPct, todayIso]
  );

  const totalGoalsCurrentCents = goalsWithYield.reduce(
    (sum, item) => sum + item.goal.currentCents,
    0
  );
  const totalGoalsMonthlyYieldCents = goalsWithYield.reduce(
    (sum, item) => sum + item.projection.estimatedMonthlyCents,
    0
  );

  // Live preview inside Goal Modal
  const modalPreviewProjection = useMemo(() => {
    const parsedRate = parseFloat(goalYieldRateInput.replace(',', '.')) || 0;
    const draftGoal: SavingsGoal = {
      id: 'preview',
      name: goalName || 'Meta',
      category: goalCategory,
      currentCents: Math.max(0, parseCurrencyToCents(goalCurrentInput)),
      targetCents: Math.max(1, parseCurrencyToCents(goalTargetInput)),
      targetDate: goalDate,
      color: '#3F3F46',
      yieldConfig:
        goalYieldType !== 'NONE'
          ? {
              type: goalYieldType,
              ratePct: parsedRate,
              lastUpdatedDate: goalYieldAnchorDate || todayIso,
            }
          : { type: 'NONE', ratePct: 0 },
    };
    return calculateGoalYield(draftGoal, selicAnnualPct, todayIso);
  }, [
    goalName,
    goalCategory,
    goalCurrentInput,
    goalTargetInput,
    goalDate,
    goalYieldType,
    goalYieldRateInput,
    goalYieldAnchorDate,
    selicAnnualPct,
    todayIso,
  ]);

  const openNewGoalModal = () => {
    setEditingGoalId(null);
    setGoalName('');
    setGoalCategory('Segurança');
    setGoalCurrentInput('0,00');
    setGoalTargetInput('');
    setGoalDate('2027-12-31');
    setGoalYieldType('CDI');
    setGoalYieldRateInput('100');
    setGoalYieldAnchorDate(todayIso);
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
    setGoalYieldType(goal.yieldConfig?.type || 'NONE');
    setGoalYieldRateInput(
      goal.yieldConfig && goal.yieldConfig.type !== 'NONE'
        ? String(goal.yieldConfig.ratePct).replace('.', ',')
        : '100'
    );
    setGoalYieldAnchorDate(goal.yieldConfig?.lastUpdatedDate || todayIso);
    setGoalError(null);
    setIsGoalModalOpen(true);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const targetCents = parseCurrencyToCents(goalTargetInput);
    const currentCents = parseCurrencyToCents(goalCurrentInput);
    const parsedRate = parseFloat(goalYieldRateInput.replace(',', '.')) || 0;

    if (!goalName.trim()) {
      setGoalError('Informe um nome para a meta.');
      return;
    }
    if (targetCents <= 0) {
      setGoalError('O valor alvo deve ser maior que zero.');
      return;
    }
    if (goalYieldType !== 'NONE' && parsedRate <= 0) {
      setGoalError('Informe uma taxa de rendimento válida maior que zero.');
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
      yieldConfig:
        goalYieldType !== 'NONE'
          ? {
              type: goalYieldType,
              ratePct: parsedRate,
              lastUpdatedDate: goalYieldAnchorDate || todayIso,
            }
          : {
              type: 'NONE',
              ratePct: 0,
            },
    };

    if (editingGoalId) {
      onUpdateGoal(payload);
    } else {
      onAddGoal(payload);
    }
    setIsGoalModalOpen(false);
  };

  const handleCapitalizeAccruedYield = (goal: SavingsGoal, accruedCents: number) => {
    if (accruedCents <= 0) return;
    onUpdateGoal({
      ...goal,
      currentCents: goal.currentCents + accruedCents,
      yieldConfig: goal.yieldConfig
        ? {
            ...goal.yieldConfig,
            lastUpdatedDate: todayIso,
          }
        : undefined,
    });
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

      {/* Savings Goals (Metas Financeiras — Full CRUD + Yield Config) */}
      <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
          <div>
            <h2 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
              Metas de Poupança & Reservas
            </h2>
            {state.goals.length > 0 && (
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] font-mono tabular-nums mt-0.5">
                Total reservado: {formatCurrency(totalGoalsCurrentCents)}
                {totalGoalsMonthlyYieldCents > 0 && (
                  <span className="text-[#166534] dark:text-[#4ADE80] ml-2">
                    · Est. +{formatCurrency(totalGoalsMonthlyYieldCents)} / mês
                  </span>
                )}
              </p>
            )}
          </div>
          <span className="text-xs font-mono text-[#6E6E73] dark:text-[#8E8E93]">
            Selic base {selicAnnualPct.toFixed(2).replace('.', ',')}% a.a.
          </span>
        </div>

        {goalsWithYield.length === 0 ? (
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
            {goalsWithYield.map(({ goal, projection }) => {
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

                  {/* Yield Footer */}
                  <div className="pt-3 border-t border-[#E5E5E0] dark:border-[#222225] space-y-2 text-xs">
                    {projection.hasYield ? (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#111111] dark:text-[#F5F5F5]">
                            <TrendingUp className="w-3.5 h-3.5 text-[#166534] dark:text-[#4ADE80] shrink-0" />
                            <span>{projection.summaryLabel}</span>
                          </span>
                          <span className="font-mono font-semibold tabular-nums text-[#166534] dark:text-[#4ADE80] shrink-0">
                            +{formatCurrency(projection.estimatedMonthlyCents)}/mês
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#6E6E73] dark:text-[#8E8E93] font-mono tabular-nums">
                          <span>Est. anual: +{formatCurrency(projection.estimatedAnnualCents)}</span>
                          {projection.accruedSinceUpdateCents > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                handleCapitalizeAccruedYield(
                                  goal,
                                  projection.accruedSinceUpdateCents
                                )
                              }
                              title={`Rendimento acumulado em ${projection.daysElapsed} dias desde ${goal.yieldConfig?.lastUpdatedDate}`}
                              className="px-2 py-0.5 rounded bg-[#DCFCE7] dark:bg-[#14532D]/40 text-[#166534] dark:text-[#4ADE80] font-semibold hover:opacity-85 transition-opacity cursor-pointer"
                            >
                              + Incorporar {formatCurrency(projection.accruedSinceUpdateCents)}
                            </button>
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center justify-between text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                        <span>Sem rendimento (valor nominal)</span>
                        <button
                          type="button"
                          onClick={() => openEditGoalModal(goal)}
                          className="font-medium text-[#111111] dark:text-[#F5F5F5] hover:underline cursor-pointer"
                        >
                          Configurar CDI
                        </button>
                      </div>
                    )}
                  </div>

                  {onTransferToGoal && bankAccounts.length > 0 && (
                    transferGoalId === goal.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const amountCents = parseCurrencyToCents(transferAmountInput);
                          const resolvedAccId = transferAccountId || bankAccounts[0]?.id || '';
                          if (amountCents <= 0 || !resolvedAccId) return;
                          onTransferToGoal(goal.id, resolvedAccId, amountCents, transferDate);
                          setTransferGoalId(null);
                          setTransferAmountInput('');
                        }}
                        className="pt-3 border-t border-[#E5E5E0] dark:border-[#222225] space-y-2"
                      >
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            required
                            placeholder="Valor (R$)"
                            value={transferAmountInput}
                            onChange={(e) => setTransferAmountInput(e.target.value)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
                          />
                          <input
                            type="date"
                            required
                            value={transferDate}
                            onChange={(e) => setTransferDate(e.target.value)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs font-mono text-[#111111] dark:text-[#F5F5F5]"
                          />
                        </div>
                        <select
                          aria-label="Conta de origem para aporte na meta"
                          value={transferAccountId || bankAccounts[0]?.id || ''}
                          onChange={(e) => setTransferAccountId(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs text-[#111111] dark:text-[#F5F5F5]"
                        >
                          {bankAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.name} ({acc.ownership})
                            </option>
                          ))}
                        </select>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setTransferGoalId(null)}
                            className="flex-1 py-1.5 rounded-lg border border-[#E5E5E0] dark:border-[#222225] text-xs text-[#6E6E73] cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            className="flex-1 py-1.5 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
                          >
                            Confirmar Aporte
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="pt-2 border-t border-[#E5E5E0] dark:border-[#222225] flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setTransferGoalId(goal.id);
                            setTransferAmountInput('');
                            setTransferAccountId(bankAccounts[0]?.id || '');
                            setTransferDate(todayIso);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-[11px] font-semibold cursor-pointer"
                        >
                          + Transferir da Conta
                        </button>
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Monthly Budgets by Category */}
      <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
          <h2 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
            Orçamento Mensal ({currentMonthPrefix.split('-').reverse().join('/')})
          </h2>
          {onAddBudget && !isAddingBudget && (
            <button
              type="button"
              onClick={() => {
                setIsAddingBudget(true);
                setNewBudgetCategory('');
                setNewBudgetLimitInput('');
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo Orçamento</span>
            </button>
          )}
        </div>

        {isAddingBudget && onAddBudget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const limitCents = parseCurrencyToCents(newBudgetLimitInput);
              const cat = newBudgetCategory.trim();
              if (!cat || limitCents <= 0) return;
              onAddBudget({
                id: `bud_${Date.now()}`,
                category: cat,
                monthlyLimitCents: limitCents,
                monthYear: currentMonthPrefix,
              });
              setIsAddingBudget(false);
              setNewBudgetCategory('');
              setNewBudgetLimitInput('');
            }}
            className="p-3.5 rounded-lg bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225] flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              list="budget-categories-list"
              required
              placeholder="Categoria (ex: Alimentação)"
              value={newBudgetCategory}
              onChange={(e) => setNewBudgetCategory(e.target.value)}
              className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs text-[#111111] dark:text-[#F5F5F5]"
            />
            <datalist id="budget-categories-list">
              {Array.from(
                new Set([
                  'Alimentação',
                  'Transporte',
                  'Moradia & Consultório',
                  'Saúde',
                  'Lazer & Cultura',
                  'Educação & Livros',
                  'Serviços & Assinaturas',
                  'Outros',
                  ...Object.keys(spendingByCategory),
                ])
              ).map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <input
              type="text"
              inputMode="decimal"
              required
              placeholder="Teto mensal (R$)"
              value={newBudgetLimitInput}
              onChange={(e) => setNewBudgetLimitInput(e.target.value)}
              className="sm:w-36 px-3 py-2 rounded-lg bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
            />
            <div className="flex gap-1.5">
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
              >
                Salvar
              </button>
              <button
                type="button"
                onClick={() => setIsAddingBudget(false)}
                className="px-3 py-2 rounded-lg border border-[#E5E5E0] dark:border-[#2E2E33] text-xs text-[#6E6E73] cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}

        {state.budgets.length === 0 ? (
          <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] py-2">
            Nenhum teto mensal configurado ainda. Clique em <strong>Novo Orçamento</strong> ou defina um teto direto pelos gastos do mês abaixo.
          </p>
        ) : null}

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
                          setBudgetLimitInput(
                            (budget.monthlyLimitCents / 100).toFixed(2).replace('.', ',')
                          );
                        }}
                        aria-label={`Editar teto de ${budget.category}`}
                        className="p-1 text-[#98989D] hover:text-[#111111] dark:hover:text-white cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                    )}
                    {!isEditing && onDeleteBudget && (
                      <button
                        type="button"
                        onClick={() => onDeleteBudget(budget.id)}
                        aria-label={`Remover orçamento de ${budget.category}`}
                        className="p-1 text-[#98989D] hover:text-[#991B1B] dark:hover:text-[#F87171] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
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
                      <span
                        className={
                          isOver
                            ? 'text-[#991B1B] dark:text-[#F87171] font-semibold'
                            : 'text-[#111111] dark:text-[#F5F5F5] font-semibold'
                        }
                      >
                        {formatCurrency(spentCents)}
                      </span>
                      <span className="text-[#6E6E73] dark:text-[#8E8E93]">
                        {' '}
                        / {formatCurrency(budget.monthlyLimitCents)} ({pct}%)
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

        {/* Unbudgeted Monthly Spending by Category */}
        {(() => {
          const budgetedSet = new Set(state.budgets.map((b) => b.category));
          const unbudgeted = Object.entries(spendingByCategory)
            .filter(([cat, cents]) => cents > 0 && !budgetedSet.has(cat))
            .sort((a, b) => b[1] - a[1]);
          if (unbudgeted.length === 0) return null;
          const totalUnbudgeted = unbudgeted.reduce((sum, [, c]) => sum + c, 0);
          return (
            <div className="pt-4 border-t border-[#E5E5E0] dark:border-[#222225] space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#111111] dark:text-[#F5F5F5]">
                  Gastos do mês sem teto definido
                </span>
                <span className="font-mono font-semibold text-[#6E6E73] dark:text-[#8E8E93] tabular-nums">
                  {formatCurrency(totalUnbudgeted)}
                </span>
              </div>
              <div className="space-y-2">
                {unbudgeted.map(([cat, cents]) => {
                  const sharePct = Math.round((cents / Math.max(1, totalUnbudgeted)) * 100);
                  return (
                    <div key={cat} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#111111] dark:text-[#F5F5F5] truncate">{cat}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]">
                            {formatCurrency(cents)} ({sharePct}%)
                          </span>
                          {onAddBudget && (
                            <button
                              type="button"
                              onClick={() => {
                                setIsAddingBudget(true);
                                setNewBudgetCategory(cat);
                                setNewBudgetLimitInput((cents / 100).toFixed(2).replace('.', ','));
                              }}
                              className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#EBEBE6] dark:bg-[#27272A] text-[#111111] dark:text-[#F5F5F5] hover:opacity-80 cursor-pointer"
                            >
                              + Teto
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="w-full bg-[#EBEBE6] dark:bg-[#222225] h-1 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#6E6E73] dark:bg-[#8E8E93]"
                          style={{ width: `${sharePct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </section>

      {/* Add / Edit Goal Modal */}
      {isGoalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-md bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 shadow-2xl space-y-5 my-8 max-h-[90vh] overflow-y-auto">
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
                <label
                  htmlFor="goal-name"
                  className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                >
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
                  <label
                    htmlFor="goal-category"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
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
                  <label
                    htmlFor="goal-date"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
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
                  <label
                    htmlFor="goal-current"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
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
                  <label
                    htmlFor="goal-target"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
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

              {/* Configurable Yield Section */}
              <div className="p-3.5 rounded-lg bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F5]">
                    Rendimento do Valor Separado
                  </span>
                  <span className="text-[10px] font-mono text-[#6E6E73] dark:text-[#8E8E93]">
                    CDI ≈ {Math.max(0, selicAnnualPct - 0.1).toFixed(2).replace('.', ',')}% a.a.
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="goal-yield-type"
                      className="block text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                    >
                      Este dinheiro rende?
                    </label>
                    <select
                      id="goal-yield-type"
                      value={goalYieldType}
                      onChange={(e) => {
                        const next = e.target.value as GoalYieldType;
                        setGoalYieldType(next);
                        if (next === 'CDI' || next === 'SELIC') {
                          setGoalYieldRateInput('100');
                        } else if (next === 'FIXED_ANNUAL') {
                          setGoalYieldRateInput('10,0');
                        }
                      }}
                      className="w-full bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-2.5 py-1.5 text-xs text-[#111111] dark:text-[#F5F5F5]"
                    >
                      <option value="NONE">Não rende (0%)</option>
                      <option value="CDI">Sim — % do CDI</option>
                      <option value="SELIC">Sim — % da Selic</option>
                      <option value="FIXED_ANNUAL">Sim — Taxa fixa (% a.a.)</option>
                    </select>
                  </div>

                  {goalYieldType !== 'NONE' && (
                    <div>
                      <label
                        htmlFor="goal-yield-rate"
                        className="block text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                      >
                        {goalYieldType === 'FIXED_ANNUAL'
                          ? 'Taxa Anual (% a.a.)'
                          : `Percentual (% do ${goalYieldType === 'CDI' ? 'CDI' : 'Selic'})`}
                      </label>
                      <input
                        id="goal-yield-rate"
                        type="text"
                        value={goalYieldRateInput}
                        onChange={(e) => setGoalYieldRateInput(e.target.value)}
                        placeholder={goalYieldType === 'FIXED_ANNUAL' ? '12,0' : '100'}
                        className="w-full bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
                      />
                    </div>
                  )}
                </div>

                {goalYieldType !== 'NONE' && (
                  <>
                    <div>
                      <label
                        htmlFor="goal-yield-anchor"
                        className="block text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                      >
                        Data base do saldo (para acompanhar rendimento acumulado)
                      </label>
                      <input
                        id="goal-yield-anchor"
                        type="date"
                        value={goalYieldAnchorDate}
                        onChange={(e) => setGoalYieldAnchorDate(e.target.value)}
                        className="w-full bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-2.5 py-1.5 text-xs font-mono text-[#111111] dark:text-[#F5F5F5]"
                      />
                    </div>

                    {modalPreviewProjection.hasYield && (
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums pt-1 text-[#166534] dark:text-[#4ADE80]">
                        <span>{modalPreviewProjection.summaryLabel}</span>
                        <span>
                          +{formatCurrency(modalPreviewProjection.estimatedMonthlyCents)}/mês
                        </span>
                      </div>
                    )}
                  </>
                )}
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
