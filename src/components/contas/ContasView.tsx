import React, { useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  X,
  Star,
  CreditCard as CreditCardIcon,
  Calendar,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { AppState } from '../../services/storage';
import {
  calculateCardStatementBreakdown,
  calculateCashAccountsSummary,
  calculateCreditCardLiabilities,
  formatCurrency,
  getDefaultAccount,
  getEffectiveStatementMonth,
  isCreditCardExpense,
  parseCurrencyToCents,
  sortAccountsWithDefaultFirst,
} from '../../domain/financial';
import {
  FinancialAccount,
  AccountOwnership,
  AccountType,
  AccountYieldType,
  CreditCard,
} from '../../types';

interface ContasViewProps {
  state: AppState;
  onOpenQuickAdd: () => void;
  onAddAccount: (account: FinancialAccount, linkedCard?: CreditCard) => void;
  onUpdateAccount: (account: FinancialAccount) => void;
  onRemoveAccount: (accountId: string) => void;
  onSetDefaultAccount: (accountId: string) => void;
  onAddCreditCard: (card: CreditCard) => void;
  onUpdateCreditCard: (card: CreditCard) => void;
  onRemoveCreditCard: (cardId: string) => void;
  onPayCreditCardBill: (
    card: CreditCard,
    amountCents: number,
    payingAccountId: string,
    dateIso: string,
    billingMonth?: string
  ) => void;
  onInstallmentCardBill: (
    card: CreditCard,
    amountCents: number,
    installmentCount: number,
    monthlyInterestRatePct: number,
    billingMonth: string
  ) => void;
  onReconcileAccountBalance?: (accountId: string, targetBalanceCents: number) => void;
  onReconcileCardStatement?: (card: CreditCard, targetBillCents: number, referenceMonth: string) => void;
  onAssignUnassignedCardExpenses?: (targetCardId: string) => void;
}

export const ContasView: React.FC<ContasViewProps> = ({
  state,
  onOpenQuickAdd,
  onAddAccount,
  onUpdateAccount,
  onRemoveAccount,
  onSetDefaultAccount,
  onAddCreditCard,
  onUpdateCreditCard,
  onRemoveCreditCard,
  onPayCreditCardBill,
  onInstallmentCardBill,
  onReconcileAccountBalance,
  onReconcileCardStatement,
  onAssignUnassignedCardExpenses,
}) => {
  const [expandedHistoryCardId, setExpandedHistoryCardId] = useState<string | null>(null);
  const [assignTargetCardId, setAssignTargetCardId] = useState<string>('');
  const [editingStatementKey, setEditingStatementKey] = useState<string | null>(null); // `${cardId}:${ym}`
  const [statementStatusDraft, setStatementStatusDraft] = useState<'OPEN' | 'CLOSED' | 'PAID' | 'INSTALLMENT'>('OPEN');
  const [statementNoteDraft, setStatementNoteDraft] = useState('');
  const [reconcilingAccId, setReconcilingAccId] = useState<string | null>(null);
  const [reconcileAccInput, setReconcileAccInput] = useState('');
  const [reconcilingCardId, setReconcilingCardId] = useState<string | null>(null);
  const [reconcileCardInput, setReconcileCardInput] = useState('');
  const [filterOwnership, setFilterOwnership] = useState<'ALL' | AccountOwnership>('ALL');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isAddCardModalOpen, setIsAddCardModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<FinancialAccount | null>(null);
  const [editingCard, setEditingCard] = useState<CreditCard | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [confirmRemoveCardId, setConfirmRemoveCardId] = useState<string | null>(null);

  // Pay bill inline state
  const [payingCardId, setPayingCardId] = useState<string | null>(null);
  const [payAmountInput, setPayAmountInput] = useState('');
  const [payAccountId, setPayAccountId] = useState('');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payBillingMonth, setPayBillingMonth] = useState(() => new Date().toISOString().slice(0, 7));

  // Installment bill inline state
  const [installmentCardId, setInstallmentCardId] = useState<string | null>(null);
  const [instBillAmountInput, setInstBillAmountInput] = useState('');
  const [instBillCount, setInstBillCount] = useState(6);
  const [instBillInterestInput, setInstBillInterestInput] = useState('');
  const [instBillMonth, setInstBillMonth] = useState(() => new Date().toISOString().slice(0, 7));

  // New Account Form States
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [ownership, setOwnership] = useState<AccountOwnership>('PF');
  const [type, setType] = useState<AccountType>('CHECKING');
  const [initialBalanceInput, setInitialBalanceInput] = useState('');
  const [yieldType, setYieldType] = useState<AccountYieldType>('CDI');
  const [yieldRateInput, setYieldRateInput] = useState('100');
  const [notes, setNotes] = useState('');
  const [setAsDefault, setSetAsDefault] = useState(false);
  const [includeLinkedCard, setIncludeLinkedCard] = useState(false);
  const [linkedCardName, setLinkedCardName] = useState('');
  const [linkedCardLimitInput, setLinkedCardLimitInput] = useState('');
  const [linkedCardClosingDay, setLinkedCardClosingDay] = useState('25');
  const [linkedCardDueDay, setLinkedCardDueDay] = useState('5');
  const [formError, setFormError] = useState<string | null>(null);

  // Standalone New Credit Card Form States
  const [cardName, setCardName] = useState('');
  const [cardLinkedAccountId, setCardLinkedAccountId] = useState('');
  const [cardLimitInput, setCardLimitInput] = useState('');
  const [cardClosingDay, setCardClosingDay] = useState('25');
  const [cardDueDay, setCardDueDay] = useState('5');
  const [cardFormError, setCardFormError] = useState<string | null>(null);

  const summary = calculateCashAccountsSummary(state.accounts, state.transactions);
  const cardLiabilities = calculateCreditCardLiabilities(
    state.accounts,
    state.creditCards,
    state.transactions
  );
  const bankAccounts = sortAccountsWithDefaultFirst(
    state.accounts.filter((a) => a.type !== 'CREDIT_CARD')
  );
  const defaultAccount = getDefaultAccount(state.accounts);

  const filteredAccounts = summary.accountsWithBalances
    .filter((item) => {
      if (filterOwnership === 'ALL') return true;
      return item.account.ownership === filterOwnership;
    })
    .sort((a, b) => {
      if (a.account.id === defaultAccount?.id) return -1;
      if (b.account.id === defaultAccount?.id) return 1;
      return 0;
    });

  const clampDay = (raw: string, fallback: number): number => {
    const parsed = parseInt(raw, 10);
    if (isNaN(parsed)) return fallback;
    return Math.max(1, Math.min(31, parsed));
  };

  const resetForm = () => {
    setName('');
    setInstitution('');
    setOwnership('PF');
    setType('CHECKING');
    setInitialBalanceInput('');
    setYieldType('CDI');
    setYieldRateInput('100');
    setNotes('');
    setSetAsDefault(bankAccounts.length === 0);
    setIncludeLinkedCard(false);
    setLinkedCardName('');
    setLinkedCardLimitInput('');
    setLinkedCardClosingDay('25');
    setLinkedCardDueDay('5');
    setFormError(null);
  };

  const openAddCardModal = (preselectedAccountId?: string) => {
    const targetAccId = preselectedAccountId || defaultAccount?.id || bankAccounts[0]?.id || '';
    const targetAcc = bankAccounts.find((a) => a.id === targetAccId);
    setCardLinkedAccountId(targetAccId);
    setCardName(targetAcc ? `Cartão ${targetAcc.institution}` : '');
    setCardLimitInput('');
    setCardClosingDay('25');
    setCardDueDay('5');
    setCardFormError(null);
    setIsAddCardModalOpen(true);
  };

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !institution.trim()) {
      setFormError('Informe o nome da conta e a instituição bancária.');
      return;
    }

    const initialBalanceCents = parseCurrencyToCents(initialBalanceInput);
    const parsedRate = parseFloat(yieldRateInput.replace(',', '.')) || 100;
    if (editingAccount) {
      onUpdateAccount({
        ...editingAccount,
        name: name.trim(),
        institution: institution.trim(),
        type,
        ownership,
        initialBalanceCents,
        isDefault: setAsDefault || editingAccount.isDefault,
        notes: notes.trim() || undefined,
        yieldConfig:
          yieldType !== 'NONE'
            ? {
                type: yieldType,
                ratePct: parsedRate,
                accruedYieldCents: editingAccount.yieldConfig?.accruedYieldCents || 0,
                benchmarkAnnualPct: editingAccount.yieldConfig?.benchmarkAnnualPct || 10.75,
              }
            : undefined,
      });
      setEditingAccount(null);
      resetForm();
      setIsAddModalOpen(false);
      return;
    }

    const accountId = `acc_${Date.now()}`;

    const newAccount: FinancialAccount = {
      id: accountId,
      name: name.trim(),
      institution: institution.trim(),
      type,
      ownership,
      currency: state.userProfile?.currency || 'BRL',
      initialBalanceCents,
      color: ownership === 'PJ' ? '#3F3F46' : '#52525B',
      isActive: true,
      isDefault: setAsDefault || bankAccounts.length === 0,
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

    let linkedCard: CreditCard | undefined;
    if (includeLinkedCard) {
      const closing = clampDay(linkedCardClosingDay, 25);
      const due = clampDay(linkedCardDueDay, 5);
      linkedCard = {
        id: `cc_${Date.now()}`,
        name: linkedCardName.trim() || `Cartão ${institution.trim()}`,
        institution: institution.trim(),
        creditLimitCents: parseCurrencyToCents(linkedCardLimitInput),
        closingDay: closing,
        dueDay: due,
        linkedAccountId: accountId,
        currency: state.userProfile?.currency || 'BRL',
        color: ownership === 'PJ' ? '#3F3F46' : '#52525B',
      };
    }

    onAddAccount(newAccount, linkedCard);
    resetForm();
    setIsAddModalOpen(false);
  };

  const handleCreateCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardName.trim()) {
      setCardFormError('Informe o nome do cartão.');
      return;
    }
    const linkedAcc = bankAccounts.find((a) => a.id === cardLinkedAccountId);
    if (!linkedAcc) {
      setCardFormError('Selecione uma conta bancária associada.');
      return;
    }

    if (editingCard) {
      onUpdateCreditCard({
        ...editingCard,
        name: cardName.trim(),
        institution: linkedAcc.institution,
        creditLimitCents: parseCurrencyToCents(cardLimitInput),
        closingDay: clampDay(cardClosingDay, 25),
        dueDay: clampDay(cardDueDay, 5),
        linkedAccountId: linkedAcc.id,
        currency: linkedAcc.currency || 'BRL',
      });
      setEditingCard(null);
      setIsAddCardModalOpen(false);
      return;
    }

    const newCard: CreditCard = {
      id: `cc_${Date.now()}`,
      name: cardName.trim(),
      institution: linkedAcc.institution,
      creditLimitCents: parseCurrencyToCents(cardLimitInput),
      closingDay: clampDay(cardClosingDay, 25),
      dueDay: clampDay(cardDueDay, 5),
      linkedAccountId: linkedAcc.id,
      currency: linkedAcc.currency || 'BRL',
      color: linkedAcc.ownership === 'PJ' ? '#3F3F46' : '#52525B',
    };

    onAddCreditCard(newCard);
    setIsAddCardModalOpen(false);
  };

  const handleStartPayBill = (card: CreditCard) => {
    const breakdown = calculateCardStatementBreakdown(card, state.transactions);
    const openBill = breakdown.currentBillCents;
    setInstallmentCardId(null);
    setPayingCardId(card.id);
    setPayAmountInput(openBill > 0 ? (openBill / 100).toFixed(2).replace('.', ',') : '');
    setPayAccountId(card.linkedAccountId || defaultAccount?.id || bankAccounts[0]?.id || '');
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayBillingMonth(breakdown.referenceMonth);
  };

  const handleConfirmPayBill = (e: React.FormEvent, card: CreditCard) => {
    e.preventDefault();
    const amountCents = parseCurrencyToCents(payAmountInput);
    if (amountCents <= 0 || !payAccountId) return;
    onPayCreditCardBill(card, amountCents, payAccountId, payDate, payBillingMonth);
    setPayingCardId(null);
  };

  const handleStartInstallmentBill = (card: CreditCard) => {
    const breakdown = calculateCardStatementBreakdown(card, state.transactions);
    const openBill = breakdown.currentBillCents;
    setPayingCardId(null);
    setInstallmentCardId(card.id);
    setInstBillAmountInput(openBill > 0 ? (openBill / 100).toFixed(2).replace('.', ',') : '');
    setInstBillCount(6);
    setInstBillInterestInput('');
    setInstBillMonth(breakdown.referenceMonth);
  };

  const handleConfirmInstallmentBill = (e: React.FormEvent, card: CreditCard) => {
    e.preventDefault();
    const amountCents = parseCurrencyToCents(instBillAmountInput);
    const rate = Math.max(0, parseFloat(instBillInterestInput.replace(',', '.')) || 0);
    if (amountCents <= 0 || instBillCount < 2) return;
    onInstallmentCardBill(card, amountCents, instBillCount, rate, instBillMonth);
    setInstallmentCardId(null);
  };

  const openEditAccountModal = (acc: FinancialAccount) => {
    setEditingAccount(acc);
    setName(acc.name);
    setInstitution(acc.institution);
    setOwnership(acc.ownership);
    setType(acc.type);
    setInitialBalanceInput((acc.initialBalanceCents / 100).toFixed(2).replace('.', ','));
    setYieldType(acc.yieldConfig?.type || 'NONE');
    setYieldRateInput(String(acc.yieldConfig?.ratePct ?? 100));
    setNotes(acc.notes || '');
    setSetAsDefault(!!acc.isDefault);
    setIncludeLinkedCard(false);
    setFormError(null);
    setIsAddModalOpen(true);
  };

  const openEditCardModal = (card: CreditCard) => {
    setEditingCard(card);
    setCardName(card.name);
    setCardLinkedAccountId(card.linkedAccountId);
    setCardLimitInput((card.creditLimitCents / 100).toFixed(2).replace('.', ','));
    setCardClosingDay(String(card.closingDay));
    setCardDueDay(String(card.dueDay));
    setCardFormError(null);
    setIsAddCardModalOpen(true);
  };

  return (
    <div className="space-y-8 pb-24 md:pb-8 animate-swiss">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F5]">
            Dinheiro em Conta & Cartões
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenQuickAdd}
            className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F0F0EC] dark:hover:bg-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
          >
            Movimentação
          </button>
          {bankAccounts.length > 0 && (
            <button
              type="button"
              onClick={() => openAddCardModal()}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F0F0EC] dark:hover:bg-[#18181B] transition-colors whitespace-nowrap cursor-pointer"
            >
              <CreditCardIcon className="w-3.5 h-3.5" />
              <span>Novo Cartão</span>
            </button>
          )}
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
            {summary.accountsWithBalances.length}{' '}
            {summary.accountsWithBalances.length === 1 ? 'conta ativa' : 'contas ativas'}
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
            Faturas em Aberto (Passivos)
          </span>
          <div
            className={`text-xl sm:text-2xl font-semibold font-mono tabular-nums mt-2 ${
              cardLiabilities.totalCardLiabilityCents > 0
                ? 'text-[#991B1B] dark:text-[#F87171]'
                : 'text-[#111111] dark:text-[#F5F5F5]'
            }`}
          >
            {formatCurrency(cardLiabilities.totalCardLiabilityCents)}
          </div>
          <span className="text-xs text-[#98989D] dark:text-[#636366] mt-1 block">
            {state.creditCards.length}{' '}
            {state.creditCards.length === 1 ? 'cartão associado' : 'cartões associados'}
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
            const isDefault = defaultAccount?.id === account.id;
            const linkedCards = state.creditCards.filter(
              (c) => c.linkedAccountId === account.id
            );

            return (
              <div
                key={account.id}
                className={`p-6 rounded-xl bg-white dark:bg-[#0F0F10] border flex flex-col justify-between space-y-5 transition-colors ${
                  isDefault
                    ? 'border-[#111111]/45 dark:border-[#F5F5F5]/45'
                    : 'border-[#E5E5E0] dark:border-[#222225]'
                }`}
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
                        {account.name}
                      </h3>
                      {isDefault && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-[10px] font-semibold uppercase tracking-wide">
                          <Star className="w-2.5 h-2.5 fill-current" />
                          Padrão
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5 flex items-center gap-1.5">
                      <span>{account.institution}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-medium">
                        {account.ownership === 'PJ' ? 'PJ' : 'PF'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!isDefault && !isConfirming && (
                      <button
                        type="button"
                        onClick={() => onSetDefaultAccount(account.id)}
                        title="Definir como conta padrão para novos lançamentos"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-[#F5F5F5] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] transition-colors cursor-pointer"
                      >
                        <Star className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Definir padrão</span>
                      </button>
                    )}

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
                      <>
                        <button
                          type="button"
                          onClick={() => openEditAccountModal(account)}
                          aria-label={`Editar conta ${account.name}`}
                          className="p-1.5 rounded-lg text-[#98989D] hover:text-[#111111] dark:hover:text-[#F5F5F5] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(account.id)}
                          aria-label={`Remover conta ${account.name}`}
                          className="p-1.5 rounded-lg text-[#98989D] hover:text-[#991B1B] dark:hover:text-[#F87171] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Balance */}
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[#6E6E73] dark:text-[#8E8E93] block">
                      Saldo Disponível
                    </span>
                    {onReconcileAccountBalance && (
                      <button
                        type="button"
                        onClick={() => {
                          setReconcilingAccId(reconcilingAccId === account.id ? null : account.id);
                          setReconcileAccInput((currentBalanceCents / 100).toFixed(2).replace('.', ','));
                        }}
                        className="text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-[#F5F5F5] hover:underline cursor-pointer"
                      >
                        Conciliar saldo
                      </button>
                    )}
                  </div>
                  <div className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums mt-1">
                    {formatCurrency(currentBalanceCents)}
                  </div>
                  {reconcilingAccId === account.id && onReconcileAccountBalance && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const targetCents = parseCurrencyToCents(reconcileAccInput);
                        onReconcileAccountBalance(account.id, targetCents);
                        setReconcilingAccId(null);
                      }}
                      className="mt-2 flex items-center gap-2"
                    >
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="Ex: 277,68"
                        value={reconcileAccInput}
                        onChange={(e) => setReconcileAccInput(e.target.value)}
                        className="w-32 px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
                      >
                        Ajustar
                      </button>
                    </form>
                  )}
                </div>

                {/* Associated Credit Cards Preview */}
                {linkedCards.length > 0 && (
                  <div className="space-y-1.5">
                    {linkedCards.map((card) => {
                      const billCents = cardLiabilities.byCardId[card.id] ?? 0;
                      return (
                        <div
                          key={card.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225] text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <CreditCardIcon className="w-3.5 h-3.5 text-[#6E6E73] dark:text-[#8E8E93] shrink-0" />
                            <div className="min-w-0">
                              <span className="font-medium text-[#111111] dark:text-[#F5F5F5] block truncate">
                                {card.name}
                              </span>
                              <span className="text-[10px] font-mono text-[#6E6E73] dark:text-[#8E8E93]">
                                Fecha dia {card.closingDay} · Vence dia {card.dueDay}
                              </span>
                            </div>
                          </div>
                          <span
                            className={`font-mono font-semibold tabular-nums shrink-0 ${
                              billCents > 0
                                ? 'text-[#991B1B] dark:text-[#F87171]'
                                : 'text-[#6E6E73] dark:text-[#8E8E93]'
                            }`}
                          >
                            {formatCurrency(billCents)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Yield Footer */}
                <div className="pt-4 border-t border-[#E5E5E0] dark:border-[#222225] flex items-center justify-between gap-2 text-xs">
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
                    <div className="flex items-center justify-between w-full gap-2">
                      <span className="text-[#6E6E73] dark:text-[#8E8E93]">
                        Conta operacional sem remuneração
                      </span>
                      <button
                        type="button"
                        onClick={() => openAddCardModal(account.id)}
                        className="text-[11px] font-medium text-[#111111] dark:text-[#F5F5F5] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        + Cartão
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================================================================= */}
      {/* CREDIT CARDS & OPEN LIABILITIES (PASSIVOS) SECTION                 */}
      {/* ================================================================= */}
      <section className="space-y-4 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[#111111] dark:text-[#F5F5F5]">
              Cartões de Crédito & Passivos
            </h2>
            <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5">
              Compras no crédito somam nos Passivos sem debitar a conta até o pagamento da fatura
            </p>
          </div>
          {bankAccounts.length > 0 && (
            <button
              type="button"
              onClick={() => openAddCardModal()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E5E0] dark:border-[#222225] bg-white dark:bg-[#0F0F10] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] transition-colors cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Associar Cartão</span>
            </button>
          )}
        </div>

        {state.creditCards.length === 0 ? (
          <div className="p-8 rounded-xl bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] text-center space-y-3">
            <CreditCardIcon className="w-6 h-6 mx-auto text-[#98989D]" />
            <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93]">
              Nenhum cartão de crédito associado ainda. Associe um cartão a uma conta para controlar
              fechamento, vencimento e faturas nos Passivos.
            </p>
            {bankAccounts.length > 0 && (
              <button
                type="button"
                onClick={() => openAddCardModal()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Cadastrar Cartão</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {state.creditCards.map((card) => {
              const linkedAcc = state.accounts.find((a) => a.id === card.linkedAccountId);
              const breakdown = calculateCardStatementBreakdown(card, state.transactions);
              const openBillCents = breakdown.currentBillCents;
              const futureInstallmentsCents = breakdown.futureInstallmentsCents;
              const totalCardCents = breakdown.totalRemainingCents;
              const limitPct =
                card.creditLimitCents > 0
                  ? Math.min(100, Math.round((totalCardCents / card.creditLimitCents) * 100))
                  : 0;
              const isPaying = payingCardId === card.id;
              const isInstallmenting = installmentCardId === card.id;
              const isConfirmingRemove = confirmRemoveCardId === card.id;

              return (
                <div
                  key={card.id}
                  className="p-5 rounded-xl bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[#111111] dark:text-[#F5F5F5] flex items-center gap-2">
                        <CreditCardIcon className="w-4 h-4 text-[#6E6E73] dark:text-[#8E8E93] shrink-0" />
                        <span className="truncate">{card.name}</span>
                      </h3>
                      <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5">
                        Conta: {linkedAcc ? `${linkedAcc.name} (${linkedAcc.ownership})` : card.institution}
                      </p>
                    </div>

                    {isConfirmingRemove ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onRemoveCreditCard(card.id);
                            setConfirmRemoveCardId(null);
                          }}
                          className="px-2 py-1 rounded bg-[#991B1B] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Remover
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveCardId(null)}
                          className="px-2 py-1 text-[11px] text-[#6E6E73] cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditCardModal(card)}
                          aria-label={`Editar cartão ${card.name}`}
                          className="p-1.5 rounded-lg text-[#98989D] hover:text-[#111111] dark:hover:text-[#F5F5F5] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveCardId(card.id)}
                          aria-label={`Remover cartão ${card.name}`}
                          className="p-1.5 rounded-lg text-[#98989D] hover:text-[#991B1B] dark:hover:text-[#F87171] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Open Bill + Dates */}
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] block">
                        Fatura Atual ({breakdown.referenceMonth})
                      </span>
                      <span
                        className={`text-2xl font-semibold font-mono tabular-nums mt-0.5 block ${
                          openBillCents > 0
                            ? 'text-[#991B1B] dark:text-[#F87171]'
                            : 'text-[#111111] dark:text-[#F5F5F5]'
                        }`}
                      >
                        {formatCurrency(openBillCents)}
                      </span>
                      {futureInstallmentsCents > 0 && (
                        <span className="text-[11px] font-mono text-[#6E6E73] dark:text-[#8E8E93] mt-0.5 block">
                          + {formatCurrency(futureInstallmentsCents)} em faturas futuras
                        </span>
                      )}
                    </div>

                    <div className="text-right text-[11px] font-mono text-[#6E6E73] dark:text-[#8E8E93] space-y-0.5">
                      <div className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        <span>Fecha dia {card.closingDay}</span>
                      </div>
                      <div className="font-semibold text-[#111111] dark:text-[#F5F5F5]">
                        Vence dia {card.dueDay}
                      </div>
                    </div>
                  </div>

                  {/* Limit Progress */}
                  {card.creditLimitCents > 0 && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-[#6E6E73] dark:text-[#8E8E93] font-mono tabular-nums">
                        <span>Limite {formatCurrency(card.creditLimitCents)}</span>
                        <span>{limitPct}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#EBEBE6] dark:bg-[#1F1F23] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            limitPct >= 85
                              ? 'bg-[#991B1B] dark:bg-[#F87171]'
                              : 'bg-[#111111] dark:bg-[#F5F5F5]'
                          }`}
                          style={{ width: `${limitPct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Pay Bill Action or Inline Form */}
                  {isPaying ? (
                    <form
                      onSubmit={(e) => handleConfirmPayBill(e, card)}
                      className="pt-3 border-t border-[#E5E5E0] dark:border-[#222225] space-y-2.5"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                            Valor Pago (R$)
                          </label>
                          <input
                            type="text"
                            required
                            value={payAmountInput}
                            onChange={(e) => setPayAmountInput(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                            Data Pagamento
                          </label>
                          <input
                            type="date"
                            required
                            value={payDate}
                            onChange={(e) => setPayDate(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs font-mono text-[#111111] dark:text-[#F5F5F5]"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                          Conta Pagadora
                        </label>
                        <select
                          value={payAccountId}
                          onChange={(e) => setPayAccountId(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs text-[#111111] dark:text-[#F5F5F5]"
                        >
                          {bankAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.name} ({acc.ownership})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                          Mês de Referência da Fatura
                        </label>
                        <input
                          type="month"
                          required
                          value={payBillingMonth}
                          onChange={(e) => setPayBillingMonth(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs font-mono text-[#111111] dark:text-[#F5F5F5]"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setPayingCardId(null)}
                          className="flex-1 py-1.5 rounded-lg border border-[#E5E5E0] dark:border-[#222225] text-xs text-[#6E6E73] dark:text-[#8E8E93] cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="flex-1 py-1.5 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
                        >
                          Quitar Fatura
                        </button>
                      </div>
                    </form>
                  ) : isInstallmenting ? (
                    <form
                      onSubmit={(e) => handleConfirmInstallmentBill(e, card)}
                      className="pt-3 border-t border-[#E5E5E0] dark:border-[#222225] space-y-2.5"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                            Valor da Fatura (R$)
                          </label>
                          <input
                            type="text"
                            required
                            value={instBillAmountInput}
                            onChange={(e) => setInstBillAmountInput(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                            Mês da Fatura
                          </label>
                          <input
                            type="month"
                            required
                            value={instBillMonth}
                            onChange={(e) => setInstBillMonth(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs font-mono text-[#111111] dark:text-[#F5F5F5]"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                            Parcelas (2x–24x)
                          </label>
                          <input
                            type="number"
                            min={2}
                            max={24}
                            required
                            value={instBillCount}
                            onChange={(e) =>
                              setInstBillCount(Math.max(2, Math.min(24, parseInt(e.target.value, 10) || 2)))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs font-mono text-[#111111] dark:text-[#F5F5F5]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                            Juros (% a.m.)
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="0,00"
                            value={instBillInterestInput}
                            onChange={(e) => setInstBillInterestInput(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs font-mono text-[#111111] dark:text-[#F5F5F5]"
                          />
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setInstallmentCardId(null)}
                          className="flex-1 py-1.5 rounded-lg border border-[#E5E5E0] dark:border-[#222225] text-xs text-[#6E6E73] dark:text-[#8E8E93] cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="flex-1 py-1.5 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
                        >
                          Parcelar Fatura
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="pt-3 border-t border-[#E5E5E0] dark:border-[#222225] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                        {openBillCents > 0
                          ? 'Quitação abate apenas a fatura do mês selecionado'
                          : 'Fatura do mês zerada'}
                      </span>
                      {openBillCents > 0 && bankAccounts.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleStartInstallmentBill(card)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#E5E5E0] dark:border-[#27272A] text-[11px] font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] cursor-pointer"
                          >
                            Parcelar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartPayBill(card)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-[11px] font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Pagar Fatura</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Statement History Toggle & Breakdown */}
                  {onReconcileCardStatement && (
                    <div className="pt-2 border-t border-[#E5E5E0]/70 dark:border-[#222225]/70">
                      {reconcilingCardId === card.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const targetCents = parseCurrencyToCents(reconcileCardInput);
                            onReconcileCardStatement(card, targetCents, breakdown.referenceMonth);
                            setReconcilingCardId(null);
                          }}
                          className="space-y-2"
                        >
                          <p className="text-[10px] text-[#6E6E73] dark:text-[#8E8E93]">
                            Define a fatura <strong>{breakdown.referenceMonth}</strong> exatamente neste valor e marca faturas anteriores como <strong>Pagas</strong> (sem debitar a conta).
                          </p>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="Ex: 1833,62"
                              value={reconcileCardInput}
                              onChange={(e) => setReconcileCardInput(e.target.value)}
                              className="w-32 px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
                            />
                            <button
                              type="submit"
                              className="px-3 py-1.5 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
                            >
                              Conciliar {breakdown.referenceMonth}
                            </button>
                            <button
                              type="button"
                              onClick={() => setReconcilingCardId(null)}
                              className="px-2 py-1.5 text-[11px] text-[#6E6E73] cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setReconcilingCardId(card.id);
                            setReconcileCardInput((openBillCents / 100).toFixed(2).replace('.', ','));
                          }}
                          className="text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-[#F5F5F5] hover:underline cursor-pointer"
                        >
                          Conciliar fatura {breakdown.referenceMonth} e quitar anteriores
                        </button>
                      )}
                    </div>
                  )}
                  {(() => {
                    const cardTxs = state.transactions.filter(
                      (t) => t.status !== 'VOIDED' && t.creditCardId === card.id
                    );
                    if (cardTxs.length === 0) return null;
                    const monthMap = new Map<string, { charges: number; payments: number; count: number }>();
                    for (const t of cardTxs) {
                      const m = getEffectiveStatementMonth(t, card);
                      const cur = monthMap.get(m) || { charges: 0, payments: 0, count: 0 };
                      if (isCreditCardExpense(t)) {
                        cur.charges += t.amountCents;
                        cur.count += 1;
                      } else if (t.type === 'CARD_PAYMENT' || (t.type === 'REFUND' && t.paymentMethod === 'CREDIT_CARD')) {
                        cur.payments += t.amountCents;
                      }
                      monthMap.set(m, cur);
                    }
                    const months = Array.from(monthMap.entries()).sort((a, b) => b[0].localeCompare(a[0]));
                    const isExpanded = expandedHistoryCardId === card.id;
                    return (
                      <div className="pt-2 border-t border-[#E5E5E0]/70 dark:border-[#222225]/70">
                        <button
                          type="button"
                          onClick={() => setExpandedHistoryCardId(isExpanded ? null : card.id)}
                          className="text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-[#F5F5F5] cursor-pointer"
                        >
                          {isExpanded ? 'Ocultar faturas' : `Ver histórico de faturas (${months.length})`}
                        </button>
                        {isExpanded && (
                          <div className="mt-2 space-y-1.5 max-h-64 overflow-y-auto pr-1">
                            {months.map(([ym, info]) => {
                              const rem = Math.max(0, info.charges - info.payments);
                              const isFuture = ym > breakdown.referenceMonth;
                              const override = card.statementStatuses?.[ym];
                              const effectiveStatus =
                                override?.status ||
                                (rem === 0 && info.charges > 0
                                  ? 'PAID'
                                  : isFuture
                                  ? 'OPEN'
                                  : ym < breakdown.referenceMonth
                                  ? 'CLOSED'
                                  : 'OPEN');
                              const stKey = `${card.id}:${ym}`;
                              const isEditingSt = editingStatementKey === stKey;
                              const statusLabel =
                                effectiveStatus === 'PAID'
                                  ? 'Paga'
                                  : effectiveStatus === 'INSTALLMENT'
                                  ? 'Parcelada'
                                  : effectiveStatus === 'CLOSED'
                                  ? `Fechada · ${formatCurrency(rem)}`
                                  : isFuture
                                  ? 'Futura'
                                  : `Aberta · ${formatCurrency(rem)}`;
                              const statusClass =
                                effectiveStatus === 'PAID'
                                  ? 'bg-[#DCFCE7] dark:bg-[#14532D]/40 text-[#166534] dark:text-[#4ADE80]'
                                  : effectiveStatus === 'INSTALLMENT'
                                  ? 'bg-[#FEF3C7] dark:bg-[#291E08]/60 text-[#92400E] dark:text-[#FBBF24]'
                                  : isFuture
                                  ? 'bg-[#EBEBE6] dark:bg-[#27272A] text-[#6E6E73] dark:text-[#A1A1AA]'
                                  : 'bg-[#FEF2F2] dark:bg-[#2A1215] text-[#991B1B] dark:text-[#FCA5A5]';

                              return (
                                <div
                                  key={ym}
                                  className="rounded-lg bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225] p-2 space-y-1.5"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isEditingSt) {
                                        setEditingStatementKey(null);
                                      } else {
                                        setEditingStatementKey(stKey);
                                        setStatementStatusDraft(effectiveStatus);
                                        setStatementNoteDraft(override?.note || '');
                                      }
                                    }}
                                    className="w-full flex items-center justify-between text-[11px] font-mono cursor-pointer text-left"
                                  >
                                    <div>
                                      <span className="font-semibold text-[#111111] dark:text-[#F5F5F5]">{ym}</span>
                                      <span className="ml-2 text-[#6E6E73] dark:text-[#8E8E93]">
                                        {info.count} {info.count === 1 ? 'compra' : 'compras'}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <span className="text-[#111111] dark:text-[#F5F5F5] tabular-nums">
                                        {formatCurrency(info.charges)}
                                      </span>
                                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${statusClass}`}>
                                        {statusLabel}
                                      </span>
                                    </div>
                                  </button>

                                  {override?.note && !isEditingSt && (
                                    <p className="text-[10px] text-[#6E6E73] dark:text-[#8E8E93] font-mono px-0.5">
                                      {override.note}
                                    </p>
                                  )}

                                  {isEditingSt && (
                                    <div className="pt-1.5 border-t border-[#E5E5E0] dark:border-[#222225] space-y-1.5 text-[11px]">
                                      {(() => {
                                        const stTxs = cardTxs
                                          .filter(
                                            (t) =>
                                              getEffectiveStatementMonth(t, card) === ym &&
                                              isCreditCardExpense(t)
                                          )
                                          .sort((a, b) => a.date.localeCompare(b.date));
                                        if (stTxs.length === 0) return null;
                                        return (
                                          <div className="max-h-32 overflow-y-auto space-y-1 pb-1.5 border-b border-[#E5E5E0]/70 dark:border-[#222225]/70">
                                            {stTxs.map((t) => (
                                              <div key={t.id} className="flex items-center justify-between text-[10px] font-mono text-[#6E6E73] dark:text-[#A1A1AA]">
                                                <span className="truncate pr-2">
                                                  {t.date.slice(5).split('-').reverse().join('/')} · {t.description}
                                                </span>
                                                <span className="shrink-0 tabular-nums text-[#111111] dark:text-[#F5F5F5]">
                                                  {formatCurrency(t.amountCents)}
                                                </span>
                                              </div>
                                            ))}
                                          </div>
                                        );
                                      })()}
                                      <div className="flex flex-wrap gap-1">
                                        {(['OPEN', 'CLOSED', 'PAID', 'INSTALLMENT'] as const).map((st) => (
                                          <button
                                            key={st}
                                            type="button"
                                            onClick={() => setStatementStatusDraft(st)}
                                            className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                                              statementStatusDraft === st
                                                ? 'bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B]'
                                                : 'bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-[#6E6E73]'
                                            }`}
                                          >
                                            {st === 'OPEN' ? 'Aberta' : st === 'CLOSED' ? 'Fechada' : st === 'PAID' ? 'Paga' : 'Parcelada'}
                                          </button>
                                        ))}
                                      </div>
                                      <input
                                        type="text"
                                        placeholder="Detalhe (ex: Parcelada em 6x de R$ 250,00)"
                                        value={statementNoteDraft}
                                        onChange={(e) => setStatementNoteDraft(e.target.value)}
                                        className="w-full px-2 py-1 rounded bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-[11px] text-[#111111] dark:text-[#F5F5F5]"
                                      />
                                      <div className="flex gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => setEditingStatementKey(null)}
                                          className="flex-1 py-1 rounded border border-[#E5E5E0] dark:border-[#27272A] text-[10px] text-[#6E6E73] cursor-pointer"
                                        >
                                          Cancelar
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const nextStatuses = {
                                              ...(card.statementStatuses || {}),
                                              [ym]: {
                                                status: statementStatusDraft,
                                                note: statementNoteDraft.trim() || undefined,
                                              },
                                            };
                                            onUpdateCreditCard({
                                              ...card,
                                              statementStatuses: nextStatuses,
                                            });
                                            setEditingStatementKey(null);
                                          }}
                                          className="flex-1 py-1 rounded bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-[10px] font-semibold cursor-pointer"
                                        >
                                          Salvar Status
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        )}

        {/* Unassigned credit card expenses reconciliation notice */}
        {cardLiabilities.unassignedCardLiabilityCents > 0 && (
          <div className="p-4 rounded-xl bg-[#FEF3C7]/40 dark:bg-[#291E08]/40 border border-[#F59E0B]/30 flex items-start justify-between gap-4 text-xs">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-[#92400E] dark:text-[#FBBF24] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#111111] dark:text-[#F5F5F5]">
                  Despesas no crédito sem cartão vinculado:{' '}
                  <span className="font-mono">
                    {formatCurrency(cardLiabilities.unassignedCardLiabilityCents)}
                  </span>
                </p>
                <p className="text-[#6E6E73] dark:text-[#A1A1AA] mt-0.5">
                  Este valor já está contabilizado nos seus Passivos consolidados. Vincule esses
                  lançamentos a um cartão abaixo ou edite individualmente no Extrato.
                </p>
                {onAssignUnassignedCardExpenses && state.creditCards.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 mt-2.5">
                    <select
                      aria-label="Selecionar cartão para vincular gastos sem cartão"
                      value={assignTargetCardId || state.creditCards[0]?.id || ''}
                      onChange={(e) => setAssignTargetCardId(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-xs text-[#111111] dark:text-[#F5F5F5]"
                    >
                      {state.creditCards.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({state.accounts.find((a) => a.id === c.linkedAccountId)?.name || c.institution})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        onAssignUnassignedCardExpenses(assignTargetCardId || state.creditCards[0]?.id || '')
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
                    >
                      Vincular gastos da mesma conta
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* ADD BANK ACCOUNT MODAL (WITH OPTIONAL LINKED CREDIT CARD)          */}
      {/* ================================================================= */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-lg bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 shadow-2xl space-y-5 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
              <h2 className="font-editorial text-lg font-semibold text-[#111111] dark:text-[#F5F5F5]">
                {editingAccount ? 'Editar Conta Bancária' : 'Nova Conta Bancária'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setEditingAccount(null);
                  setIsAddModalOpen(false);
                }}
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
                  <label
                    htmlFor="acc-name"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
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
                  <label
                    htmlFor="acc-inst"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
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
                  <label
                    htmlFor="acc-ownership"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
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
                  <label
                    htmlFor="acc-type"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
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
                  <label
                    htmlFor="acc-balance"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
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
                  <label
                    htmlFor="acc-yield-type"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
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
                    <label
                      htmlFor="acc-yield-rate"
                      className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                    >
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

              {/* Default Account Checkbox */}
              <label className="flex items-center gap-2.5 text-xs text-[#111111] dark:text-[#F5F5F5] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={setAsDefault}
                  onChange={(e) => setSetAsDefault(e.target.checked)}
                  className="rounded border-[#D4D4CE] dark:border-[#3F3F46] accent-[#111111] dark:accent-[#F5F5F5]"
                />
                <span>Definir como conta padrão (sugerida primeiro nos lançamentos)</span>
              </label>

              {/* Optional Associated Credit Card Block */}
              <div className="p-3.5 rounded-lg bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225] space-y-3">
                <label className="flex items-center gap-2.5 text-xs font-semibold text-[#111111] dark:text-[#F5F5F5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeLinkedCard}
                    onChange={(e) => setIncludeLinkedCard(e.target.checked)}
                    className="rounded border-[#D4D4CE] dark:border-[#3F3F46] accent-[#111111] dark:accent-[#F5F5F5]"
                  />
                  <CreditCardIcon className="w-3.5 h-3.5 text-[#6E6E73] dark:text-[#8E8E93]" />
                  <span>Associar cartão de crédito a esta conta</span>
                </label>

                {includeLinkedCard && (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="acc-cc-name"
                          className="block text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                        >
                          Nome do Cartão
                        </label>
                        <input
                          id="acc-cc-name"
                          type="text"
                          value={linkedCardName}
                          onChange={(e) => setLinkedCardName(e.target.value)}
                          placeholder={institution ? `Cartão ${institution}` : 'Ex: Cartão Black'}
                          className="w-full bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-1.5 text-xs text-[#111111] dark:text-[#F5F5F5]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="acc-cc-limit"
                          className="block text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                        >
                          Limite (R$, opcional)
                        </label>
                        <input
                          id="acc-cc-limit"
                          type="text"
                          value={linkedCardLimitInput}
                          onChange={(e) => setLinkedCardLimitInput(e.target.value)}
                          placeholder="0,00"
                          className="w-full bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-1.5 text-xs font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="acc-cc-closing"
                          className="block text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                        >
                          Dia de Fechamento (1–31)
                        </label>
                        <input
                          id="acc-cc-closing"
                          type="number"
                          min={1}
                          max={31}
                          required
                          value={linkedCardClosingDay}
                          onChange={(e) => setLinkedCardClosingDay(e.target.value)}
                          className="w-full bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-1.5 text-xs font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="acc-cc-due"
                          className="block text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                        >
                          Dia de Pagamento (1–31)
                        </label>
                        <input
                          id="acc-cc-due"
                          type="number"
                          min={1}
                          max={31}
                          required
                          value={linkedCardDueDay}
                          onChange={(e) => setLinkedCardDueDay(e.target.value)}
                          className="w-full bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-1.5 text-xs font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="acc-notes"
                  className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                >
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
                  onClick={() => {
                  setEditingAccount(null);
                  setIsAddModalOpen(false);
                }}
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

      {/* ================================================================= */}
      {/* ADD STANDALONE CREDIT CARD MODAL                                   */}
      {/* ================================================================= */}
      {isAddCardModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
              <h2 className="font-editorial text-lg font-semibold text-[#111111] dark:text-[#F5F5F5]">
                {editingCard ? 'Editar Cartão de Crédito' : 'Associar Cartão de Crédito'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setEditingCard(null);
                  setIsAddCardModalOpen(false);
                }}
                aria-label="Fechar modal"
                className="p-1 text-[#6E6E73] hover:text-[#111111] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCard} className="space-y-4">
              {cardFormError && (
                <p className="text-xs text-[#991B1B] dark:text-[#F87171]">{cardFormError}</p>
              )}

              <div>
                <label
                  htmlFor="cc-linked-acc"
                  className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                >
                  Conta Associada
                </label>
                <select
                  id="cc-linked-acc"
                  value={cardLinkedAccountId}
                  onChange={(e) => {
                    setCardLinkedAccountId(e.target.value);
                    const acc = bankAccounts.find((a) => a.id === e.target.value);
                    if (acc && !cardName.trim()) {
                      setCardName(`Cartão ${acc.institution}`);
                    }
                  }}
                  className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5]"
                >
                  {bankAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.isDefault ? '★ ' : ''}
                      {acc.name} ({acc.ownership})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="cc-name"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Nome do Cartão
                  </label>
                  <input
                    id="cc-name"
                    type="text"
                    required
                    value={cardName}
                    onChange={(e) => setCardName(e.target.value)}
                    placeholder="Ex: Ultravioleta"
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="cc-limit"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Limite (R$, opcional)
                  </label>
                  <input
                    id="cc-limit"
                    type="text"
                    value={cardLimitInput}
                    onChange={(e) => setCardLimitInput(e.target.value)}
                    placeholder="0,00"
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="cc-closing"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Dia de Fechamento (1–31)
                  </label>
                  <input
                    id="cc-closing"
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={cardClosingDay}
                    onChange={(e) => setCardClosingDay(e.target.value)}
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="cc-due"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Dia de Pagamento (1–31)
                  </label>
                  <input
                    id="cc-due"
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={cardDueDay}
                    onChange={(e) => setCardDueDay(e.target.value)}
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                  setEditingCard(null);
                  setIsAddCardModalOpen(false);
                }}
                  className="flex-1 py-2.5 rounded-lg bg-[#F0F0EC] dark:bg-[#18181B] text-[#6E6E73] dark:text-[#8E8E93] text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
                >
                  Salvar Cartão
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
