import React, { useState } from 'react';
import {
  CheckCircle2,
  HelpCircle,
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

  const [editCategory, setEditCategory] = useState('');
  const [editAccountId, setEditAccountId] = useState('');
  const [editDescription, setEditDescription] = useState('');

  const pendingTransactions = state.transactions.filter(
    (tx) => tx.isIncomplete && (tx.resolutionStatus === 'UNRESOLVED' || !tx.resolutionStatus)
  );

  const resolvedTransactions = state.transactions.filter(
    (tx) =>
      tx.isIncomplete &&
      (tx.resolutionStatus === 'RESOLVED' || tx.resolutionStatus === 'MARKED_UNKNOWN')
  );

  const activeList = resolvedFilter === 'PENDING' ? pendingTransactions : resolvedTransactions;

  const handleStartResolving = (tx: Transaction) => {
    setSelectedTxId(tx.id);
    setEditCategory(tx.category === 'Não Classificado' ? '' : tx.category);
    setEditAccountId(tx.accountId || state.accounts[0]?.id || '');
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
    'Alimentação & Saúde',
    'Moradia & Contas',
    'Transporte',
    'Lazer & Viagens',
    'Impostos PJ',
    'Consultório & Estrutura',
    'Softwares & Assinaturas',
    'Plantões Médicos',
    'Desconhecido',
  ];

  return (
    <div className="space-y-8 pb-24 md:pb-8 animate-swiss">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F5]">
            Pendências
          </h1>
          <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-1">
            Lançamentos incompletos aguardando classificação manual (sem inferência automática).
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EBEBE6] dark:bg-[#18181B] w-fit">
          <button
            type="button"
            onClick={() => setResolvedFilter('PENDING')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              resolvedFilter === 'PENDING'
                ? 'bg-white dark:bg-[#27272A] text-[#111111] dark:text-[#F5F5F5] shadow-xs'
                : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white'
            }`}
          >
            A Resolver ({pendingTransactions.length})
          </button>
          <button
            type="button"
            onClick={() => setResolvedFilter('RESOLVED')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              resolvedFilter === 'RESOLVED'
                ? 'bg-white dark:bg-[#27272A] text-[#111111] dark:text-[#F5F5F5] shadow-xs'
                : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white'
            }`}
          >
            Resolvidas ({resolvedTransactions.length})
          </button>
        </div>
      </div>

      {/* List */}
      {activeList.length === 0 ? (
        <div className="p-12 text-center rounded-xl bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] space-y-2">
          <CheckCircle2 className="w-6 h-6 mx-auto text-[#166534] dark:text-[#4ADE80]" />
          <h3 className="text-sm font-semibold text-[#111111] dark:text-[#F5F5F5]">
            Nenhuma pendência ativa
          </h3>
          <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] max-w-md mx-auto">
            Todos os lançamentos estão classificados.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl divide-y divide-[#E5E5E0] dark:divide-[#222225]">
          {activeList.map((tx) => {
            const isEditing = selectedTxId === tx.id;
            const isResolved =
              tx.resolutionStatus === 'RESOLVED' || tx.resolutionStatus === 'MARKED_UNKNOWN';

            return (
              <div key={tx.id} className="p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-semibold text-[#111111] dark:text-[#F5F5F5]">
                      {tx.description}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6E73] dark:text-[#8E8E93]">
                      <span className="font-mono tabular-nums">{tx.date}</span>
                      <span aria-hidden="true">·</span>
                      <span>{tx.category || 'Categoria pendente'}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {state.accounts.find((a) => a.id === tx.accountId)?.name || 'Conta pendente'}
                      </span>
                      {tx.resolutionStatus === 'MARKED_UNKNOWN' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#111111] dark:text-[#F5F5F5]">
                            Marcado como Desconhecido
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-base font-semibold font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]">
                      {tx.type === 'INCOME' ? '+' : '-'}
                      {formatCurrency(tx.amountCents)}
                    </div>

                    {!isResolved && !isEditing && (
                      <button
                        type="button"
                        onClick={() => handleStartResolving(tx)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
                      >
                        Resolver
                      </button>
                    )}
                  </div>
                </div>

                {isEditing && (
                  <div className="mt-5 pt-5 border-t border-[#E5E5E0] dark:border-[#222225] space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                          Descrição
                        </label>
                        <input
                          type="text"
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs text-[#111111] dark:text-[#F5F5F5]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                          Categoria
                        </label>
                        <select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs text-[#111111] dark:text-[#F5F5F5]"
                        >
                          <option value="">Selecione...</option>
                          {standardCategories.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1">
                          Conta de Origem
                        </label>
                        <select
                          value={editAccountId}
                          onChange={(e) => setEditAccountId(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs text-[#111111] dark:text-[#F5F5F5]"
                        >
                          {state.accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} ({a.ownership})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => handleMarkUnknown(tx.id)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#F0F0EC] dark:bg-[#18181B] text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white text-xs font-medium cursor-pointer"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                        <span>Marcar como Desconhecido</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedTxId(null)}
                          className="px-3 py-2 rounded-lg text-[#6E6E73] hover:text-[#111111] dark:hover:text-white text-xs font-medium cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveResolution(tx.id)}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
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
