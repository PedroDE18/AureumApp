import React from 'react';
import {
  ChevronRight,
  ArrowRight,
} from 'lucide-react';
import { AppState } from '../../services/storage';
import {
  formatCurrency,
  calculateNetWorth,
  calculateCashFlow,
  calculatePortfolioAllocation,
} from '../../domain/financial';
import { TabType } from '../Navigation';
import { PaymentMethod } from '../../types';

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  PIX: 'PIX',
  CREDIT_CARD: 'Crédito',
  DEBIT_CARD: 'Débito',
  BOLETO: 'Boleto',
  TRANSFER: 'Transferência',
  CASH: 'Dinheiro',
  OTHER: 'Outro',
};

interface OverviewViewProps {
  state: AppState;
  onOpenQuickAdd: () => void;
  onNavigateTab: (tab: TabType) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  state,
  onOpenQuickAdd,
  onNavigateTab,
}) => {
  const netWorth = calculateNetWorth(
    state.accounts,
    state.transactions,
    state.investments,
    state.creditCards
  );
  const currentMonthPrefix = new Date().toISOString().slice(0, 7);
  const cashFlow = calculateCashFlow(state.transactions, `${currentMonthPrefix}-01`);
  const portfolio = calculatePortfolioAllocation(state.investments);

  const upcomingEvents = state.calendarEvents
    .filter((e) => e.status === 'EXPECTED')
    .slice(0, 4);

  const recentTransactions = [...state.transactions]
    .filter((t) => t.status !== 'VOIDED')
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);

  return (
    <div className="space-y-8 pb-24 md:pb-8 animate-swiss">
      {/* 1. Primary Stoic Anchor: Net Worth & Trio Breakdown (Flat, Hairline Separated, Zero Glow) */}
      <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 md:p-8 transition-colors">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div>
            <p className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93]">
              Posição Consolidada
            </p>
            <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums mt-2">
              {formatCurrency(netWorth.netWorthCents)}
            </h1>
            <div className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-3 flex items-center gap-2">
              <span>Patrimônio Líquido</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#166534] dark:text-[#4ADE80] font-medium">
                {portfolio.totalReturnPct >= 0 ? '+' : ''}
                {portfolio.totalReturnPct.toFixed(2).replace('.', ',')}% em carteira
              </span>
            </div>
          </div>

          {/* Hairline-divided breakdown (no nested card-within-card pills) */}
          <div className="grid grid-cols-3 gap-4 sm:gap-8 pt-5 lg:pt-0 border-t lg:border-t-0 lg:border-l border-[#E5E5E0] dark:border-[#222225] lg:pl-8">
            <button
              type="button"
              onClick={() => onNavigateTab('contas')}
              className="text-left group cursor-pointer"
            >
              <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
                Liquidez
              </span>
              <span className="text-sm sm:text-base font-semibold text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums block mt-1 group-hover:underline truncate">
                {formatCurrency(netWorth.liquidAssetsCents)}
              </span>
              <span className="text-[11px] text-[#98989D] dark:text-[#636366] block mt-0.5 truncate">
                Contas bancárias
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('investments')}
              className="text-left group cursor-pointer"
            >
              <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
                Custódia
              </span>
              <span className="text-sm sm:text-base font-semibold text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums block mt-1 group-hover:underline truncate">
                {formatCurrency(netWorth.investmentAssetsCents)}
              </span>
              <span className="text-[11px] text-[#98989D] dark:text-[#636366] block mt-0.5 truncate">
                Investimentos
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('contas')}
              className="text-left group cursor-pointer"
            >
              <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
                Passivos
              </span>
              <span className="text-sm sm:text-base font-semibold text-[#991B1B] dark:text-[#F87171] font-mono tabular-nums block mt-1 group-hover:underline truncate">
                {formatCurrency(netWorth.totalLiabilitiesCents)}
              </span>
              <span className="text-[11px] text-[#98989D] dark:text-[#636366] block mt-0.5 truncate">
                Faturas abertas
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* 2. Month-to-Date Cash Flow Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-5">
          <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
            Entradas do Mês
          </span>
          <div className="text-xl sm:text-2xl font-semibold text-[#166534] dark:text-[#4ADE80] font-mono tabular-nums mt-2">
            {formatCurrency(cashFlow.inflowCents)}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-5">
          <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
            Saídas do Mês
          </span>
          <div className="text-xl sm:text-2xl font-semibold text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums mt-2">
            {formatCurrency(cashFlow.outflowCents)}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-5">
          <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
            Saldo Líquido
          </span>
          <div
            className={`text-xl sm:text-2xl font-semibold font-mono tabular-nums mt-2 ${
              cashFlow.netCents >= 0
                ? 'text-[#111111] dark:text-[#F5F5F5]'
                : 'text-[#991B1B] dark:text-[#F87171]'
            }`}
          >
            {formatCurrency(cashFlow.netCents)}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-5">
          <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
            Taxa de Poupança
          </span>
          <div className="text-xl sm:text-2xl font-semibold text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums mt-2">
            {String(cashFlow.savingsRatePct).replace('.', ',')}%
          </div>
          <div className="w-full bg-[#EBEBE6] dark:bg-[#222225] h-1 rounded-full mt-3 overflow-hidden">
            <div
              className="bg-[#111111] dark:bg-[#F5F5F5] h-full rounded-full transition-all duration-300"
              style={{ width: `${Math.max(0, Math.min(100, cashFlow.savingsRatePct))}%` }}
            />
          </div>
        </div>
      </section>

      {/* 3. Two-Column Sober Lists: Upcoming Obligations & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming Calendar Obligations */}
        <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-[#E5E5E0] dark:border-[#222225]">
              <h2 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
                Próximos Compromissos
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('calendar')}
                className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white flex items-center gap-0.5 cursor-pointer"
              >
                <span>Calendário</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-[#E5E5E0] dark:divide-[#222225]">
              {upcomingEvents.length === 0 ? (
                <p className="py-8 text-xs text-[#6E6E73] dark:text-[#8E8E93] text-center">
                  Nenhum compromisso futuro pendente.
                </p>
              ) : (
                upcomingEvents.map((evt) => (
                  <div key={evt.id} className="flex items-center justify-between py-3.5 gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#111111] dark:text-[#F5F5F5] truncate">
                        {evt.title}
                      </div>
                      <div className="text-xs text-[#6E6E73] dark:text-[#8E8E93] flex items-center gap-1.5 mt-0.5 font-mono tabular-nums">
                        <span>{evt.date.split('-').reverse().join('/')}</span>
                        {evt.sourceOrPayee && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans truncate">{evt.sourceOrPayee}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      {evt.amountCents ? (
                        <span className="text-sm font-semibold text-[#111111] dark:text-[#F5F5F5] font-mono tabular-nums block">
                          {formatCurrency(evt.amountCents)}
                        </span>
                      ) : null}
                      <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                        {evt.isMedicalShift ? 'Plantão' : evt.type === 'CARD_DUE' ? 'Fatura' : 'Previsto'}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {state.googleSettings.isConnected && (
            <div className="mt-4 pt-3 border-t border-[#E5E5E0] dark:border-[#222225] flex items-center justify-between text-xs text-[#6E6E73] dark:text-[#8E8E93]">
              <span>Google Calendar conectado</span>
              <button
                type="button"
                onClick={() => onNavigateTab('settings')}
                className="text-[#111111] dark:text-[#F5F5F5] hover:underline cursor-pointer"
              >
                Gerenciar
              </button>
            </div>
          )}
        </section>

        {/* Recent Ledger Activity */}
        <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-[#E5E5E0] dark:border-[#222225]">
              <h2 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
                Lançamentos Recentes
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('activity')}
                className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white flex items-center gap-0.5 cursor-pointer"
              >
                <span>Extrato</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-[#E5E5E0] dark:divide-[#222225]">
              {recentTransactions.length === 0 ? (
                <p className="py-8 text-xs text-[#6E6E73] dark:text-[#8E8E93] text-center">
                  Nenhum lançamento registrado.
                </p>
              ) : (
                recentTransactions.map((tx) => {
                  const isPositive = tx.type === 'INCOME' || tx.type === 'REFUND' || tx.type === 'DIVIDEND';
                  const isTransfer = tx.type === 'TRANSFER';
                  return (
                    <div key={tx.id} className="flex items-center justify-between py-3.5 gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#111111] dark:text-[#F5F5F5] truncate">
                          {tx.description}
                        </div>
                        <div className="text-xs text-[#6E6E73] dark:text-[#8E8E93] flex items-center gap-1.5 mt-0.5">
                          <span className="truncate">{tx.category || 'Pendente'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{tx.date.split('-').reverse().join('/')}</span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span
                          className={`text-sm font-semibold font-mono tabular-nums block ${
                            isTransfer
                              ? 'text-[#6E6E73] dark:text-[#8E8E93]'
                              : isPositive
                              ? 'text-[#166534] dark:text-[#4ADE80]'
                              : 'text-[#111111] dark:text-[#F5F5F5]'
                          }`}
                        >
                          {isTransfer ? '' : isPositive ? '+' : '-'} {formatCurrency(tx.amountCents)}
                        </span>
                        <span className="text-[11px] text-[#98989D] dark:text-[#636366]">
                          {PAYMENT_METHOD_LABELS[tx.paymentMethod] ?? tx.paymentMethod}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#E5E5E0] dark:border-[#222225] flex items-center justify-between">
            <button
              type="button"
              onClick={() => onNavigateTab('fluxo')}
              className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white cursor-pointer"
            >
              Ver mapa de fluxo PJ & PF
            </button>
            <button
              type="button"
              onClick={onOpenQuickAdd}
              className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F5] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Registrar lançamento</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
