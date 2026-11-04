import React, { useState, useEffect } from 'react';
import { StorageService, AppState } from './services/storage';
import { Header } from './components/Header';
import { Navigation, TabType } from './components/Navigation';
import { OverviewView } from './components/overview/OverviewView';
import { ContasView } from './components/contas/ContasView';
import { FluxoView } from './components/fluxo/FluxoView';
import { ActivityView } from './components/activity/ActivityView';
import { CalendarView } from './components/calendar/CalendarView';
import { InvestmentsView } from './components/investments/InvestmentsView';
import { PlanningView } from './components/planning/PlanningView';
import { PendenciasView } from './components/pendencias/PendenciasView';
import { SettingsView } from './components/settings/SettingsView';
import { PerfilView } from './components/perfil/PerfilView';
import { QuickAddModal } from './components/QuickAddModal';
import {
  Transaction,
  ProfessionalReceivable,
  CalendarEvent,
  GoogleIntegrationSettings,
  ValuationSource,
  ThemeMode,
} from './types';
import { GoogleIntegrationsService, DetectedShiftEvent } from './services/googleIntegrations';
import { MarketDataService } from './services/marketData';

export default function App() {
  const [state, setState] = useState<AppState>(() => StorageService.load());
  const [currentTab, setCurrentTab] = useState<TabType>('overview');
  const [theme, setTheme] = useState<ThemeMode>(() => state.userProfile?.theme || 'dark');
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isRefreshingQuotes, setIsRefreshingQuotes] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);

  // Synchronize state changes to localStorage
  useEffect(() => {
    StorageService.save(state);
  }, [state]);

  // Synchronize theme to document root element
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const toggleTheme = () => {
    const nextTheme: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    setState((prev) => ({
      ...prev,
      userProfile: {
        ...prev.userProfile,
        theme: nextTheme,
      },
    }));
  };

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => {
      setNotification((curr) => (curr === msg ? null : curr));
    }, 4000);
  };

  // 1. Transaction creation (Single or Installments + Receivables)
  const handleSaveTransaction = (
    tx: Transaction,
    additional?: {
      receivable?: ProfessionalReceivable;
      calendarEvent?: CalendarEvent;
      installments?: Transaction[];
    }
  ) => {
    setState((prev) => {
      let newTransactions = [tx, ...prev.transactions];
      let newReceivables = [...prev.receivables];
      let newCalendarEvents = [...prev.calendarEvents];

      if (additional?.installments && additional.installments.length > 0) {
        newTransactions = [...additional.installments, ...prev.transactions];
      }

      if (additional?.receivable) {
        newReceivables = [additional.receivable, ...newReceivables];
      }

      if (additional?.calendarEvent) {
        newCalendarEvents = [additional.calendarEvent, ...newCalendarEvents];
      }

      return {
        ...prev,
        transactions: newTransactions,
        receivables: newReceivables,
        calendarEvents: newCalendarEvents,
      };
    });

    showNotification(
      tx.isIncomplete
        ? `Lançamento rápido salvo. Pendência adicionada à Central de Pendências.`
        : `Lançamento "${tx.description}" registrado com sucesso.`
    );
  };

  // 2. Voiding transaction (Audit-safe, never destructive)
  const handleVoidTransaction = (id: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => (t.id === id ? { ...t, status: 'VOIDED' } : t)),
    }));
    showNotification('Lançamento estornado com sucesso (histórico preservado).');
  };

  // 3. Resolve Pendency
  const handleResolvePendency = (
    transactionId: string,
    updates: {
      category?: string;
      accountId?: string;
      description?: string;
      markAsUnknown?: boolean;
    }
  ) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((tx) => {
        if (tx.id !== transactionId) return tx;
        return {
          ...tx,
          category: updates.category || tx.category,
          accountId: updates.accountId || tx.accountId,
          description: updates.description || tx.description,
          resolutionStatus: updates.markAsUnknown ? 'MARKED_UNKNOWN' : 'RESOLVED',
        };
      }),
    }));
    showNotification(
      updates.markAsUnknown
        ? 'Lançamento marcado como Desconhecido (pendência concluída).'
        : 'Pendência resolvida com sucesso.'
    );
  };

  // 4. Google Calendar Sincronização (Section 12.2)
  const handleSyncGoogleCalendar = async () => {
    setIsSyncing(true);
    try {
      const { events: updatedEvents, result } =
        await GoogleIntegrationsService.syncEventsToGoogleCalendar(
          state.calendarEvents,
          state.googleSettings
        );

      setState((prev) => ({
        ...prev,
        calendarEvents: updatedEvents,
        googleSettings: {
          ...prev.googleSettings,
          lastSyncTimestamp: result.lastSyncTimestamp,
          lastSyncError: null,
        },
      }));

      showNotification(`Sincronização Google concluída: ${result.syncedCount} eventos sincronizados.`);
    } catch (err: any) {
      setState((prev) => ({
        ...prev,
        googleSettings: {
          ...prev.googleSettings,
          lastSyncError: err.message || 'Falha na sincronização',
        },
      }));
      showNotification(`Erro de sincronização: ${err.message || err}`);
    } finally {
      setIsSyncing(false);
    }
  };

  // 5. Confirming detected shift from Google Calendar into official receivable (Section 12.2)
  const handleConfirmGoogleShift = (shift: DetectedShiftEvent) => {
    const { receivable, calendarEvent } = GoogleIntegrationsService.convertShiftToReceivable(shift);
    setState((prev) => ({
      ...prev,
      receivables: [receivable, ...prev.receivables],
      calendarEvents: [calendarEvent, ...prev.calendarEvents],
    }));
    showNotification(`Plantão confirmado: Recebível gerado para ${shift.hospitalOrClient}.`);
  };

  // 6. Reconciling completed shift into received money
  const handleReconcileShiftAsReceived = (event: CalendarEvent) => {
    const checkingAcc = state.accounts.find((a) => a.type === 'CHECKING') || state.accounts[0];
    const txId = `tx_reconciled_${Date.now()}`;
    const amount = event.amountCents || 180000;

    const incomeTx: Transaction = {
      id: txId,
      type: 'INCOME',
      amountCents: amount,
      currency: event.currency || 'BRL',
      date: new Date().toISOString().slice(0, 10),
      description: `${event.title} (Reconciliado)`,
      category: 'Plantões Médicos',
      accountId: checkingAcc.id,
      paymentMethod: 'TRANSFER',
      merchantOrSource: event.sourceOrPayee,
      status: 'POSTED',
      receivableId: event.aureumRecordRef,
    };

    setState((prev) => ({
      ...prev,
      transactions: [incomeTx, ...prev.transactions],
      calendarEvents: prev.calendarEvents.map((e) =>
        e.id === event.id ? { ...e, status: 'COMPLETED' } : e
      ),
      receivables: prev.receivables.map((r) =>
        r.id === event.aureumRecordRef
          ? { ...r, status: 'RECEIVED', receivedAmountCents: amount }
          : r
      ),
    }));

    showNotification(`Plantão reconciliado e valor depositado em ${checkingAcc.name}.`);
  };

  // 7. Update single asset valuation
  const handleUpdateAssetValuation = (
    assetId: string,
    newPriceCents: number,
    provenanceSource: ValuationSource
  ) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      investments: prev.investments.map((a) => {
        if (a.id !== assetId) return a;
        return {
          ...a,
          currentPriceCents: newPriceCents,
          lastValuationTimestamp: now,
          provenance: {
            ...a.provenance,
            source: provenanceSource,
            valuationTimestamp: now,
            retrievalTimestamp: now,
            isManual: provenanceSource === 'MANUAL',
            isStale: false,
          },
        };
      }),
    }));
    showNotification('Cotação atualizada com sucesso.');
  };

  // 8. Refresh all quotes from market data providers
  const handleRefreshAllQuotes = async () => {
    setIsRefreshingQuotes(true);
    let updatedCount = 0;
    try {
      const now = new Date().toISOString();
      const updatedInvestments = await Promise.all(
        state.investments.map(async (asset) => {
          try {
            const quote = await MarketDataService.getQuote(
              asset.ticker,
              state.googleSettings.marketData.preferredProvider
            );
            updatedCount++;
            return {
              ...asset,
              currentPriceCents: quote.priceCents,
              lastValuationTimestamp: now,
              provenance: {
                source: quote.provider,
                valuationTimestamp: quote.valuationTimestamp,
                retrievalTimestamp: quote.retrievalTimestamp,
                isStale: false,
                isManual: false,
                notes: quote.notes,
              },
            };
          } catch {
            return asset;
          }
        })
      );

      setState((prev) => ({
        ...prev,
        investments: updatedInvestments,
        googleSettings: {
          ...prev.googleSettings,
          marketData: {
            ...prev.googleSettings.marketData,
            lastRefreshTimestamp: now,
          },
        },
      }));

      showNotification(`Cotações atualizadas: ${updatedCount} ativos sincronizados.`);
    } catch (e: any) {
      showNotification(`Erro ao atualizar cotações: ${e.message || e}`);
    } finally {
      setIsRefreshingQuotes(false);
    }
  };

  // 9. Update Google settings
  const handleUpdateGoogleSettings = (newSettings: GoogleIntegrationSettings) => {
    setState((prev) => ({
      ...prev,
      googleSettings: newSettings,
    }));
    showNotification('Configurações de integração salvas.');
  };

  // 10. Reset / Clear data
  const handleResetData = () => {
    const defaultData = StorageService.resetToDefault();
    setState(defaultData);
    showNotification('Dados de demonstração restaurados.');
  };

  const handleClearData = () => {
    const emptyData = StorageService.clearAll();
    setState(emptyData);
    showNotification('Todos os registros foram apagados.');
  };

  // Pending count for incomplete records requiring triage
  const pendingCount = state.transactions.filter(
    (t) => t.isIncomplete && (t.resolutionStatus === 'UNRESOLVED' || !t.resolutionStatus)
  ).length;

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#050505] text-neutral-900 dark:text-[#F3F4F6] flex flex-col transition-colors duration-200">
      {/* Header */}
      <Header
        state={state}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenQuickAdd={() => setIsQuickAddOpen(true)}
        onNavigateTab={setCurrentTab}
        pendingCount={pendingCount}
      />

      {/* Main Container */}
      <div className="flex-1 flex w-full">
        {/* Desktop Sidebar & Mobile Bottom Navigation */}
        <Navigation
          currentTab={currentTab}
          onSelectTab={setCurrentTab}
          onOpenQuickAdd={() => setIsQuickAddOpen(true)}
          pendingCount={pendingCount}
        />

        {/* Dynamic Main View Content Area */}
        <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full">
          {currentTab === 'overview' && (
            <OverviewView
              state={state}
              onOpenQuickAdd={() => setIsQuickAddOpen(true)}
              onNavigateTab={setCurrentTab}
            />
          )}

          {currentTab === 'contas' && (
            <ContasView
              state={state}
              onOpenQuickAdd={() => setIsQuickAddOpen(true)}
            />
          )}

          {currentTab === 'fluxo' && (
            <FluxoView
              state={state}
            />
          )}

          {currentTab === 'activity' && (
            <ActivityView
              state={state}
              onVoidTransaction={handleVoidTransaction}
              onOpenQuickAdd={() => setIsQuickAddOpen(true)}
            />
          )}

          {currentTab === 'calendar' && (
            <CalendarView
              state={state}
              onSyncCalendar={handleSyncGoogleCalendar}
              onConfirmShift={handleConfirmGoogleShift}
              onReconcileShiftAsReceived={handleReconcileShiftAsReceived}
              isSyncing={isSyncing}
            />
          )}

          {currentTab === 'investments' && (
            <InvestmentsView
              state={state}
              onUpdateAssetValuation={handleUpdateAssetValuation}
              onRefreshAllQuotes={handleRefreshAllQuotes}
              isRefreshing={isRefreshingQuotes}
            />
          )}

          {currentTab === 'planning' && (
            <PlanningView
              state={state}
              onOpenQuickAdd={() => setIsQuickAddOpen(true)}
            />
          )}

          {currentTab === 'pendencias' && (
            <PendenciasView
              state={state}
              onResolvePendency={handleResolvePendency}
            />
          )}

          {currentTab === 'settings' && (
            <SettingsView
              state={state}
              onUpdateGoogleSettings={handleUpdateGoogleSettings}
              onSyncGoogleCalendar={handleSyncGoogleCalendar}
              onResetData={handleResetData}
              onClearData={handleClearData}
              isSyncing={isSyncing}
            />
          )}

          {currentTab === 'perfil' && (
            <PerfilView
              state={state}
              theme={theme}
              onToggleTheme={toggleTheme}
              onResetData={handleResetData}
              onClearData={handleClearData}
              showNotification={showNotification}
            />
          )}
        </main>
      </div>

      {/* Quick Add Floating Modal */}
      <QuickAddModal
        isOpen={isQuickAddOpen}
        onClose={() => setIsQuickAddOpen(false)}
        state={state}
        onSaveTransaction={handleSaveTransaction}
      />

      {/* Toast Notification */}
      {notification && (
        <div className="fixed bottom-20 md:bottom-6 right-4 md:right-8 z-50 bg-neutral-900 dark:bg-[#14171d] text-white text-xs sm:text-sm font-medium px-4 py-3 rounded-2xl border border-indigo-500/40 shadow-2xl flex items-center gap-2.5 animate-in slide-in-from-bottom-3 duration-200">
          <span className="w-2 h-2 rounded-full bg-indigo-400 animate-ping" />
          <span>{notification}</span>
        </div>
      )}
    </div>
  );
}
