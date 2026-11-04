import React, { useState, useMemo } from 'react';
import {
  Search,
  Filter,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRightLeft,
  CreditCard,
  Ban,
  CheckCircle2,
  FileSpreadsheet,
  Download,
} from 'lucide-react';
import { AppState } from '../../services/storage';
import { Transaction, TransactionType } from '../../types';
import { formatCurrency } from '../../domain/financial';

interface ActivityViewProps {
  state: AppState;
  onVoidTransaction: (id: string) => void;
  onOpenQuickAdd: () => void;
}

export const ActivityView: React.FC<ActivityViewProps> = ({
  state,
  onVoidTransaction,
  onOpenQuickAdd,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [selectedAccount, setSelectedAccount] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>();
    state.transactions.forEach((t) => set.add(t.category));
    return Array.from(set);
  }, [state.transactions]);

  const filteredTransactions = useMemo(() => {
    return state.transactions.filter((tx) => {
      // Search text
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        const matchesDesc = tx.description.toLowerCase().includes(term);
        const matchesCat = tx.category.toLowerCase().includes(term);
        const matchesMerchant = tx.merchantOrSource?.toLowerCase().includes(term);
        if (!matchesDesc && !matchesCat && !matchesMerchant) return false;
      }

      // Filter by type
      if (selectedType !== 'ALL' && tx.type !== selectedType) return false;

      // Filter by account
      if (selectedAccount !== 'ALL' && tx.accountId !== selectedAccount) return false;

      // Filter by category
      if (selectedCategory !== 'ALL' && tx.category !== selectedCategory) return false;

      return true;
    }).sort((a, b) => b.date.localeCompare(a.date));
  }, [state.transactions, searchTerm, selectedType, selectedAccount, selectedCategory]);

  // Aggregate stats for filtered set
  const stats = useMemo(() => {
    let inflowCents = 0;
    let outflowCents = 0;

    filteredTransactions.forEach((tx) => {
      if (tx.status === 'VOIDED') return;
      if (tx.type === 'INCOME' || tx.type === 'REFUND') {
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

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `aureum_extrato_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 pb-20 md:pb-8">
      {/* 1. Header & Summary Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white tracking-tight">Extrato & Lançamentos</h1>
          <p className="text-xs text-neutral-400 mt-1">
            Livro-razão financeiro com registros auditáveis e idempotentes
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#14171d] border border-[#252a34] text-xs font-semibold text-neutral-300 hover:text-white transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
          <button
            onClick={onOpenQuickAdd}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white shadow-lg shadow-indigo-600/25 transition-all cursor-pointer"
          >
            + Novo Lançamento
          </button>
        </div>
      </div>

      {/* Aggregate Cards */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-[#0e1014] border border-[#1e2229] p-3.5 rounded-2xl">
          <span className="text-[10px] uppercase font-bold text-neutral-400 block">Total Entradas</span>
          <span className="text-sm sm:text-lg font-bold text-emerald-400 tabular-nums">
            {formatCurrency(stats.inflowCents)}
          </span>
        </div>
        <div className="bg-[#0e1014] border border-[#1e2229] p-3.5 rounded-2xl">
          <span className="text-[10px] uppercase font-bold text-neutral-400 block">Total Saídas</span>
          <span className="text-sm sm:text-lg font-bold text-rose-400 tabular-nums">
            {formatCurrency(stats.outflowCents)}
          </span>
        </div>
        <div className="bg-[#0e1014] border border-[#1e2229] p-3.5 rounded-2xl">
          <span className="text-[10px] uppercase font-bold text-neutral-400 block">Saldo Líquido</span>
          <span className={`text-sm sm:text-lg font-bold tabular-nums ${stats.netCents >= 0 ? 'text-indigo-300' : 'text-rose-400'}`}>
            {formatCurrency(stats.netCents)}
          </span>
        </div>
      </div>

      {/* 2. Filters & Search */}
      <div className="p-4 rounded-2xl bg-[#0f1115] border border-[#1e222a] space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Buscar por descrição, estabelecimento, hospital ou tag..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[#15181f] border border-[#272d38] rounded-xl pl-9 pr-4 py-2 text-xs sm:text-sm text-white placeholder-neutral-400 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          {/* Type */}
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="bg-[#15181f] border border-[#272d38] rounded-xl px-2.5 py-1.5 text-xs text-neutral-300 focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            <option value="ALL">Todos os Tipos</option>
            <option value="EXPENSE">Despesa</option>
            <option value="INCOME">Receita / Plantão</option>
            <option value="CARD_PURCHASE">Cartão de Crédito</option>
            <option value="TRANSFER">Transferência</option>
          </select>

          {/* Account */}
          <select
            value={selectedAccount}
            onChange={(e) => setSelectedAccount(e.target.value)}
            className="bg-[#15181f] border border-[#272d38] rounded-xl px-2.5 py-1.5 text-xs text-neutral-300 focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            <option value="ALL">Todas as Contas</option>
            {state.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          {/* Category */}
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="bg-[#15181f] border border-[#272d38] rounded-xl px-2.5 py-1.5 text-xs text-neutral-300 focus:outline-none focus:border-indigo-500 cursor-pointer"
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

      {/* 3. Transaction Ledger Table / Cards */}
      <div className="bg-[#0e1014] border border-[#1e2229] rounded-3xl overflow-hidden shadow-xl">
        <div className="divide-y divide-[#181c23]">
          {filteredTransactions.length === 0 ? (
            <div className="p-12 text-center text-neutral-400">
              <p className="text-sm">Nenhum lançamento encontrado para os filtros selecionados.</p>
            </div>
          ) : (
            filteredTransactions.map((tx) => {
              const isPositive = tx.type === 'INCOME' || tx.type === 'REFUND';
              const isVoided = tx.status === 'VOIDED';
              const account = state.accounts.find((a) => a.id === tx.accountId);

              return (
                <div
                  key={tx.id}
                  onClick={() => setSelectedTx(tx)}
                  className={`p-4 flex items-center justify-between hover:bg-[#13161c] transition-colors cursor-pointer ${
                    isVoided ? 'opacity-40 line-through' : ''
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border ${
                        isVoided
                          ? 'bg-[#181b22] border-[#252a35] text-neutral-400'
                          : isPositive
                          ? 'bg-emerald-950/60 border-emerald-800/40 text-emerald-400'
                          : tx.type === 'TRANSFER'
                          ? 'bg-cyan-950/60 border-cyan-800/40 text-cyan-400'
                          : 'bg-[#161922] border-[#252b39] text-neutral-300'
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

                    <div>
                      <div className="text-sm font-semibold text-neutral-100 flex items-center gap-2">
                        <span>{tx.description}</span>
                        {isVoided && (
                          <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-800/40 font-mono no-underline">
                            Estornado
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-neutral-400 flex items-center gap-2 mt-0.5">
                        <span className="text-neutral-400">{tx.category}</span>
                        <span>•</span>
                        <span className="text-neutral-400">{account?.name || 'Conta'}</span>
                        <span>•</span>
                        <span>{tx.date.split('-').reverse().join('/')}</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <span
                      className={`text-sm font-bold tabular-nums block ${
                        isVoided
                          ? 'text-neutral-400'
                          : isPositive
                          ? 'text-emerald-400'
                          : 'text-neutral-100'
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
            })
          )}
        </div>
      </div>

      {/* Transaction Detail & Void Modal */}
      {selectedTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-[#0e1115] border border-[#252a34] rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#1f242e]">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Detalhes do Lançamento
              </h3>
              <button
                onClick={() => setSelectedTx(null)}
                className="text-neutral-400 hover:text-white text-xs cursor-pointer"
              >
                Fechar
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-[#181c24]">
                <span className="text-neutral-400">ID Único</span>
                <span className="font-mono text-neutral-200">{selectedTx.id}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#181c24]">
                <span className="text-neutral-400">Descrição</span>
                <span className="font-semibold text-white">{selectedTx.description}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#181c24]">
                <span className="text-neutral-400">Valor</span>
                <span className="font-bold text-white tabular-nums">
                  {formatCurrency(selectedTx.amountCents)}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#181c24]">
                <span className="text-neutral-400">Data</span>
                <span className="text-neutral-200">{selectedTx.date.split('-').reverse().join('/')}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#181c24]">
                <span className="text-neutral-400">Categoria</span>
                <span className="text-neutral-200">{selectedTx.category}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#181c24]">
                <span className="text-neutral-400">Forma de Pagamento</span>
                <span className="text-neutral-200">{selectedTx.paymentMethod}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#181c24]">
                <span className="text-neutral-400">Status</span>
                <span className="font-semibold text-indigo-400">{selectedTx.status}</span>
              </div>
            </div>

            {/* Void / Reversal Action (Preserving audit trail) */}
            {selectedTx.status !== 'VOIDED' && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onVoidTransaction(selectedTx.id);
                    setSelectedTx(null);
                  }}
                  className="w-full py-2.5 rounded-xl bg-rose-950/80 hover:bg-rose-900 border border-rose-800/50 text-rose-300 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Ban className="w-4 h-4" />
                  <span>Estornar Lançamento (Preservar Histórico)</span>
                </button>
                <p className="text-[10px] text-neutral-400 text-center mt-1">
                  O lançamento será marcado como estornado e excluído dos totais, sem deletar o histórico auditável.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
