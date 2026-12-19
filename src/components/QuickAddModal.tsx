import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Sparkles,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRightLeft,
  Check,
  Stethoscope,
  CreditCard as CardIcon,
} from 'lucide-react';
import {
  TransactionType,
  PaymentMethod,
  Transaction,
  ProfessionalReceivable,
  CalendarEvent,
} from '../types';
import { AppState } from '../services/storage';
import {
  formatCurrency,
  parseCurrencyToCents,
  generateInstallmentSchedule,
  getStatementMonthForDate,
  getDefaultAccount,
  sortAccountsWithDefaultFirst,
} from '../domain/financial';
import { AIQuickParserService, ParsedEntrySuggestion } from '../services/aiParser';

interface QuickAddModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: AppState;
  onSaveTransaction: (
    tx: Transaction,
    additional?: {
      receivable?: ProfessionalReceivable;
      calendarEvent?: CalendarEvent;
      installments?: Transaction[];
    }
  ) => void;
}

type CaptureType = 'EXPENSE' | 'INCOME' | 'TRANSFER';

export const QuickAddModal: React.FC<QuickAddModalProps> = ({
  isOpen,
  onClose,
  state,
  onSaveTransaction,
}) => {
  const todayIso = new Date().toISOString().split('T')[0];

  // Bank accounts sorted with the user's Default Account strictly first
  const bankAccounts = useMemo(
    () =>
      sortAccountsWithDefaultFirst(state.accounts.filter((a) => a.type !== 'CREDIT_CARD')),
    [state.accounts]
  );

  const defaultAccount = useMemo(
    () => getDefaultAccount(state.accounts),
    [state.accounts]
  );

  const [activeTab, setActiveTab] = useState<'MANUAL' | 'AI'>('MANUAL');
  const [type, setType] = useState<CaptureType>('EXPENSE');
  const [amountInput, setAmountInput] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Alimentação');
  const [accountId, setAccountId] = useState(defaultAccount?.id || '');
  const [targetAccountId, setTargetAccountId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('PIX');
  const [date, setDate] = useState(todayIso);

  // Credit card modality options (only shown when type === 'EXPENSE' && paymentMethod === 'CREDIT_CARD')
  const [installmentCount, setInstallmentCount] = useState(1);
  const [hasInterest, setHasInterest] = useState(false);
  const [interestRateInput, setInterestRateInput] = useState('');
  const [selectedCardId, setSelectedCardId] = useState('');

  // Professional / Medical Shift options
  const [isMedicalShift, setIsMedicalShift] = useState(false);
  const [shiftSource, setShiftSource] = useState('Hospital Albert Einstein');
  const [shiftHours, setShiftHours] = useState(12);
  const [deductionsInput, setDeductionsInput] = useState('');

  // Natural Language tab
  const [aiInput, setAiInput] = useState('');
  const [aiSuggestion, setAiSuggestion] = useState<ParsedEntrySuggestion | null>(null);

  // Always reset & pre-select the user's default account when opening the modal
  useEffect(() => {
    if (!isOpen) return;
    const defAccId = defaultAccount?.id || bankAccounts[0]?.id || '';
    const secondAccId = bankAccounts.find((a) => a.id !== defAccId)?.id || '';
    const linkedCard =
      state.creditCards.find((c) => c.linkedAccountId === defAccId) || state.creditCards[0];

    setType('EXPENSE');
    setAmountInput('');
    setDescription('');
    setCategory('Alimentação');
    setAccountId(defAccId);
    setTargetAccountId(secondAccId);
    setPaymentMethod('PIX');
    setDate(new Date().toISOString().split('T')[0]);
    setInstallmentCount(1);
    setHasInterest(false);
    setInterestRateInput('');
    setSelectedCardId(linkedCard?.id || '');
    setIsMedicalShift(false);
    setDeductionsInput('');
    setAiInput('');
    setAiSuggestion(null);
  }, [isOpen, defaultAccount?.id, bankAccounts, state.creditCards]);

  // Keep selected credit card synchronized ONLY when user switches account (never override manual card choice!)
  useEffect(() => {
    if (!isOpen || state.creditCards.length === 0) return;
    const linked = state.creditCards.find((c) => c.linkedAccountId === accountId);
    if (linked) {
      setSelectedCardId(linked.id);
    } else {
      setSelectedCardId((prev) =>
        state.creditCards.some((c) => c.id === prev) ? prev : state.creditCards[0].id
      );
    }
  }, [accountId, isOpen, state.creditCards]);

  if (!isOpen) return null;

  const isCreditCardExpenseMode = type === 'EXPENSE' && paymentMethod === 'CREDIT_CARD';
  const quickAmounts = [25, 50, 100, 200, 500];

  const handleAmountPreset = (val: number) => {
    setAmountInput(val.toString());
  };

  const handleRunAiParse = () => {
    if (!aiInput.trim()) return;
    const parsed = AIQuickParserService.parse(aiInput, todayIso);
    setAiSuggestion(parsed);
  };

  const handleApplyAiSuggestion = () => {
    if (!aiSuggestion) return;
    if (aiSuggestion.type === 'CARD_PURCHASE') {
      setType('EXPENSE');
      setPaymentMethod('CREDIT_CARD');
    } else if (aiSuggestion.type === 'INCOME' || aiSuggestion.type === 'TRANSFER') {
      setType(aiSuggestion.type);
      setPaymentMethod(aiSuggestion.paymentMethod);
    } else {
      setType('EXPENSE');
      setPaymentMethod(aiSuggestion.paymentMethod);
    }
    setAmountInput((aiSuggestion.amountCents / 100).toFixed(2).replace('.', ','));
    setDescription(aiSuggestion.description);
    setCategory(aiSuggestion.category);
    if (aiSuggestion.installments && aiSuggestion.installments > 1) {
      setInstallmentCount(aiSuggestion.installments);
    }
    if (aiSuggestion.isProfessionalShift) {
      setIsMedicalShift(true);
      if (aiSuggestion.hospitalOrSource) {
        setShiftSource(aiSuggestion.hospitalOrSource);
      }
    }
    setActiveTab('MANUAL');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseCurrencyToCents(amountInput);
    if (amountCents <= 0) return;

    const chosenCard = isCreditCardExpenseMode
      ? state.creditCards.find((c) => c.id === selectedCardId) || state.creditCards[0]
      : undefined;

    const resolvedAccountId =
      isCreditCardExpenseMode && chosenCard?.linkedAccountId
        ? chosenCard.linkedAccountId
        : accountId || defaultAccount?.id || bankAccounts[0]?.id || '';

    const resolvedType: TransactionType = type;
    const baseTxId = `tx_${Date.now()}`;

    const effectiveMonthlyRate =
      isCreditCardExpenseMode && installmentCount > 1 && hasInterest
        ? Math.max(0, parseFloat(interestRateInput.replace(',', '.')) || 0)
        : 0;

    const mainTx: Transaction = {
      id: baseTxId,
      type: resolvedType,
      amountCents,
      currency: 'BRL',
      date,
      description: description.trim() || category,
      category,
      accountId: resolvedAccountId,
      targetAccountId: type === 'TRANSFER' ? targetAccountId : undefined,
      paymentMethod: type === 'TRANSFER' ? 'TRANSFER' : paymentMethod,
      status: 'POSTED',
      creditCardId: isCreditCardExpenseMode ? chosenCard?.id : undefined,
      billingMonth:
        isCreditCardExpenseMode && chosenCard
          ? getStatementMonthForDate(date, chosenCard)
          : undefined,
      interestRateMonthlyPct: effectiveMonthlyRate > 0 ? effectiveMonthlyRate : undefined,
    };

    const additionalPayload: {
      receivable?: ProfessionalReceivable;
      calendarEvent?: CalendarEvent;
      installments?: Transaction[];
    } = {};

    // Credit Card Installments handling (unified under Despesa + Cartão de Crédito)
    if (isCreditCardExpenseMode && installmentCount > 1) {
      const effectiveCard = chosenCard || {
        id: 'card_unassigned',
        name: 'Cartão de Crédito',
        institution: '',
        creditLimitCents: 0,
        closingDay: 25,
        dueDay: Math.min(parseInt(date.split('-')[2] || '10', 10), 28),
        linkedAccountId: resolvedAccountId,
        currency: 'BRL' as const,
        color: '#3F3F46',
      };
      const schedule = generateInstallmentSchedule(
        amountCents,
        installmentCount,
        date,
        effectiveCard,
        effectiveMonthlyRate
      );
      const installmentTxs: Transaction[] = schedule.map((item) => ({
        ...mainTx,
        id: `tx_${Date.now()}_inst_${item.installmentNumber}`,
        date: item.date,
        billingMonth: item.billingMonth,
        amountCents: item.amountCents,
        installmentId: baseTxId,
        installmentNumber: item.installmentNumber,
        totalInstallments: installmentCount,
        interestRateMonthlyPct: effectiveMonthlyRate > 0 ? effectiveMonthlyRate : undefined,
        description: `${mainTx.description} (${item.installmentNumber}/${installmentCount}${effectiveMonthlyRate > 0 ? ` · ${effectiveMonthlyRate}% a.m.` : ''})`,
      }));
      additionalPayload.installments = installmentTxs;
    }

    // Medical Shift / Professional Receivable handling
    if (type === 'INCOME' && isMedicalShift) {
      const grossCents = amountCents;
      const deductionsCents = deductionsInput
        ? parseCurrencyToCents(deductionsInput)
        : Math.round(grossCents * 0.06);
      const netExpectedCents = Math.max(0, grossCents - deductionsCents);

      const recId = `rec_${Date.now()}`;
      const calId = `cal_${Date.now()}`;

      const receivable: ProfessionalReceivable = {
        id: recId,
        source: shiftSource,
        incomeType: 'PJ',
        description: mainTx.description,
        shiftDate: date,
        expectedDate: date,
        grossAmountCents: grossCents,
        deductionsCents,
        netExpectedCents,
        receivedAmountCents: amountCents,
        status: 'RECEIVED',
      };

      const calEvent: CalendarEvent = {
        id: calId,
        title: `Plantão ${shiftSource} (Recebido)`,
        type: 'PROFESSIONAL_SHIFT',
        date,
        amountCents: netExpectedCents,
        currency: 'BRL',
        sourceOrPayee: shiftSource,
        status: 'COMPLETED',
        isMedicalShift: true,
        shiftHours,
        aureumRecordRef: recId,
        aureumRecordType: 'RECEIVABLE',
      };

      mainTx.receivableId = recId;
      additionalPayload.receivable = receivable;
      additionalPayload.calendarEvent = calEvent;
    }

    onSaveTransaction(mainTx, additionalPayload);
    onClose();
  };

  const handleSaveIncomplete = () => {
    const amountCents = parseCurrencyToCents(amountInput);
    if (amountCents <= 0) return;

    const chosenCard = isCreditCardExpenseMode
      ? state.creditCards.find((c) => c.id === selectedCardId) || state.creditCards[0]
      : undefined;

    const baseTxId = `tx_${Date.now()}`;
    const mainTx: Transaction = {
      id: baseTxId,
      type,
      amountCents,
      currency: 'BRL',
      date,
      description: description.trim() || 'Lançamento Rápido Pendente',
      category: 'Não Classificado',
      accountId:
        (isCreditCardExpenseMode && chosenCard?.linkedAccountId) ||
        accountId ||
        defaultAccount?.id ||
        '',
      paymentMethod: type === 'TRANSFER' ? 'TRANSFER' : paymentMethod,
      creditCardId: isCreditCardExpenseMode ? chosenCard?.id : undefined,
      status: 'POSTED',
      isIncomplete: true,
      pendingFields: ['CATEGORY', 'DESCRIPTION'],
      resolutionStatus: 'UNRESOLVED',
    };

    onSaveTransaction(mainTx);
    onClose();
  };

  const categories = [
    'Alimentação',
    'Transporte',
    'Moradia & Consultório',
    'Saúde',
    'Lazer & Cultura',
    'Educação & Livros',
    'Serviços & Assinaturas',
    'Plantões Médicos',
    'Renda & Honorários',
    'Investimentos',
    'Outros',
  ];

  const inputBaseClass =
    'w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5] placeholder-[#98989D] dark:placeholder-[#636366] focus:outline-none focus:border-[#111111] dark:focus:border-[#F5F5F5]';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Novo Registro Financeiro"
        className="relative w-full max-w-lg bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E0] dark:border-[#222225]">
          <h2 className="font-editorial font-semibold text-[#111111] dark:text-[#F5F5F5] text-base">
            Novo Registro Financeiro
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de novo registro"
            className="p-1.5 rounded-lg text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white hover:bg-[#F0F0EC] dark:hover:bg-[#18181B] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab switcher: Manual vs Natural Language */}
        <div className="grid grid-cols-2 p-1.5 bg-[#F7F7F5] dark:bg-[#09090B] border-b border-[#E5E5E0] dark:border-[#222225] gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('MANUAL')}
            className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'MANUAL'
                ? 'bg-white dark:bg-[#1C1C20] text-[#111111] dark:text-[#F5F5F5] shadow-xs border border-[#E5E5E0] dark:border-[#2E2E33]'
                : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-[#F5F5F5]'
            }`}
          >
            Entrada Direta
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('AI')}
            className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'AI'
                ? 'bg-white dark:bg-[#1C1C20] text-[#111111] dark:text-[#F5F5F5] shadow-xs border border-[#E5E5E0] dark:border-[#2E2E33]'
                : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-[#F5F5F5]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Entrada em Texto Natural</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto p-5 space-y-4">
          {activeTab === 'AI' ? (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1.5">
                  Digite ou cole em linguagem natural:
                </label>
                <textarea
                  rows={3}
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  placeholder="Ex: 85 reais almoço no hospital no débito&#10;Ex: Plantão Hospital Albert Einstein R$ 2.400 dia 20&#10;Ex: Compra farmácia 180 reais no Nubank em 3x"
                  className={inputBaseClass}
                />
                <div className="mt-2 flex gap-1.5 flex-wrap items-center">
                  <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">Exemplos:</span>
                  <button
                    type="button"
                    onClick={() => setAiInput('85 reais almoço no hospital no débito')}
                    className="text-[11px] text-[#111111] dark:text-[#F5F5F5] hover:underline bg-[#F0F0EC] dark:bg-[#18181B] px-2 py-0.5 rounded cursor-pointer"
                  >
                    Almoço no débito
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiInput('Plantão Hospital Albert Einstein R$ 2.400')}
                    className="text-[11px] text-[#111111] dark:text-[#F5F5F5] hover:underline bg-[#F0F0EC] dark:bg-[#18181B] px-2 py-0.5 rounded cursor-pointer"
                  >
                    Plantão Einstein
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiInput('Farmácia 180 reais no Nubank em 3x')}
                    className="text-[11px] text-[#111111] dark:text-[#F5F5F5] hover:underline bg-[#F0F0EC] dark:bg-[#18181B] px-2 py-0.5 rounded cursor-pointer"
                  >
                    Farmácia 3x
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleRunAiParse}
                className="w-full py-2.5 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Interpretar Sugestão</span>
              </button>

              {aiSuggestion && (
                <div className="p-4 rounded-xl bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F5] flex items-center gap-1.5">
                      <Check className="w-4 h-4 text-[#166534] dark:text-[#4ADE80]" />
                      Sugestão Extraída
                    </span>
                    <span className="text-[11px] font-mono text-[#6E6E73] dark:text-[#8E8E93]">
                      Confiança: {Math.round(aiSuggestion.confidenceScore * 100)}%
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] p-2.5 rounded-lg">
                      <span className="text-[#6E6E73] dark:text-[#8E8E93] block text-[10px]">
                        Tipo
                      </span>
                      <span className="font-semibold text-[#111111] dark:text-[#F5F5F5]">
                        {aiSuggestion.type === 'CARD_PURCHASE' ? 'EXPENSE' : aiSuggestion.type}
                      </span>
                    </div>
                    <div className="bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] p-2.5 rounded-lg">
                      <span className="text-[#6E6E73] dark:text-[#8E8E93] block text-[10px]">
                        Valor
                      </span>
                      <span className="font-semibold font-mono text-[#111111] dark:text-[#F5F5F5] tabular-nums">
                        {formatCurrency(aiSuggestion.amountCents)}
                      </span>
                    </div>
                    <div className="bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] p-2.5 rounded-lg">
                      <span className="text-[#6E6E73] dark:text-[#8E8E93] block text-[10px]">
                        Categoria
                      </span>
                      <span className="font-semibold text-[#111111] dark:text-[#F5F5F5]">
                        {aiSuggestion.category}
                      </span>
                    </div>
                    <div className="bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] p-2.5 rounded-lg">
                      <span className="text-[#6E6E73] dark:text-[#8E8E93] block text-[10px]">
                        Pagamento
                      </span>
                      <span className="font-semibold text-[#111111] dark:text-[#F5F5F5]">
                        {aiSuggestion.paymentMethod}
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] italic bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] p-2.5 rounded-lg">
                    &ldquo;{aiSuggestion.reasoning}&rdquo;
                  </p>

                  <button
                    type="button"
                    onClick={handleApplyAiSuggestion}
                    className="w-full py-2 rounded-lg bg-[#166534] hover:bg-[#14532D] text-white font-semibold text-xs transition-colors cursor-pointer"
                  >
                    Confirmar e Carregar para o Formulário
                  </button>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              {/* Unified 3-Option Type Switcher (Cartão is a Payment Modality of Despesa) */}
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F7F7F5] dark:bg-[#141416] rounded-lg border border-[#E5E5E0] dark:border-[#222225]">
                <button
                  type="button"
                  onClick={() => setType('EXPENSE')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    type === 'EXPENSE'
                      ? 'bg-[#FEF2F2] dark:bg-[#2A1215] text-[#991B1B] dark:text-[#FCA5A5] border border-[#DC2626]/30'
                      : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-[#F5F5F5]'
                  }`}
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  <span>Despesa</span>
                </button>
                <button
                  type="button"
                  onClick={() => setType('INCOME')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    type === 'INCOME'
                      ? 'bg-[#DCFCE7] dark:bg-[#14532D]/40 text-[#166534] dark:text-[#4ADE80] border border-[#16A34A]/30'
                      : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-[#F5F5F5]'
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>Receita</span>
                </button>
                <button
                  type="button"
                  onClick={() => setType('TRANSFER')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    type === 'TRANSFER'
                      ? 'bg-white dark:bg-[#27272A] text-[#111111] dark:text-[#F5F5F5] border border-[#D4D4CE] dark:border-[#3F3F46] shadow-xs'
                      : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-[#F5F5F5]'
                  }`}
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>Transferir</span>
                </button>
              </div>

              {/* Amount Input */}
              <div className="bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-4 text-center">
                <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] block mb-1">
                  Valor da Operação (R$)
                </span>
                <div className="flex items-center justify-center gap-1">
                  <span className="text-2xl font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                    R$
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoFocus
                    placeholder="0,00"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="text-3xl font-semibold font-mono text-[#111111] dark:text-[#F5F5F5] bg-transparent text-center focus:outline-none w-44 tabular-nums"
                  />
                </div>

                {/* Quick Presets */}
                <div className="flex items-center justify-center gap-1.5 mt-3 pt-3 border-t border-[#E5E5E0] dark:border-[#222225]">
                  {quickAmounts.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleAmountPreset(q)}
                      className="px-2.5 py-1 rounded-md bg-white dark:bg-[#1C1C20] border border-[#E5E5E0] dark:border-[#2E2E33] hover:bg-[#EBEBE6] dark:hover:bg-[#27272A] text-xs font-mono font-medium text-[#111111] dark:text-[#F5F5F5] transition-colors tabular-nums cursor-pointer"
                    >
                      +{q}
                    </button>
                  ))}
                </div>
              </div>

              {/* Description & Date (Date Always Visible!) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="quick-description"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Descrição (opcional)
                  </label>
                  <input
                    id="quick-description"
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Ex: Almoço, Farmácia, Combustível"
                    className={inputBaseClass}
                  />
                </div>

                <div>
                  <label
                    htmlFor="quick-date"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Data
                  </label>
                  <input
                    id="quick-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className={`${inputBaseClass} font-mono`}
                  />
                </div>
              </div>

              {/* Category & Payment Method (or Target Account) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="quick-category"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Categoria
                  </label>
                  <select
                    id="quick-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className={`${inputBaseClass} cursor-pointer`}
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {type === 'TRANSFER' ? (
                  <div>
                    <label
                      htmlFor="quick-target-account"
                      className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                    >
                      Conta de Destino
                    </label>
                    <select
                      id="quick-target-account"
                      value={targetAccountId}
                      onChange={(e) => setTargetAccountId(e.target.value)}
                      className={`${inputBaseClass} cursor-pointer`}
                    >
                      {bankAccounts
                        .filter((a) => a.id !== accountId)
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} ({a.institution})
                          </option>
                        ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="quick-payment-method"
                      className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                    >
                      Forma de Pagamento
                    </label>
                    <select
                      id="quick-payment-method"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                      className={`${inputBaseClass} cursor-pointer`}
                    >
                      <option value="PIX">Pix</option>
                      {type === 'EXPENSE' && <option value="CREDIT_CARD">Cartão de Crédito</option>}
                      <option value="DEBIT_CARD">Cartão de Débito</option>
                      <option value="BOLETO">Boleto</option>
                      <option value="TRANSFER">Transferência (TED)</option>
                      <option value="CASH">Dinheiro</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Account Selector (Default account always listed first!) */}
              <div>
                <label
                  htmlFor="quick-account"
                  className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                >
                  {type === 'TRANSFER' ? 'Conta de Origem' : 'Conta'}
                </label>
                {bankAccounts.length === 0 ? (
                  <p className="text-xs text-[#92400E] dark:text-[#FBBF24] bg-[#FEF3C7]/40 dark:bg-[#291E08]/50 border border-[#F59E0B]/30 rounded-lg px-3 py-2">
                    Nenhuma conta cadastrada ainda. Crie sua conta padrão em &ldquo;Dinheiro em Conta&rdquo;.
                  </p>
                ) : (
                  <select
                    id="quick-account"
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className={`${inputBaseClass} cursor-pointer`}
                  >
                    {bankAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.institution}){a.isDefault ? ' ★ Padrão' : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Credit Card Modality Details (when Despesa + Cartão de Crédito) */}
              {isCreditCardExpenseMode && (
                <div className="p-3.5 bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225] rounded-lg space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F5] flex items-center gap-1.5">
                      <CardIcon className="w-3.5 h-3.5 text-[#6E6E73] dark:text-[#8E8E93]" />
                      <span>Cartão de Crédito (vai para Passivos)</span>
                    </span>
                  </div>

                  {state.creditCards.length > 0 ? (
                    <select
                      aria-label="Selecionar Cartão de Crédito"
                      value={selectedCardId}
                      onChange={(e) => setSelectedCardId(e.target.value)}
                      className="w-full bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] rounded-lg px-3 py-2 text-xs text-[#111111] dark:text-[#F5F5F5] cursor-pointer"
                    >
                      {state.creditCards.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} · Fecha dia {c.closingDay} · Vence dia {c.dueDay}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                      Nenhum cartão vinculado ainda — o gasto será contabilizado em Passivos normalmente. Vincule cartões ao criar/editar uma conta em &ldquo;Dinheiro em Conta&rdquo;.
                    </p>
                  )}

                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93]">
                        Parcelas:
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {[1, 2, 3, 4, 5, 6, 10, 12].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => setInstallmentCount(num)}
                            className={`px-2 py-0.5 rounded text-xs font-mono font-medium transition-colors cursor-pointer ${
                              installmentCount === num
                                ? 'bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] font-semibold'
                                : 'bg-white dark:bg-[#1C1C20] border border-[#E5E5E0] dark:border-[#27272A] text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white'
                            }`}
                          >
                            {num}x
                          </button>
                        ))}
                        <input
                          type="number"
                          min={1}
                          max={48}
                          aria-label="Número personalizado de parcelas"
                          value={installmentCount}
                          onChange={(e) => {
                            const parsed = parseInt(e.target.value, 10);
                            if (!isNaN(parsed)) {
                              setInstallmentCount(Math.max(1, Math.min(48, parsed)));
                            }
                          }}
                          className="w-14 px-2 py-0.5 rounded bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-xs font-mono text-center text-[#111111] dark:text-[#F5F5F5]"
                        />
                      </div>
                    </div>

                    {installmentCount > 1 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#E5E5E0] dark:border-[#222225]">
                        <div className="inline-flex items-center rounded-md border border-[#E5E5E0] dark:border-[#27272A] overflow-hidden text-[11px]">
                          <button
                            type="button"
                            onClick={() => setHasInterest(false)}
                            className={`px-2.5 py-1 cursor-pointer transition-colors ${
                              !hasInterest
                                ? 'bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] font-semibold'
                                : 'bg-white dark:bg-[#18181B] text-[#6E6E73] dark:text-[#8E8E93]'
                            }`}
                          >
                            Sem juros
                          </button>
                          <button
                            type="button"
                            onClick={() => setHasInterest(true)}
                            className={`px-2.5 py-1 cursor-pointer transition-colors ${
                              hasInterest
                                ? 'bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] font-semibold'
                                : 'bg-white dark:bg-[#18181B] text-[#6E6E73] dark:text-[#8E8E93]'
                            }`}
                          >
                            Com juros
                          </button>
                        </div>

                        {hasInterest && (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="2,99"
                              aria-label="Taxa de juros mensal (% a.m.)"
                              value={interestRateInput}
                              onChange={(e) => setInterestRateInput(e.target.value)}
                              className="w-16 px-2 py-1 rounded bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-xs font-mono text-right text-[#111111] dark:text-[#F5F5F5]"
                            />
                            <span className="text-[11px] font-mono text-[#6E6E73] dark:text-[#8E8E93]">
                              % a.m.
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {installmentCount > 1 && amountInput && (() => {
                      const baseCents = parseCurrencyToCents(amountInput);
                      const rate = hasInterest
                        ? Math.max(0, parseFloat(interestRateInput.replace(',', '.')) || 0)
                        : 0;
                      const previewCard = state.creditCards.find((c) => c.id === selectedCardId) || {
                        id: 'preview',
                        name: '',
                        institution: '',
                        creditLimitCents: 0,
                        closingDay: 25,
                        dueDay: 5,
                        linkedAccountId: '',
                        currency: 'BRL' as const,
                        color: '',
                      };
                      const sched = generateInstallmentSchedule(baseCents, installmentCount, date, previewCard, rate);
                      const totalWithInterest = sched.reduce((acc, s) => acc + s.amountCents, 0);
                      return (
                        <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] font-mono text-right">
                          {installmentCount}x de {formatCurrency(sched[0]?.amountCents || 0)}
                          {rate > 0 ? ` · Total: ${formatCurrency(totalWithInterest)} (${rate}% a.m.)` : ' sem juros'}
                        </p>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* Medical Shift / Professional Receivable Option */}
              {type === 'INCOME' && (
                <div className="p-3 bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225] rounded-lg space-y-3">
                  <label className="flex items-center gap-2 text-xs font-medium text-[#111111] dark:text-[#F5F5F5] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isMedicalShift}
                      onChange={(e) => setIsMedicalShift(e.target.checked)}
                      className="rounded border-[#D4D4CE] dark:border-[#3F3F46] accent-[#111111] dark:accent-[#F5F5F5]"
                    />
                    <Stethoscope className="w-3.5 h-3.5 text-[#6E6E73] dark:text-[#8E8E93]" />
                    <span>É plantão médico ou recebível PJ</span>
                  </label>

                  {isMedicalShift && (
                    <div className="space-y-2 pt-2 border-t border-[#E5E5E0] dark:border-[#222225]">
                      <div>
                        <label className="block text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                          Hospital / Cooperativa / Clínica
                        </label>
                        <input
                          type="text"
                          value={shiftSource}
                          onChange={(e) => setShiftSource(e.target.value)}
                          placeholder="Ex: Hospital Albert Einstein, Sírio-Libanês"
                          className="w-full bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] rounded-lg px-2.5 py-1.5 text-xs text-[#111111] dark:text-[#F5F5F5]"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                            Carga Horária
                          </label>
                          <select
                            value={shiftHours}
                            onChange={(e) => setShiftHours(parseInt(e.target.value, 10))}
                            className="w-full bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] rounded-lg px-2 py-1.5 text-xs text-[#111111] dark:text-[#F5F5F5]"
                          >
                            <option value={6}>6 horas</option>
                            <option value={12}>12 horas</option>
                            <option value={24}>24 horas</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                            Retenção Impostos (opcional)
                          </label>
                          <input
                            type="text"
                            value={deductionsInput}
                            onChange={(e) => setDeductionsInput(e.target.value)}
                            placeholder="Ex: R$ 120,00"
                            className="w-full bg-white dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] rounded-lg px-2 py-1.5 text-xs text-[#111111] dark:text-[#F5F5F5]"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Submit Buttons */}
              <div className="pt-2 flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={!amountInput || parseCurrencyToCents(amountInput) <= 0}
                  className="w-full py-3 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] disabled:opacity-40 disabled:cursor-not-allowed text-white dark:text-[#09090B] font-semibold text-sm transition-colors cursor-pointer"
                >
                  Salvar Lançamento
                </button>

                <button
                  type="button"
                  onClick={handleSaveIncomplete}
                  disabled={!amountInput || parseCurrencyToCents(amountInput) <= 0}
                  className="w-full py-2.5 rounded-lg bg-[#F0F0EC] dark:bg-[#18181B] hover:bg-[#E5E5E0] dark:hover:bg-[#222225] text-[#111111] dark:text-[#F5F5F5] disabled:opacity-40 text-xs font-semibold border border-[#E5E5E0] dark:border-[#27272A] transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>Salvar Rápido como Pendência (Resolver Depois)</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
