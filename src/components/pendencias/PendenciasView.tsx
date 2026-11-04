import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  ArrowRight,
  Filter,
  Calendar,
  Wallet,
  Tag,
  Check,
} from 'lucide-react';
import { AppState } from '../../services/storage';
import { formatCurrency } from '../../domain/financial';
import { Transaction } from '../../types';

interface PendenciasViewProps {
  state: AppState;
  onResolvePendency: (
    transactionId: string,
    updates: {
      category?: string;
      accountId?: string;
      description?: string;
      markAsUnknown?: boolean;
    }
  ) => void;
}

export const PendenciasView: React.FC<PendenciasViewProps> = ({
  state,
  onResolvePendency,
}) => {
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [resolvedFilter, setResolvedFilter] = useState<'PENDING' | 'RESOLVED'>('PENDING');

  // Form states for inline editing
  const [editCategory, setEditCategory] = useState('');
  const [editAccountId, setEditAccountId] = useState('');
  const [editDescription, setEditDescription] = useState('');

  // Extract all transactions flagged as incomplete
  const pendingTransactions = state.transactions.filter(
    (tx) => tx.isIncomplete && (tx.resolutionStatus === 'UNRESOLVED' || !tx.resolutionStatus)
  );

  const resolvedTransactions = state.transactions.filter(
    (tx) => tx.isIncomplete && (tx.resolutionStatus === 'RESOLVED' || tx.resolutionStatus === 'MARKED_UNKNOWN')
  );

  const activeList = resolvedFilter === 'PENDING' ? pendingTransactions : resolvedTransactions;

  const handleStartResolving = (tx: Transaction) => {
    setSelectedTxId(tx.id);
    setEditCategory(tx.category === 'Não Classificado' ? '' : tx.category);
    setEditAccountId(tx.accountId);
    setEditDescription(tx.description);
  };

  const handleSaveResolution = (txId: string) => {
    onResolvePendency(txId, {
      category: editCategory || 'Não Classificado',
      accountId: editAccountId,
      description: editDescription,
      markAsUnknown: false,
    });
    setSelectedTxId(null);
  };

  const handleMarkUnknown = (txId: string) => {
    onResolvePendency(txId, {
      category: 'Desconhecido',
      markAsUnknown: true,
    });
    setSelectedTxId(null);
  };

  const standardCategories = [
    'Alimentação & Mercado',
    'Transporte & Combustível',
    'Educação & Cursos',
    'Saúde & Medicamentos',
    'Plantões Médicos',
    'Consultório PJ',
    'Moradia & Contas',
    'Lazer & Viagens',
    'Desconhecido',
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white">
              Central de Pendências
            </h1>
            {pendingTransactions.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-bold font-mono">
                {pendingTransactions.length}
              </span>
            )}
          </div>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Lançamentos rápidos com informações incompletas. Zero inferências automáticas: complete quando tiver tempo ou marque como "Desconhecido".
          </p>
        </div>

        {/* Tab Filter */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-neutral-100 dark:bg-[#12141A] border border-neutral-200 dark:border-[#1E222A] w-fit">
          <button
            onClick={() => setResolvedFilter('PENDING')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              resolvedFilter === 'PENDING'
                ? 'bg-white dark:bg-[#202530] text-neutral-900 dark:text-white shadow-xs'
                : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            A Resolver ({pendingTransactions.length})
          </button>
          <button
            onClick={() => setResolvedFilter('RESOLVED')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              resolvedFilter === 'RESOLVED'
                ? 'bg-white dark:bg-[#202530] text-neutral-900 dark:text-white shadow-xs'
                : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            Resolvidas ({resolvedTransactions.length})
          </button>
        </div>
      </div>

      {/* List of Incomplete Transactions */}
      {activeList.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-white dark:bg-[#0E1015] border border-neutral-200 dark:border-[#1E222A] space-y-3">
          <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-neutral-900 dark:text-white">
            Nenhuma pendência ativa
          </h3>
          <p className="text-xs text-neutral-500 max-w-md mx-auto">
            Todos os seus lançamentos estão devidamente classificados e conciliados. Ao cadastrar gastos rapidamente pelo botão "+", eles aparecerão aqui se faltar alguma informação.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {activeList.map((tx) => {
            const isEditing = selectedTxId === tx.id;
            const isResolved = tx.resolutionStatus === 'RESOLVED' || tx.resolutionStatus === 'MARKED_UNKNOWN';

            return (
              <div
                key={tx.id}
                className={`p-6 rounded-2xl bg-white dark:bg-[#0E1015] border transition-all ${
                  isEditing
                    ? 'border-indigo-500 ring-1 ring-indigo-500/20 shadow-md'
                    : 'border-neutral-200 dark:border-[#1E222A] hover:border-neutral-300 dark:hover:border-[#2C323E]'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  {/* Item Summary */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-neutral-900 dark:text-white">
                        {tx.description}
                      </span>
                      {tx.resolutionStatus === 'MARKED_UNKNOWN' && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
                          Marcado Desconhecido
                        </span>
                      )}
                      {!isResolved && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                          Dados Incompletos
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-500">
                      <span className="flex items-center gap-1 font-mono">
                        <Calendar className="w-3.5 h-3.5" />
                        {tx.date}
                      </span>
                      <span className="flex items-center gap-1">
                        <Tag className="w-3.5 h-3.5" />
                        {tx.category || 'Categoria Pendente'}
                      </span>
                      <span className="flex items-center gap-1">
                        <Wallet className="w-3.5 h-3.5" />
                        {state.accounts.find((a) => a.id === tx.accountId)?.name || 'Conta Pendente'}
                      </span>
                    </div>
                  </div>

                  {/* Financial Amount & Action Trigger */}
                  <div className="flex items-center gap-4">
                    <div
                      className={`text-lg font-bold font-mono ${
                        tx.type === 'INCOME'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-neutral-900 dark:text-white'
                      }`}
                    >
                      {tx.type === 'INCOME' ? '+' : '-'}
                      {formatCurrency(tx.amountCents)}
                    </div>

                    {!isResolved && !isEditing && (
                      <button
                        onClick={() => handleStartResolving(tx)}
                        className="px-3.5 py-1.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-black text-xs font-semibold hover:opacity-90 transition-all cursor-pointer"
                      >
                        Resolver
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Resolution Drawer */}
                {isEditing && (
                  <div className="mt-6 pt-6 border-t border-neutral-100 dark:border-[#1E222A] space-y-4 animate-in fade-in duration-200">
                    <div className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                      Completar informações do lançamento:
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {/* Description */}
                      <div>
                        <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                          Descrição
                        </label>
                        <input
                          type="text"
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-[#161922] border border-neutral-200 dark:border-[#262B35] text-xs text-neutral-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          placeholder="Ex: Almoço restaurante"
                        />
                      </div>

                      {/* Category */}
                      <div>
                        <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                          Categoria
                        </label>
                        <select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-[#161922] border border-neutral-200 dark:border-[#262B35] text-xs text-neutral-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        >
                          <option value="">Selecione uma categoria...</option>
                          {standardCategories.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Account */}
                      <div>
                        <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                          Conta de Origem
                        </label>
                        <select
                          value={editAccountId}
                          onChange={(e) => setEditAccountId(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-[#161922] border border-neutral-200 dark:border-[#262B35] text-xs text-neutral-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        >
                          {state.accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} ({a.ownership})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => handleMarkUnknown(tx.id)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-100 dark:bg-[#161922] hover:bg-neutral-200 dark:hover:bg-[#202530] text-neutral-600 dark:text-neutral-400 text-xs font-medium transition-colors cursor-pointer"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                        <span>Marcar como Desconhecido (Solucionar)</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedTxId(null)}
                          className="px-3 py-2 rounded-xl text-neutral-500 hover:text-neutral-900 dark:hover:text-white text-xs font-medium cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveResolution(tx.id)}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Salvar & Conciliar</span>
                        </button>
                      </div>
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
};
