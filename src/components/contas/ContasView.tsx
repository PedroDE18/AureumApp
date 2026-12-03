import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { AppState } from '../../services/storage';
import {
  calculateCashAccountsSummary,
  formatCurrency,
  parseCurrencyToCents,
} from '../../domain/financial';
import {
  FinancialAccount,
  AccountOwnership,
  AccountType,
  AccountYieldType,
} from '../../types';

interface ContasViewProps {
  state: AppState;
  onOpenQuickAdd: () => void;
  onAddAccount: (account: FinancialAccount) => void;
  onRemoveAccount: (accountId: string) => void;
}

export const ContasView: React.FC<ContasViewProps> = ({
  state,
  onOpenQuickAdd,
  onAddAccount,
  onRemoveAccount,
}) => {
  const [filterOwnership, setFilterOwnership] = useState<'ALL' | AccountOwnership>('ALL');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  // New Account Form States
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [ownership, setOwnership] = useState<AccountOwnership>('PF');
  const [type, setType] = useState<AccountType>('CHECKING');
  const [initialBalanceInput, setInitialBalanceInput] = useState('');
  const [yieldType, setYieldType] = useState<AccountYieldType>('CDI');
  const [yieldRateInput, setYieldRateInput] = useState('100');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const summary = calculateCashAccountsSummary(state.accounts, state.transactions);

  const filteredAccounts = summary.accountsWithBalances.filter((item) => {
    if (filterOwnership === 'ALL') return true;
    return item.account.ownership === filterOwnership;
  });

  const resetForm = () => {
    setName('');
    setInstitution('');
    setOwnership('PF');
    setType('CHECKING');
    setInitialBalanceInput('');
    setYieldType('CDI');
    setYieldRateInput('100');
    setNotes('');
    setFormError(null);
  };

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !institution.trim()) {
      setFormError('Informe o nome da conta e a instituição bancária.');
      return;
    }

    const initialBalanceCents = parseCurrencyToCents(initialBalanceInput);
    const parsedRate = parseFloat(yieldRateInput.replace(',', '.')) || 100;

    const newAccount: FinancialAccount = {
      id: `acc_${Date.now()}`,
      name: name.trim(),
      institution: institution.trim(),
      type,
      ownership,
      currency: state.userProfile?.currency || 'BRL',
      initialBalanceCents,
      color: ownership === 'PJ' ? '#3F3F46' : '#52525B',
      isActive: true,
      notes: notes.trim() || undefined,
      yieldConfig:
        yieldType !== 'NONE'
          ? {
              type: yieldType,
              ratePct: parsedRate,
              accruedYieldCents: 0,
              benchmarkAnnualPct: 10.75,
            }
          : undefined,
    };

    onAddAccount(newAccount);
    resetForm();
    setIsAddModalOpen(false);
  };

  return (
    <div className="space-y-8 pb-24 md:pb-8 animate-swiss">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F5]">
            Dinheiro em Conta
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenQuickAdd}
            className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F0F0EC] dark:hover:bg-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
          >
            Movimentação
          </button>
          <button
            type="button"
            onClick={() => {
              resetForm();
              setIsAddModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nova Conta</span>
          </button>
        </div>
      </div>

      {/* Hero Financial Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225]">
          <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
            Total em Contas
          </span>
          <div className="text-xl sm:text-2xl font-semibold text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums mt-2">
            {formatCurrency(summary.totalCashCents)}
          </div>
          <span className="text-xs text-[#98989D] dark:text-[#636366] mt-1 block">
            {summary.accountsWithBalances.length} contas ativas
          </span>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225]">
          <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
            Pessoa Física (PF)
          </span>
          <div className="text-xl sm:text-2xl font-semibold text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums mt-2">
            {formatCurrency(summary.totalPFCashCents)}
          </div>
          <span className="text-xs text-[#98989D] dark:text-[#636366] mt-1 block">
            Uso pessoal e reserva
          </span>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225]">
          <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
            Pessoa Jurídica (PJ)
          </span>
          <div className="text-xl sm:text-2xl font-semibold text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums mt-2">
            {formatCurrency(summary.totalPJCashCents)}
          </div>
          <span className="text-xs text-[#98989D] dark:text-[#636366] mt-1 block">
            Caixa empresarial
          </span>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225]">
          <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
            Rendimento CDI Mês
          </span>
          <div className="text-xl sm:text-2xl font-semibold text-[#166534] dark:text-[#4ADE80] font-mono tabular-nums mt-2">
            +{formatCurrency(summary.totalAccruedYieldCents)}
          </div>
          <span className="text-xs text-[#98989D] dark:text-[#636366] mt-1 block">
            Remuneração em conta
          </span>
        </div>
      </div>

      {/* Ownership Filter Tabs */}
      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EBEBE6] dark:bg-[#18181B]">
        <button
          type="button"
          onClick={() => setFilterOwnership('ALL')}
          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            filterOwnership === 'ALL'
              ? 'bg-white dark:bg-[#27272A] text-[#111111] dark:text-[#F5F5F5] shadow-xs'
              : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white'
          }`}
        >
          Todas ({summary.accountsWithBalances.length})
        </button>
        <button
          type="button"
          onClick={() => setFilterOwnership('PF')}
          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            filterOwnership === 'PF'
              ? 'bg-white dark:bg-[#27272A] text-[#111111] dark:text-[#F5F5F5] shadow-xs'
              : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white'
          }`}
        >
          Pessoa Física (PF)
        </button>
        <button
          type="button"
          onClick={() => setFilterOwnership('PJ')}
          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            filterOwnership === 'PJ'
              ? 'bg-white dark:bg-[#27272A] text-[#111111] dark:text-[#F5F5F5] shadow-xs'
              : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white'
          }`}
        >
          Pessoa Jurídica (PJ)
        </button>
      </div>

      {/* Accounts Grid */}
      {filteredAccounts.length === 0 ? (
        <div className="p-10 rounded-xl bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] text-center space-y-3">
          <p className="text-sm font-medium text-[#111111] dark:text-[#F5F5F5]">
            Nenhuma conta cadastrada neste filtro
          </p>
          <button
            type="button"
            onClick={() => {
              resetForm();
              setIsAddModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar primeira conta</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredAccounts.map(({ account, currentBalanceCents, yieldEstimateAnnualCents }) => {
            const yieldConfig = account.yieldConfig;
            const hasYield = yieldConfig && yieldConfig.type !== 'NONE';
            const isConfirming = confirmRemoveId === account.id;

            return (
              <div
                key={account.id}
                className="p-6 rounded-xl bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] flex flex-col justify-between space-y-5"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
                      {account.name}
                    </h3>
                    <div className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5 flex items-center gap-1.5">
                      <span>{account.institution}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-medium">
                        {account.ownership === 'PJ' ? 'PJ' : 'PF'}
                      </span>
                    </div>
                  </div>

                  {isConfirming ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onRemoveAccount(account.id);
                          setConfirmRemoveId(null);
                        }}
                        className="px-2.5 py-1 rounded-md bg-[#991B1B] text-white text-[11px] font-semibold hover:opacity-90 cursor-pointer"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveId(null)}
                        className="px-2 py-1 rounded-md text-[#6E6E73] hover:text-[#111111] dark:hover:text-white text-[11px] font-medium cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveId(account.id)}
                      aria-label={`Remover conta ${account.name}`}
                      className="p-1.5 rounded-lg text-[#98989D] hover:text-[#991B1B] dark:hover:text-[#F87171] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Balance */}
                <div>
                  <span className="text-xs text-[#6E6E73] dark:text-[#8E8E93] block">
                    Saldo Disponível
                  </span>
                  <div className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums mt-1">
                    {formatCurrency(currentBalanceCents)}
                  </div>
                </div>

                {/* Yield Footer */}
                <div className="pt-4 border-t border-[#E5E5E0] dark:border-[#222225] flex items-center justify-between text-xs">
                  {hasYield ? (
                    <>
                      <div className="text-[#6E6E73] dark:text-[#8E8E93]">
                        <span className="font-medium text-[#111111] dark:text-[#F5F5F5]">
                          {yieldConfig.ratePct}% do {yieldConfig.type}
                        </span>
                        <span className="block text-[11px] font-mono tabular-nums mt-0.5">
                          Est. ~{formatCurrency(yieldEstimateAnnualCents)} / ano
                        </span>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] block">
                          Mês
                        </span>
                        <span className="font-semibold text-[#166534] dark:text-[#4ADE80]">
                          +{formatCurrency(yieldConfig.accruedYieldCents)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <span className="text-[#6E6E73] dark:text-[#8E8E93]">
                      Conta operacional sem remuneração automática
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Bank Account Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
              <h2 className="font-editorial text-lg font-semibold text-[#111111] dark:text-[#F5F5F5]">
                Nova Conta Bancária
              </h2>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                aria-label="Fechar modal"
                className="p-1 text-[#6E6E73] hover:text-[#111111] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAccount} className="space-y-4">
              {formError && (
                <p className="text-xs text-[#991B1B] dark:text-[#F87171]">{formError}</p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="acc-name" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                    Nome da Conta
                  </label>
                  <input
                    id="acc-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: BTG Principal"
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5] focus:outline-none focus:border-[#111111] dark:focus:border-[#F5F5F5]"
                  />
                </div>

                <div>
                  <label htmlFor="acc-inst" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                    Instituição
                  </label>
                  <input
                    id="acc-inst"
                    type="text"
                    required
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    placeholder="Ex: BTG Pactual"
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5] focus:outline-none focus:border-[#111111] dark:focus:border-[#F5F5F5]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="acc-ownership" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                    Titularidade
                  </label>
                  <select
                    id="acc-ownership"
                    value={ownership}
                    onChange={(e) => setOwnership(e.target.value as AccountOwnership)}
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5]"
                  >
                    <option value="PF">Pessoa Física (PF)</option>
                    <option value="PJ">Pessoa Jurídica (PJ)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="acc-type" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                    Tipo
                  </label>
                  <select
                    id="acc-type"
                    value={type}
                    onChange={(e) => setType(e.target.value as AccountType)}
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5]"
                  >
                    <option value="CHECKING">Conta Corrente</option>
                    <option value="SAVINGS">Poupança / Reserva</option>
                    <option value="BROKERAGE">Corretora (Caixa)</option>
                    <option value="CASH">Dinheiro em Espécie</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="acc-balance" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                    Saldo Inicial (R$)
                  </label>
                  <input
                    id="acc-balance"
                    type="text"
                    value={initialBalanceInput}
                    onChange={(e) => setInitialBalanceInput(e.target.value)}
                    placeholder="0,00"
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
                  />
                </div>

                <div>
                  <label htmlFor="acc-yield-type" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                    Rendimento
                  </label>
                  <select
                    id="acc-yield-type"
                    value={yieldType}
                    onChange={(e) => setYieldType(e.target.value as AccountYieldType)}
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5]"
                  >
                    <option value="CDI">CDI</option>
                    <option value="SELIC">Selic</option>
                    <option value="NONE">Sem rendimento</option>
                  </select>
                </div>

                {yieldType !== 'NONE' && (
                  <div>
                    <label htmlFor="acc-yield-rate" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                      Taxa (% {yieldType})
                    </label>
                    <input
                      id="acc-yield-rate"
                      type="text"
                      value={yieldRateInput}
                      onChange={(e) => setYieldRateInput(e.target.value)}
                      placeholder="100"
                      className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
                    />
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="acc-notes" className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                  Observações (opcional)
                </label>
                <input
                  id="acc-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex: Conta exclusiva para reserva tributária"
                  className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5]"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="flex-1 py-2.5 rounded-lg bg-[#F0F0EC] dark:bg-[#18181B] text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
                >
                  Adicionar Conta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
