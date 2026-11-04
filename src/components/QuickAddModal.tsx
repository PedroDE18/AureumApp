import React, { useState } from 'react';
import {
  X,
  Sparkles,
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard as CardIcon,
  ArrowRightLeft,
  Calendar,
  Check,
  Stethoscope,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  TransactionType,
  PaymentMethod,
  Transaction,
  ProfessionalReceivable,
  CalendarEvent,
} from '../types';
import { AppState } from '../services/storage';
import { formatCurrency, parseCurrencyToCents, generateInstallmentSchedule } from '../domain/financial';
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

export const QuickAddModal: React.FC<QuickAddModalProps> = ({
  isOpen,
  onClose,
  state,
  onSaveTransaction,
}) => {
  if (!isOpen) return null;

  const todayIso = new Date().toISOString().split('T')[0];

  // Mode: Manual vs AI Natural Language
  const [activeTab, setActiveTab] = useState<'MANUAL' | 'AI'>('MANUAL');

  // Manual Form States
  const [type, setType] = useState<TransactionType>('EXPENSE');
  const [amountInput, setAmountInput] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Alimentação');
  const [accountId, setAccountId] = useState(state.accounts[0]?.id || '');
  const [targetAccountId, setTargetAccountId] = useState(state.accounts[1]?.id || '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('PIX');
  const [date, setDate] = useState(todayIso);

  // Credit Card Installments
  const [installmentCount, setInstallmentCount] = useState(1);
  const [selectedCardId, setSelectedCardId] = useState(state.creditCards[0]?.id || '');

  // Professional / Medical Shift options
  const [isMedicalShift, setIsMedicalShift] = useState(false);
  const [shiftSource, setShiftSource] = useState('Hospital Albert Einstein');
  const [shiftHours, setShiftHours] = useState(12);
  const [grossInput, setGrossInput] = useState('');
  const [deductionsInput, setDeductionsInput] = useState('');

  // Expand advanced fields
  const [showAdvanced, setShowAdvanced] = useState(false);

  // AI Assistant Tab States
  const [aiInput, setAiInput] = useState('');
  const [aiSuggestion, setAiSuggestion] = useState<ParsedEntrySuggestion | null>(null);

  // Quick Amount Presets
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
    setType(aiSuggestion.type);
    setAmountInput((aiSuggestion.amountCents / 100).toFixed(2));
    setDescription(aiSuggestion.description);
    setCategory(aiSuggestion.category);
    setPaymentMethod(aiSuggestion.paymentMethod);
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

    const baseTxId = `tx_${Date.now()}`;
    const mainTx: Transaction = {
      id: baseTxId,
      type,
      amountCents,
      currency: 'BRL',
      date,
      description: description.trim() || category,
      category,
      accountId: type === 'CARD_PURCHASE' ? state.accounts.find((a) => a.type === 'CREDIT_CARD')?.id || accountId : accountId,
      targetAccountId: type === 'TRANSFER' || type === 'CARD_PAYMENT' ? targetAccountId : undefined,
      paymentMethod,
      status: 'POSTED',
      creditCardId: type === 'CARD_PURCHASE' ? selectedCardId : undefined,
    };

    let additionalPayload: {
      receivable?: ProfessionalReceivable;
      calendarEvent?: CalendarEvent;
      installments?: Transaction[];
    } = {};

    // 1. Credit Card Installments handling
    if (type === 'CARD_PURCHASE' && installmentCount > 1) {
      const card = state.creditCards.find((c) => c.id === selectedCardId) || state.creditCards[0];
      if (card) {
        const schedule = generateInstallmentSchedule(amountCents, installmentCount, date, card);
        const installmentTxs: Transaction[] = schedule.map((item) => ({
          ...mainTx,
          id: `tx_${Date.now()}_inst_${item.installmentNumber}`,
          date: item.date,
          amountCents: item.amountCents,
          installmentId: baseTxId,
          installmentNumber: item.installmentNumber,
          totalInstallments: installmentCount,
          description: `${mainTx.description} (${item.installmentNumber}/${installmentCount})`,
        }));
        // We set the first installment as the mainTx, and pass rest
        additionalPayload.installments = installmentTxs;
      }
    }

    // 2. Medical Shift / Professional Receivable handling
    if (type === 'INCOME' && isMedicalShift) {
      const grossCents = grossInput ? parseCurrencyToCents(grossInput) : amountCents;
      const deductionsCents = deductionsInput ? parseCurrencyToCents(deductionsInput) : Math.round(grossCents * 0.06);
      const netExpectedCents = grossCents - deductionsCents;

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

    const baseTxId = `tx_${Date.now()}`;
    const mainTx: Transaction = {
      id: baseTxId,
      type,
      amountCents,
      currency: 'BRL',
      date,
      description: description.trim() || 'Lançamento Rápido Pendente',
      category: 'Não Classificado',
      accountId: accountId || state.accounts[0]?.id || '',
      paymentMethod,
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-[#0c0e11] border border-[#23272e] rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1c1f24] bg-[#0f1216]">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-white text-base">Novo Registro Financeiro</span>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-800/40">
              3-5s Capture
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-[#1a1d22] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switcher: Manual vs AI */}
        <div className="grid grid-cols-2 p-1.5 bg-[#08090a] border-b border-[#1c1f24]">
          <button
            type="button"
            onClick={() => setActiveTab('MANUAL')}
            className={`py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              activeTab === 'MANUAL'
                ? 'bg-[#181a1f] text-white shadow-sm border border-[#2d323a]'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            Entrada Direta
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('AI')}
            className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              activeTab === 'AI'
                ? 'bg-gradient-to-r from-indigo-950 to-violet-950 text-indigo-300 shadow-sm border border-indigo-700/50'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
            <span>Assistente IA Natural</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto p-5 space-y-4">
          {activeTab === 'AI' ? (
            /* AI Natural Language Tab */
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-400 mb-1.5">
                  Digite ou cole em linguagem natural:
                </label>
                <div className="relative">
                  <textarea
                    rows={3}
                    value={aiInput}
                    onChange={(e) => setAiInput(e.target.value)}
                    placeholder="Ex: 85 reais almoço no hospital no débito&#10;Ex: Plantão Hospital Albert Einstein R$ 2.400 dia 20&#10;Ex: Compra farmácia 180 reais no Nubank em 3x"
                    className="w-full bg-[#14171c] border border-[#282d35] rounded-xl p-3 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>
                <div className="mt-2 flex gap-1.5 flex-wrap">
                  <span className="text-[11px] text-neutral-500">Exemplos rápidos:</span>
                  <button
                    type="button"
                    onClick={() => setAiInput('85 reais almoço no hospital no débito')}
                    className="text-[11px] text-indigo-400 hover:underline bg-[#14171c] px-2 py-0.5 rounded cursor-pointer"
                  >
                    Almoço no débito
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiInput('Plantão Hospital Albert Einstein R$ 2.400')}
                    className="text-[11px] text-indigo-400 hover:underline bg-[#14171c] px-2 py-0.5 rounded cursor-pointer"
                  >
                    Plantão Einstein
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiInput('Farmácia 180 reais no Nubank em 3x')}
                    className="text-[11px] text-indigo-400 hover:underline bg-[#14171c] px-2 py-0.5 rounded cursor-pointer"
                  >
                    Farmácia 3x
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleRunAiParse}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-indigo-600/20"
              >
                <Sparkles className="w-4 h-4" />
                Interpretar Sugestão
              </button>

              {/* Parsing Preview Card (Skill 6 requirement: explicit user review) */}
              {aiSuggestion && (
                <div className="p-4 rounded-xl bg-[#12151a] border border-indigo-500/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-indigo-300 flex items-center gap-1.5">
                      <Check className="w-4 h-4 text-emerald-400" />
                      Sugestão Extraída
                    </span>
                    <span className="text-[10px] text-neutral-400">
                      Confiança: {Math.round(aiSuggestion.confidenceScore * 100)}%
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-[#181c22] p-2 rounded-lg">
                      <span className="text-neutral-500 block text-[10px]">Tipo</span>
                      <span className="font-semibold text-neutral-200">{aiSuggestion.type}</span>
                    </div>
                    <div className="bg-[#181c22] p-2 rounded-lg">
                      <span className="text-neutral-500 block text-[10px]">Valor</span>
                      <span className="font-semibold text-neutral-200 tabular-nums">
                        {formatCurrency(aiSuggestion.amountCents)}
                      </span>
                    </div>
                    <div className="bg-[#181c22] p-2 rounded-lg">
                      <span className="text-neutral-500 block text-[10px]">Categoria</span>
                      <span className="font-semibold text-neutral-200">{aiSuggestion.category}</span>
                    </div>
                    <div className="bg-[#181c22] p-2 rounded-lg">
                      <span className="text-neutral-500 block text-[10px]">Pagamento</span>
                      <span className="font-semibold text-neutral-200">{aiSuggestion.paymentMethod}</span>
                    </div>
                  </div>

                  <p className="text-[11px] text-neutral-400 italic bg-[#0b0d10] p-2 rounded">
                    "{aiSuggestion.reasoning}"
                  </p>

                  <button
                    type="button"
                    onClick={handleApplyAiSuggestion}
                    className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs transition-colors cursor-pointer"
                  >
                    Confirmar e Carregar para o Formulário
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* Manual Entry Form */
            <form onSubmit={handleSave} className="space-y-4">
              {/* Type Switcher */}
              <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#14171c] rounded-xl border border-[#23272e]">
                <button
                  type="button"
                  onClick={() => setType('EXPENSE')}
                  className={`flex flex-col items-center justify-center py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    type === 'EXPENSE'
                      ? 'bg-rose-950/80 text-rose-300 border border-rose-800/40 shadow-sm'
                      : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  <ArrowDownLeft className="w-3.5 h-3.5 mb-0.5 text-rose-400" />
                  <span>Despesa</span>
                </button>
                <button
                  type="button"
                  onClick={() => setType('INCOME')}
                  className={`flex flex-col items-center justify-center py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    type === 'INCOME'
                      ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/40 shadow-sm'
                      : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5 mb-0.5 text-emerald-400" />
                  <span>Receita</span>
                </button>
                <button
                  type="button"
                  onClick={() => setType('CARD_PURCHASE')}
                  className={`flex flex-col items-center justify-center py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    type === 'CARD_PURCHASE'
                      ? 'bg-indigo-950/80 text-indigo-300 border border-indigo-800/40 shadow-sm'
                      : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  <CardIcon className="w-3.5 h-3.5 mb-0.5 text-indigo-400" />
                  <span>Cartão</span>
                </button>
                <button
                  type="button"
                  onClick={() => setType('TRANSFER')}
                  className={`flex flex-col items-center justify-center py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    type === 'TRANSFER'
                      ? 'bg-cyan-950/80 text-cyan-300 border border-cyan-800/40 shadow-sm'
                      : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  <ArrowRightLeft className="w-3.5 h-3.5 mb-0.5 text-cyan-400" />
                  <span>Transferir</span>
                </button>
              </div>

              {/* Amount First (Critical Requirement: 3-5s capture) */}
              <div className="bg-[#121519] border border-[#252a32] rounded-2xl p-4 text-center">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400 block mb-1">
                  Valor da Operação (R$)
                </span>
                <div className="flex items-center justify-center gap-1">
                  <span className="text-2xl font-bold text-neutral-400">R$</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoFocus
                    placeholder="0,00"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="text-3xl font-extrabold text-white bg-transparent text-center focus:outline-none w-44 tabular-nums"
                  />
                </div>

                {/* Quick Presets */}
                <div className="flex items-center justify-center gap-1.5 mt-3 pt-3 border-t border-[#1e232b]">
                  {quickAmounts.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleAmountPreset(q)}
                      className="px-2.5 py-1 rounded-lg bg-[#1a1e24] hover:bg-[#252b34] text-xs font-medium text-neutral-300 transition-colors tabular-nums cursor-pointer"
                    >
                      +{q}
                    </button>
                  ))}
                </div>
              </div>

              {/* Description & Category */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-400 mb-1">
                    Descrição (opcional)
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Ex: Almoço, Farmácia, Combustível"
                    className="w-full bg-[#14171c] border border-[#282d35] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-400 mb-1">
                    Categoria
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full bg-[#14171c] border border-[#282d35] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Account / Payment Method */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-400 mb-1">
                    {type === 'TRANSFER' ? 'Conta de Origem' : 'Conta / Cartão'}
                  </label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full bg-[#14171c] border border-[#282d35] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    {state.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.institution})
                      </option>
                    ))}
                  </select>
                </div>

                {type === 'TRANSFER' ? (
                  <div>
                    <label className="block text-xs font-medium text-neutral-400 mb-1">
                      Conta de Destino
                    </label>
                    <select
                      value={targetAccountId}
                      onChange={(e) => setTargetAccountId(e.target.value)}
                      className="w-full bg-[#14171c] border border-[#282d35] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
                    >
                      {state.accounts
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
                    <label className="block text-xs font-medium text-neutral-400 mb-1">
                      Forma de Pagamento
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full bg-[#14171c] border border-[#282d35] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
                    >
                      <option value="PIX">Pix</option>
                      <option value="CREDIT_CARD">Cartão de Crédito</option>
                      <option value="DEBIT_CARD">Cartão de Débito</option>
                      <option value="BOLETO">Boleto</option>
                      <option value="TRANSFER">Transferência (TED)</option>
                      <option value="CASH">Dinheiro</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Installments Option for Credit Card Purchase */}
              {type === 'CARD_PURCHASE' && (
                <div className="p-3 bg-[#121519] border border-[#222730] rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-neutral-300">Parcelamento:</span>
                    <div className="flex gap-1.5">
                      {[1, 2, 3, 6, 10, 12].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setInstallmentCount(num)}
                          className={`px-2 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                            installmentCount === num
                              ? 'bg-indigo-600 text-white font-bold'
                              : 'bg-[#1c2026] text-neutral-400 hover:text-white'
                          }`}
                        >
                          {num}x
                        </button>
                      ))}
                    </div>
                  </div>
                  {installmentCount > 1 && amountInput && (
                    <p className="text-[11px] text-indigo-400 font-mono text-right">
                      {installmentCount}x de aproximadamente{' '}
                      {formatCurrency(
                        Math.round(parseCurrencyToCents(amountInput) / installmentCount)
                      )}
                    </p>
                  )}
                </div>
              )}

              {/* Medical Shift / Professional Receivable Option */}
              {type === 'INCOME' && (
                <div className="p-3 bg-[#12151a] border border-[#222730] rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs font-medium text-neutral-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isMedicalShift}
                        onChange={(e) => setIsMedicalShift(e.target.checked)}
                        className="rounded border-[#2e343f] text-indigo-600 focus:ring-indigo-500 bg-[#171b21]"
                      />
                      <Stethoscope className="w-3.5 h-3.5 text-indigo-400" />
                      <span>É plantão médico ou recebível PJ</span>
                    </label>
                  </div>

                  {isMedicalShift && (
                    <div className="space-y-2 pt-2 border-t border-[#1e232b]">
                      <div>
                        <label className="block text-[11px] text-neutral-400 mb-1">
                          Hospital / Cooperativa / Clínica
                        </label>
                        <input
                          type="text"
                          value={shiftSource}
                          onChange={(e) => setShiftSource(e.target.value)}
                          placeholder="Ex: Hospital Albert Einstein, Sírio-Libanês"
                          className="w-full bg-[#181c22] border border-[#2a303a] rounded-lg px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] text-neutral-400 mb-1">
                            Carga Horária
                          </label>
                          <select
                            value={shiftHours}
                            onChange={(e) => setShiftHours(parseInt(e.target.value, 10))}
                            className="w-full bg-[#181c22] border border-[#2a303a] rounded-lg px-2 py-1 text-xs text-white"
                          >
                            <option value={6}>6 horas</option>
                            <option value={12}>12 horas</option>
                            <option value={24}>24 horas</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] text-neutral-400 mb-1">
                            Retenção Impostos (opcional)
                          </label>
                          <input
                            type="text"
                            value={deductionsInput}
                            onChange={(e) => setDeductionsInput(e.target.value)}
                            placeholder="Ex: R$ 120,00"
                            className="w-full bg-[#181c22] border border-[#2a303a] rounded-lg px-2 py-1 text-xs text-white"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Advanced toggle */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowAdvanced(!showAdvanced)}
                  className="flex items-center gap-1.5 text-xs text-neutral-400 hover:text-neutral-200 transition-colors cursor-pointer"
                >
                  {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  <span>{showAdvanced ? 'Menos detalhes' : 'Data e detalhes avançados'}</span>
                </button>

                {showAdvanced && (
                  <div className="mt-2 p-3 bg-[#121519] border border-[#222730] rounded-xl space-y-2">
                    <div>
                      <label className="block text-xs font-medium text-neutral-400 mb-1">
                        Data do Lançamento
                      </label>
                      <input
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full bg-[#181c22] border border-[#2a303a] rounded-lg px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Submit Buttons */}
              <div className="pt-2 flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={!amountInput || parseCurrencyToCents(amountInput) <= 0}
                  className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm shadow-sm transition-all active:scale-[0.99] cursor-pointer"
                >
                  Salvar Lançamento Completo
                </button>

                <button
                  type="button"
                  onClick={handleSaveIncomplete}
                  disabled={!amountInput || parseCurrencyToCents(amountInput) <= 0}
                  className="w-full py-2.5 rounded-xl bg-neutral-100 dark:bg-[#161a22] hover:bg-neutral-200 dark:hover:bg-[#202530] text-neutral-700 dark:text-neutral-300 disabled:opacity-40 text-xs font-semibold border border-neutral-200 dark:border-[#262c37] transition-all cursor-pointer flex items-center justify-center gap-1.5"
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
