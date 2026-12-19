import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRightLeft,
  Ban,
  Download,
  Upload,
  Plus,
  Pencil,
} from 'lucide-react';
import { AppState } from '../../services/storage';
import { PaymentMethod, Transaction } from '../../types';
import { formatCurrency, isCreditCardExpense, parseCurrencyToCents } from '../../domain/financial';
import { parseStatementCsv } from '../../services/statementCsvParser';

interface ActivityViewProps {
  state: AppState;
  onVoidTransaction: (id: string) => void;
  onUpdateTransaction?: (tx: Transaction) => void;
  onBulkImportTransactions?: (txs: Transaction[]) => void;
  onOpenQuickAdd: () => void;
}

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  PIX: 'Pix',
  CREDIT_CARD: 'Cartão de Crédito',
  DEBIT_CARD: 'Débito',
  BOLETO: 'Boleto',
  TRANSFER: 'Transferência',
  CASH: 'Dinheiro',
  OTHER: 'Outro',
};

const STATUS_LABELS: Record<Transaction['status'], string> = {
  POSTED: 'Efetivado',
  PENDING: 'Pendente',
  VOIDED: 'Estornado',
  RECONCILED: 'Conciliado',
};

export const ActivityView: React.FC<ActivityViewProps> = ({
  state,
  onVoidTransaction,
  onUpdateTransaction,
  onBulkImportTransactions,
  onOpenQuickAdd,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [selectedAccount, setSelectedAccount] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [isEditingTx, setIsEditingTx] = useState(false);

  // CSV Statement Import modal state
  const defaultNubankCard = state.creditCards.find((c) => /nubank/i.test(`${c.name} ${c.institution}`));
  const defaultItauCard =
    state.creditCards.find(
      (c) => /ita[uú]/i.test(`${c.name} ${c.institution}`) && !/personalit|black/i.test(c.name)
    ) || state.creditCards.find((c) => /ita[uú]/i.test(`${c.name} ${c.institution}`));

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importCsvText, setImportCsvText] = useState('');
  const [importNubankCardId, setImportNubankCardId] = useState(defaultNubankCard?.id || '');
  const [importItauCardId, setImportItauCardId] = useState(defaultItauCard?.id || '');
  const [importIncludePayments, setImportIncludePayments] = useState(false);
  const [editDesc, setEditDesc] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editAccountId, setEditAccountId] = useState('');
  const [editPaymentMethod, setEditPaymentMethod] = useState<PaymentMethod>('PIX');
  const [editCardId, setEditCardId] = useState('');
  const [editBillingMonth, setEditBillingMonth] = useState('');

  const openTxDetail = (tx: Transaction) => {
    setSelectedTx(tx);
    setIsEditingTx(false);
    setEditDesc(tx.description);
    setEditAmount((tx.amountCents / 100).toFixed(2).replace('.', ','));
    setEditDate(tx.date);
    setEditCategory(tx.category);
    setEditAccountId(tx.accountId);
    setEditPaymentMethod(tx.paymentMethod);
    setEditCardId(tx.creditCardId || '');
    setEditBillingMonth(tx.billingMonth || '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTx || !onUpdateTransaction) return;
    const amountCents = parseCurrencyToCents(editAmount);
    if (amountCents <= 0) return;
    const updated: Transaction = {
      ...selectedTx,
      description: editDesc.trim() || selectedTx.description,
      amountCents,
      date: editDate || selectedTx.date,
      category: editCategory.trim() || selectedTx.category,
      accountId: editAccountId || selectedTx.accountId,
      paymentMethod: editPaymentMethod,
      creditCardId: editCardId || undefined,
      billingMonth: editBillingMonth || undefined,
      billingMonthManual: editBillingMonth ? editBillingMonth !== (selectedTx.billingMonth || '') || selectedTx.billingMonthManual : false,
    };
    onUpdateTransaction(updated);
    setSelectedTx(null);
    setIsEditingTx(false);
  };

  const categories = useMemo(() => {
    const set = new Set<string>();
    state.transactions.forEach((t) => set.add(t.category));
    return Array.from(set);
  }, [state.transactions]);

  const filteredTransactions = useMemo(() => {
    return state.transactions
      .filter((tx) => {
        if (searchTerm) {
          const term = searchTerm.toLowerCase();
          const matchesDesc = tx.description.toLowerCase().includes(term);
          const matchesCat = tx.category.toLowerCase().includes(term);
          const matchesMerchant = tx.merchantOrSource?.toLowerCase().includes(term);
          if (!matchesDesc && !matchesCat && !matchesMerchant) return false;
        }
        if (selectedType !== 'ALL') {
          if (selectedType === 'CREDIT_CARD') {
            if (!isCreditCardExpense(tx)) return false;
          } else if (selectedType === 'EXPENSE') {
            if (tx.type !== 'EXPENSE' && tx.type !== 'CARD_PURCHASE' && tx.type !== 'FEE') {
              return false;
            }
          } else if (tx.type !== selectedType) {
            return false;
          }
        }
        if (selectedAccount !== 'ALL' && tx.accountId !== selectedAccount) return false;
        if (selectedCategory !== 'ALL' && tx.category !== selectedCategory) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state.transactions, searchTerm, selectedType, selectedAccount, selectedCategory]);

  const stats = useMemo(() => {
    let inflowCents = 0;
    let outflowCents = 0;

    filteredTransactions.forEach((tx) => {
      if (tx.status === 'VOIDED') return;
      if (tx.type === 'INCOME' || tx.type === 'REFUND' || tx.type === 'DIVIDEND') {
        inflowCents += tx.amountCents;
      } else if (tx.type === 'EXPENSE' || tx.type === 'CARD_PURCHASE' || tx.type === 'FEE') {
        outflowCents += tx.amountCents;
      }
    });

    return {
      inflowCents,
      outflowCents,
      netCents: inflowCents - outflowCents,
      count: filteredTransactions.length,
    };
  }, [filteredTransactions]);

  const handleExportCSV = () => {
    const headers = ['ID', 'Data', 'Tipo', 'Descrição', 'Categoria', 'Conta', 'Valor', 'Status'];
    const rows = filteredTransactions.map((tx) => [
      tx.id,
      tx.date,
      tx.type,
      `"${tx.description.replace(/"/g, '""')}"`,
      tx.category,
      state.accounts.find((a) => a.id === tx.accountId)?.name || tx.accountId,
      (tx.amountCents / 100).toFixed(2),
      tx.status,
    ]);

    const csvText =
      '\uFEFF' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aureum_extrato_${new Date().toISOString().slice(0, 10)}.csv`;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 1000);
  };

  return (
    <div className="space-y-6 pb-24 md:pb-8 animate-swiss">
      {/* 1. Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F5]">
            Extrato
          </h1>
          <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-1 font-mono">
            {stats.count} {stats.count === 1 ? 'lançamento' : 'lançamentos'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onBulkImportTransactions && state.creditCards.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setImportNubankCardId(defaultNubankCard?.id || state.creditCards[0]?.id || '');
                setImportItauCardId(defaultItauCard?.id || state.creditCards[0]?.id || '');
                setIsImportOpen(true);
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F0F0EC] dark:hover:bg-[#18181B] transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Importar CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F0F0EC] dark:hover:bg-[#18181B] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
          <button
            type="button"
            onClick={onOpenQuickAdd}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Lançamento</span>
          </button>
        </div>
      </div>

      {/* Aggregate Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] p-4 rounded-xl">
          <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
            Entradas
          </span>
          <span className="text-lg sm:text-xl font-semibold text-[#166534] dark:text-[#4ADE80] font-mono tabular-nums mt-1 block">
            {formatCurrency(stats.inflowCents)}
          </span>
        </div>
        <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] p-4 rounded-xl">
          <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
            Saídas
          </span>
          <span className="text-lg sm:text-xl font-semibold text-[#991B1B] dark:text-[#F87171] font-mono tabular-nums mt-1 block">
            {formatCurrency(stats.outflowCents)}
          </span>
        </div>
        <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] p-4 rounded-xl">
          <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
            Resultado Líquido
          </span>
          <span
            className={`text-lg sm:text-xl font-semibold font-mono tabular-nums mt-1 block ${
              stats.netCents >= 0
                ? 'text-[#111111] dark:text-[#F5F5F5]'
                : 'text-[#991B1B] dark:text-[#F87171]'
            }`}
          >
            {formatCurrency(stats.netCents)}
          </span>
        </div>
      </div>

      {/* 2. Filters & Search */}
      <div className="p-4 rounded-xl bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#6E6E73] dark:text-[#8E8E93] absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Buscar por descrição, estabelecimento, hospital ou categoria..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] rounded-lg pl-9 pr-4 py-2 text-xs sm:text-sm text-[#111111] dark:text-[#F5F5F5] placeholder-[#98989D] dark:placeholder-[#636366] focus:outline-none focus:border-[#111111] dark:focus:border-[#F5F5F5]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            aria-label="Filtrar por tipo"
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] rounded-lg px-2.5 py-2 text-xs text-[#111111] dark:text-[#F5F5F5] focus:outline-none focus:border-[#111111] dark:focus:border-[#F5F5F5] cursor-pointer"
          >
            <option value="ALL">Todos os Tipos</option>
            <option value="EXPENSE">Despesas (todas)</option>
            <option value="CREDIT_CARD">Despesas no Cartão de Crédito</option>
            <option value="INCOME">Receita / Plantão</option>
            <option value="TRANSFER">Transferência</option>
            <option value="CARD_PAYMENT">Pagamento de Fatura</option>
          </select>

          <select
            aria-label="Filtrar por conta"
            value={selectedAccount}
            onChange={(e) => setSelectedAccount(e.target.value)}
            className="bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] rounded-lg px-2.5 py-2 text-xs text-[#111111] dark:text-[#F5F5F5] focus:outline-none focus:border-[#111111] dark:focus:border-[#F5F5F5] cursor-pointer"
          >
            <option value="ALL">Todas as Contas</option>
            {state.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por categoria"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] rounded-lg px-2.5 py-2 text-xs text-[#111111] dark:text-[#F5F5F5] focus:outline-none focus:border-[#111111] dark:focus:border-[#F5F5F5] cursor-pointer"
          >
            <option value="ALL">Todas as Categorias</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 3. Transaction Ledger List */}
      <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl overflow-hidden">
        <div className="divide-y divide-[#E5E5E0] dark:divide-[#222225]">
          {filteredTransactions.length === 0 ? (
            <div className="p-12 text-center text-[#6E6E73] dark:text-[#8E8E93]">
              <p className="text-sm">Nenhum lançamento encontrado para os filtros selecionados.</p>
            </div>
          ) : (
            filteredTransactions.map((tx) => {
              const isPositive =
                tx.type === 'INCOME' || tx.type === 'REFUND' || tx.type === 'DIVIDEND';
              const isVoided = tx.status === 'VOIDED';
              const account = state.accounts.find((a) => a.id === tx.accountId);

              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => openTxDetail(tx)}
                  className={`w-full text-left p-4 flex items-center justify-between gap-3 hover:bg-[#F7F7F5] dark:hover:bg-[#161618] transition-colors cursor-pointer ${
                    isVoided ? 'opacity-45 line-through' : ''
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                        isVoided
                          ? 'bg-[#F0F0EC] dark:bg-[#18181B] border-[#E5E5E0] dark:border-[#27272A] text-[#6E6E73]'
                          : isPositive
                          ? 'bg-[#DCFCE7]/60 dark:bg-[#14532D]/25 border-[#16A34A]/30 text-[#166534] dark:text-[#4ADE80]'
                          : tx.type === 'TRANSFER'
                          ? 'bg-[#F0F0EC] dark:bg-[#18181B] border-[#D4D4CE] dark:border-[#2E2E33] text-[#6E6E73] dark:text-[#A1A1AA]'
                          : 'bg-[#F7F7F5] dark:bg-[#18181B] border-[#E5E5E0] dark:border-[#27272A] text-[#111111] dark:text-[#F5F5F5]'
                      }`}
                    >
                      {tx.type === 'TRANSFER' ? (
                        <ArrowRightLeft className="w-4 h-4" />
                      ) : isPositive ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#111111] dark:text-[#F5F5F5] flex items-center gap-2 truncate">
                        <span className="truncate">{tx.description}</span>
                        {isVoided && (
                          <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#FEF2F2] dark:bg-[#2A1215] text-[#991B1B] dark:text-[#FCA5A5] border border-[#DC2626]/30 font-mono no-underline shrink-0">
                            Estornado
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-[#6E6E73] dark:text-[#8E8E93] flex items-center gap-1.5 mt-0.5 truncate">
                        <span>{tx.category}</span>
                        <span>·</span>
                        <span>{account?.name || 'Conta'}</span>
                        <span>·</span>
                        <span className="font-mono">{tx.date.split('-').reverse().join('/')}</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`text-sm font-semibold font-mono tabular-nums block ${
                        isVoided
                          ? 'text-[#6E6E73] dark:text-[#8E8E93]'
                          : isPositive
                          ? 'text-[#166534] dark:text-[#4ADE80]'
                          : 'text-[#111111] dark:text-[#F5F5F5]'
                      }`}
                    >
                      {isPositive ? '+' : '-'} {formatCurrency(tx.amountCents)}
                    </span>
                    <span className="text-[10px] text-[#6E6E73] dark:text-[#8E8E93] font-mono">
                      {PAYMENT_LABELS[tx.paymentMethod] || tx.paymentMethod}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Transaction Detail, Edit & Void Modal (Portal fixes viewport centering on scrolled pages) */}
      {selectedTx && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => {
            setSelectedTx(null);
            setIsEditingTx(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Detalhes do Lançamento"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
              <h3 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
                {isEditingTx ? 'Editar Lançamento' : 'Detalhes do Lançamento'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setSelectedTx(null);
                  setIsEditingTx(false);
                }}
                className="text-[#6E6E73] hover:text-[#111111] dark:hover:text-white text-xs font-medium cursor-pointer"
              >
                Fechar
              </button>
            </div>

            {isEditingTx ? (
              <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
                <div>
                  <label className="block text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mb-1">Descrição</label>
                  <input
                    type="text"
                    required
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-[#111111] dark:text-[#F5F5F5]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mb-1">Valor (R$)</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={editAmount}
                      onChange={(e) => setEditAmount(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] font-mono text-[#111111] dark:text-[#F5F5F5]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mb-1">Data</label>
                    <input
                      type="date"
                      required
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] font-mono text-[#111111] dark:text-[#F5F5F5]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mb-1">Categoria</label>
                    <input
                      type="text"
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-[#111111] dark:text-[#F5F5F5]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mb-1">Pagamento</label>
                    <select
                      value={editPaymentMethod}
                      onChange={(e) => setEditPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-[#111111] dark:text-[#F5F5F5]"
                    >
                      {Object.entries(PAYMENT_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mb-1">Conta</label>
                    <select
                      value={editAccountId}
                      onChange={(e) => setEditAccountId(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-[#111111] dark:text-[#F5F5F5]"
                    >
                      {state.accounts.map((a) => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mb-1">Cartão de Crédito</label>
                    <select
                      value={editCardId}
                      onChange={(e) => setEditCardId(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-[#111111] dark:text-[#F5F5F5]"
                    >
                      <option value="">Nenhum</option>
                      {state.creditCards.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
                {(editPaymentMethod === 'CREDIT_CARD' || editCardId) && (
                  <div>
                    <label className="block text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mb-1">Mês da Fatura (opcional)</label>
                    <input
                      type="month"
                      value={editBillingMonth}
                      onChange={(e) => setEditBillingMonth(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] font-mono text-[#111111] dark:text-[#F5F5F5]"
                    />
                  </div>
                )}
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingTx(false)}
                    className="flex-1 py-2 rounded-lg border border-[#E5E5E0] dark:border-[#27272A] text-xs text-[#6E6E73] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
                  >
                    Salvar Alterações
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-[#E5E5E0] dark:border-[#222225]">
                    <span className="text-[#6E6E73] dark:text-[#8E8E93]">ID Único</span>
                    <span className="font-mono text-[#111111] dark:text-[#F5F5F5]">{selectedTx.id}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-[#E5E5E0] dark:border-[#222225]">
                    <span className="text-[#6E6E73] dark:text-[#8E8E93]">Descrição</span>
                    <span className="font-semibold text-[#111111] dark:text-[#F5F5F5]">
                      {selectedTx.description}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-[#E5E5E0] dark:border-[#222225]">
                    <span className="text-[#6E6E73] dark:text-[#8E8E93]">Valor</span>
                    <span className="font-bold font-mono text-[#111111] dark:text-[#F5F5F5] tabular-nums">
                      {formatCurrency(selectedTx.amountCents)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-[#E5E5E0] dark:border-[#222225]">
                    <span className="text-[#6E6E73] dark:text-[#8E8E93]">Data</span>
                    <span className="font-mono text-[#111111] dark:text-[#F5F5F5]">
                      {selectedTx.date.split('-').reverse().join('/')}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-[#E5E5E0] dark:border-[#222225]">
                    <span className="text-[#6E6E73] dark:text-[#8E8E93]">Categoria</span>
                    <span className="text-[#111111] dark:text-[#F5F5F5]">{selectedTx.category}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-[#E5E5E0] dark:border-[#222225]">
                    <span className="text-[#6E6E73] dark:text-[#8E8E93]">Forma de Pagamento</span>
                    <span className="text-[#111111] dark:text-[#F5F5F5]">
                      {PAYMENT_LABELS[selectedTx.paymentMethod] || selectedTx.paymentMethod}
                    </span>
                  </div>
                  {selectedTx.creditCardId && (
                    <div className="flex justify-between py-1.5 border-b border-[#E5E5E0] dark:border-[#222225]">
                      <span className="text-[#6E6E73] dark:text-[#8E8E93]">Cartão</span>
                      <span className="text-[#111111] dark:text-[#F5F5F5]">
                        {state.creditCards.find((c) => c.id === selectedTx.creditCardId)?.name || selectedTx.creditCardId}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between py-1.5">
                    <span className="text-[#6E6E73] dark:text-[#8E8E93]">Status</span>
                    <span className="font-semibold text-[#111111] dark:text-[#F5F5F5]">
                      {STATUS_LABELS[selectedTx.status] || selectedTx.status}
                    </span>
                  </div>
                </div>

                <div className="space-y-2 pt-2">
                  {onUpdateTransaction && (
                    <button
                      type="button"
                      onClick={() => setIsEditingTx(true)}
                      className="w-full py-2.5 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Editar Lançamento</span>
                    </button>
                  )}

                  {selectedTx.status !== 'VOIDED' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onVoidTransaction(selectedTx.id);
                          setSelectedTx(null);
                        }}
                        className="w-full py-2.5 rounded-lg bg-[#FEF2F2] hover:bg-[#FEE2E2] dark:bg-[#2A1215] dark:hover:bg-[#3B181C] border border-[#DC2626]/35 text-[#991B1B] dark:text-[#FCA5A5] font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <Ban className="w-4 h-4" />
                        <span>Estornar Lançamento (Preservar Histórico)</span>
                      </button>
                      <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] text-center">
                        O lançamento será marcado como estornado e excluído dos totais, preservando a auditoria.
                      </p>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* CSV Statement Import Modal (Nubank + Itaú, categorized as "Outros") */}
      {isImportOpen && onBulkImportTransactions && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setIsImportOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Importar CSV de Faturas"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
              <h3 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
                Importar CSV de Faturas (Nubank & Itaú)
              </h3>
              <button
                type="button"
                onClick={() => setIsImportOpen(false)}
                className="text-[#6E6E73] hover:text-[#111111] dark:hover:text-white text-xs font-medium cursor-pointer"
              >
                Fechar
              </button>
            </div>

            <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93]">
              Cole um ou mais blocos CSV do Nubank (<code className="font-mono">date,title,amount</code>) e/ou Itaú (<code className="font-mono">,Data,Lançamento,...</code>). Todos os gastos entram como <strong>Outros</strong> e duplicatas são ignoradas automaticamente.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                  Cartão Nubank
                </label>
                <select
                  value={importNubankCardId}
                  onChange={(e) => setImportNubankCardId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-[#111111] dark:text-[#F5F5F5]"
                >
                  {state.creditCards.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                  Cartão Itaú (não Personalité)
                </label>
                <select
                  value={importItauCardId}
                  onChange={(e) => setImportItauCardId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-[#111111] dark:text-[#F5F5F5]"
                >
                  {state.creditCards.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <textarea
              rows={7}
              value={importCsvText}
              onChange={(e) => setImportCsvText(e.target.value)}
              placeholder="Cole aqui o conteúdo CSV das faturas..."
              className="w-full px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-xs font-mono text-[#111111] dark:text-[#F5F5F5]"
            />

            <label className="flex items-center gap-2 text-xs text-[#6E6E73] dark:text-[#8E8E93] cursor-pointer">
              <input
                type="checkbox"
                checked={importIncludePayments}
                onChange={(e) => setImportIncludePayments(e.target.checked)}
                className="accent-[#111111] dark:accent-[#F5F5F5]"
              />
              <span>Incluir linhas de &ldquo;Pagamento recebido&rdquo; / &ldquo;Débito automático&rdquo;</span>
            </label>

            {importCsvText.trim() && (() => {
              const preview = parseStatementCsv(importCsvText, {
                nubankCard: state.creditCards.find((c) => c.id === importNubankCardId),
                itauCard: state.creditCards.find((c) => c.id === importItauCardId),
                fallbackCard: state.creditCards[0],
                includePayments: importIncludePayments,
              });
              return (
                <div className="space-y-3">
                  <div className="text-[11px] font-mono px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225] text-[#111111] dark:text-[#F5F5F5]">
                    {preview.transactions.length} lançamentos prontos · {preview.skippedPayments} pagamentos ignorados
                  </div>
                  <button
                    type="button"
                    disabled={preview.transactions.length === 0}
                    onClick={() => {
                      onBulkImportTransactions(preview.transactions);
                      setImportCsvText('');
                      setIsImportOpen(false);
                    }}
                    className="w-full py-2.5 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] disabled:opacity-40 text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
                  >
                    Importar {preview.transactions.length} Lançamentos como &ldquo;Outros&rdquo;
                  </button>
                </div>
              );
            })()}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
