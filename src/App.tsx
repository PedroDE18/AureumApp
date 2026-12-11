import React, { useState, useEffect, useRef, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { StorageService, AppState } from './services/storage';
import { auth, googleProvider } from './services/firebase';
import {
  createEncryptedVault,
  fetchEncryptedVault,
  rotateVaultPassphrase,
  saveEncryptedVault,
  unlockEncryptedVault,
} from './services/vaultService';
import {
  EncryptedVaultDocument,
  isAuthorizedOwnerEmail,
} from './domain/vaultCrypto';
import { Header, VaultSyncStatus } from './components/Header';
import { Navigation, TabType } from './components/Navigation';
import { OverviewView } from './components/overview/OverviewView';
import { ContasView } from './components/contas/ContasView';
import { FluxoView } from './components/fluxo/FluxoView';
import { ActivityView } from './components/activity/ActivityView';
import { CalendarView } from './components/calendar/CalendarView';
import { InvestmentsView, InlineAssetOverride } from './components/investments/InvestmentsView';
import { OperationSubmitPayload } from './components/investments/InvestmentOperationModal';
import { PlanningView } from './components/planning/PlanningView';
import { PendenciasView } from './components/pendencias/PendenciasView';
import { SettingsView } from './components/settings/SettingsView';
import { QuickAddModal } from './components/QuickAddModal';
import { VaultAuthGate, InitialDatasetChoice } from './components/auth/VaultAuthGate';
import {
  Transaction,
  ProfessionalReceivable,
  CalendarEvent,
  GoogleIntegrationSettings,
  ThemeMode,
  FinancialAccount,
  SavingsGoal,
  Budget,
  FixedPortfolioTicker,
  InvestmentEngineSettings,
  MonthlyDividendRecord,
  InvestmentSaleRecord,
} from './types';
import { GoogleIntegrationsService, DetectedShiftEvent } from './services/googleIntegrations';
import {
  fetchSelicBCB,
  fetchGoogleSheetsMarketCsv,
} from './services/marketDataService';
import {
  calcularProventoLiquido,
  OrdemSugerida,
} from './domain/investmentEngine';
import { formatCurrency } from './domain/financial';

const AUTO_LOCK_IDLE_MS = 30 * 60 * 1000; // 30 minutes of inactivity locks vault

type AuthGateState =
  | 'LOADING'
  | 'SIGNED_OUT'
  | 'UNAUTHORIZED'
  | 'SETUP_VAULT'
  | 'LOCKED_VAULT'
  | 'UNLOCKED';

export default function App() {
  // Non-sensitive UI theme preference (persisted separately from encrypted financial state)
  const [theme, setTheme] = useState<ThemeMode>(() => StorageService.loadTheme());

  // Firebase Auth & Zero-Trust Encrypted Vault state (CryptoKey strictly in memory!)
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [unauthorizedEmail, setUnauthorizedEmail] = useState<string | null>(null);
  const [gateState, setGateState] = useState<AuthGateState>('LOADING');
  const [vaultMeta, setVaultMeta] = useState<EncryptedVaultDocument | null>(null);
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Encrypted cloud sync state
  const [vaultSyncStatus, setVaultSyncStatus] = useState<VaultSyncStatus>('SYNCED');
  const [vaultSyncError, setVaultSyncError] = useState<string | null>(null);
  const lastSavedJsonRef = useRef<string>('');
  const vaultMetaRef = useRef<EncryptedVaultDocument | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const isSavingRef = useRef<boolean>(false);

  // Decrypted financial state (held strictly in RAM while unlocked)
  const [state, setState] = useState<AppState>(() => StorageService.buildEmptyPersonalState());
  const [currentTab, setCurrentTab] = useState<TabType>('overview');
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSyncingMarket, setIsSyncingMarket] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);

  useEffect(() => {
    vaultMetaRef.current = vaultMeta;
  }, [vaultMeta]);

  // Synchronize theme to document root element & local UI preference
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    StorageService.saveTheme(theme);
  }, [theme]);

  const showNotification = useCallback((msg: string) => {
    setNotification(msg);
    window.setTimeout(() => {
      setNotification((curr) => (curr === msg ? null : curr));
    }, 4000);
  }, []);

  // 1. Firebase Auth Readiness Gate (Single-Owner Verified Enforcement)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setAuthUser(null);
        setVaultKey(null);
        setVaultMeta(null);
        setState(StorageService.buildEmptyPersonalState());
        setGateState((prev) => (prev === 'UNAUTHORIZED' ? 'UNAUTHORIZED' : 'SIGNED_OUT'));
        return;
      }

      // Enforce single-owner verified email gate immediately on client as well as Firestore rules
      if (!user.emailVerified || !isAuthorizedOwnerEmail(user.email)) {
        const rejectedEmail = user.email;
        setUnauthorizedEmail(rejectedEmail);
        setAuthUser(null);
        setVaultKey(null);
        setVaultMeta(null);
        setGateState('UNAUTHORIZED');
        await signOut(auth).catch(() => {});
        return;
      }

      setAuthUser(user);
      setUnauthorizedEmail(null);
      setAuthError(null);
      setGateState('LOADING');

      try {
        const existingVault = await fetchEncryptedVault(user.uid);
        if (existingVault) {
          setVaultMeta(existingVault);
          setGateState('LOCKED_VAULT');
        } else {
          setVaultMeta(null);
          setGateState('SETUP_VAULT');
        }
      } catch (err: unknown) {
        setAuthError(
          err instanceof Error
            ? 'Não foi possível consultar seu cofre no Firestore. Verifique sua conexão e permissões.'
            : 'Erro ao consultar cofre.'
        );
        setGateState('SIGNED_OUT');
      }
    });

    return () => unsubscribe();
  }, []);

  // 2. Manual & Debounced Encrypted Cloud Save (Firestore Quota Efficient >= 1.2s debounce)
  const flushEncryptedSave = useCallback(
    async (targetState: AppState, silent = true) => {
      if (!authUser || !vaultKey || !vaultMetaRef.current || isSavingRef.current) return;
      const serialized = JSON.stringify(targetState);
      if (serialized === lastSavedJsonRef.current) return;

      isSavingRef.current = true;
      setVaultSyncStatus('SAVING');
      setVaultSyncError(null);

      try {
        const updatedMeta = await saveEncryptedVault(
          authUser,
          vaultKey,
          vaultMetaRef.current,
          targetState
        );
        vaultMetaRef.current = updatedMeta;
        setVaultMeta(updatedMeta);
        lastSavedJsonRef.current = serialized;
        setVaultSyncStatus('SYNCED');
        if (!silent) {
          showNotification('Cofre criptografado e salvo no Firebase.');
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Falha ao salvar cofre criptografado na nuvem.';
        setVaultSyncStatus('ERROR');
        setVaultSyncError(msg);
        if (!silent) {
          showNotification('Erro ao salvar na nuvem. Verifique Cofre & Ajustes.');
        }
      } finally {
        isSavingRef.current = false;
      }
    },
    [authUser, vaultKey, showNotification]
  );

  useEffect(() => {
    if (gateState !== 'UNLOCKED' || !authUser || !vaultKey) return;
    const serialized = JSON.stringify(state);
    if (serialized === lastSavedJsonRef.current) return;

    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      flushEncryptedSave(state, true);
    }, 1200);

    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [state, gateState, authUser, vaultKey, flushEncryptedSave]);

  // 3. Automatic Inactivity Lock (Clears CryptoKey & decrypted data from RAM after 30m idle)
  const handleLockVault = useCallback(() => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setVaultKey(null);
    setState(StorageService.buildEmptyPersonalState());
    lastSavedJsonRef.current = '';
    setAuthError(null);
    setGateState('LOCKED_VAULT');
  }, []);

  useEffect(() => {
    if (gateState !== 'UNLOCKED') return;

    let idleTimer = window.setTimeout(handleLockVault, AUTO_LOCK_IDLE_MS);
    const resetIdleTimer = () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(handleLockVault, AUTO_LOCK_IDLE_MS);
    };

    window.addEventListener('pointerdown', resetIdleTimer, { passive: true });
    window.addEventListener('keydown', resetIdleTimer, { passive: true });
    return () => {
      window.clearTimeout(idleTimer);
      window.removeEventListener('pointerdown', resetIdleTimer);
      window.removeEventListener('keydown', resetIdleTimer);
    };
  }, [gateState, handleLockVault]);

  // 4. Auth & Vault Actions
  const handleSignInWithGoogle = async () => {
    setAuthBusy(true);
    setAuthError(null);
    setUnauthorizedEmail(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Login cancelado antes da confirmação.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('O navegador bloqueou o popup do Google. Permita popups para entrar.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Falha na autenticação Google.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setVaultKey(null);
    setVaultMeta(null);
    setState(StorageService.buildEmptyPersonalState());
    lastSavedJsonRef.current = '';
    setAuthError(null);
    await signOut(auth);
    setGateState('SIGNED_OUT');
  };

  const handleCreateVault = async (passphrase: string, initialChoice: InitialDatasetChoice) => {
    if (!authUser) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      let initialState: AppState;
      if (initialChoice === 'LOCAL_MIGRATION') {
        initialState =
          StorageService.loadLegacyLocalPlaintext() || StorageService.buildEmptyPersonalState();
      } else if (initialChoice === 'DEMO') {
        initialState = StorageService.buildDemoState();
      } else {
        initialState = StorageService.buildEmptyPersonalState();
      }

      const session = await createEncryptedVault(authUser, passphrase, initialState);
      vaultMetaRef.current = session.vault;
      setVaultMeta(session.vault);
      setVaultKey(session.key);
      setState(session.state);
      lastSavedJsonRef.current = JSON.stringify(session.state);
      setVaultSyncStatus('SYNCED');
      setGateState('UNLOCKED');
      showNotification('Cofre criptografado criado e sincronizado com sucesso.');
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Falha ao criar cofre criptografado.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUnlockVault = async (passphrase: string) => {
    if (!authUser || !vaultMeta) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      const session = await unlockEncryptedVault(authUser, passphrase, vaultMeta);
      vaultMetaRef.current = session.vault;
      setVaultKey(session.key);
      setState(session.state);
      lastSavedJsonRef.current = JSON.stringify(session.state);
      setVaultSyncStatus('SYNCED');
      setGateState('UNLOCKED');
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error ? err.message : 'Chave incorreta. Nenhum dado foi exposto.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRotateVaultPassphrase = async (newPassphrase: string) => {
    if (!authUser || !vaultMetaRef.current) return;
    const rotated = await rotateVaultPassphrase(
      authUser,
      vaultMetaRef.current,
      state,
      newPassphrase
    );
    vaultMetaRef.current = rotated.vault;
    setVaultMeta(rotated.vault);
    setVaultKey(rotated.key);
    lastSavedJsonRef.current = JSON.stringify(state);
    setVaultSyncStatus('SYNCED');
    showNotification('Chave do cofre rotacionada e dados recriptografados na nuvem.');
  };

  const handleImportState = (imported: AppState) => {
    setState(imported);
    showNotification('Backup importado. Salvando versão criptografada na nuvem...');
  };

  const toggleTheme = () => {
    const nextTheme: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
  };

  // =========================================================================
  // FINANCIAL DOMAIN HANDLERS (Only reachable when Vault is UNLOCKED)
  // =========================================================================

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
        : `Lançamento "${tx.description}" registrado.`
    );
  };

  const handleVoidTransaction = (id: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => (t.id === id ? { ...t, status: 'VOIDED' } : t)),
    }));
    showNotification('Lançamento estornado (histórico preservado).');
  };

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
          status: tx.status === 'PENDING' ? 'POSTED' : tx.status,
        };
      }),
    }));
    showNotification(
      updates.markAsUnknown
        ? 'Lançamento marcado como Desconhecido (pendência concluída).'
        : 'Pendência resolvida.'
    );
  };

  const handleAddAccount = (account: FinancialAccount) => {
    setState((prev) => ({
      ...prev,
      accounts: [account, ...prev.accounts],
    }));
    showNotification(`Conta "${account.name}" adicionada.`);
  };

  const handleRemoveAccount = (accountId: string) => {
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.filter((a) => a.id !== accountId),
    }));
    showNotification('Conta bancária removida.');
  };

  const handleAddGoal = (goal: SavingsGoal) => {
    setState((prev) => ({
      ...prev,
      goals: [...prev.goals, goal],
    }));
    showNotification(`Meta "${goal.name}" criada.`);
  };

  const handleUpdateGoal = (goal: SavingsGoal) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => (g.id === goal.id ? goal : g)),
    }));
    showNotification(`Meta "${goal.name}" atualizada.`);
  };

  const handleDeleteGoal = (goalId: string) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== goalId),
    }));
    showNotification('Meta removida.');
  };

  const handleUpdateBudget = (budget: Budget) => {
    setState((prev) => ({
      ...prev,
      budgets: prev.budgets.map((b) => (b.id === budget.id ? budget : b)),
    }));
    showNotification(`Orçamento de "${budget.category}" atualizado.`);
  };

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
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setState((prev) => ({
        ...prev,
        googleSettings: {
          ...prev.googleSettings,
          lastSyncError: msg,
        },
      }));
      showNotification(`Erro de sincronização: ${msg}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleConfirmGoogleShift = (shift: DetectedShiftEvent) => {
    const { receivable, calendarEvent } = GoogleIntegrationsService.convertShiftToReceivable(shift);
    setState((prev) => ({
      ...prev,
      receivables: [receivable, ...prev.receivables],
      calendarEvents: [calendarEvent, ...prev.calendarEvents],
    }));
    showNotification(`Plantão confirmado: Recebível gerado para ${shift.hospitalOrClient}.`);
  };

  const handleReconcileShiftAsReceived = (event: CalendarEvent) => {
    const checkingAcc = state.accounts.find((a) => a.type === 'CHECKING') || state.accounts[0];
    if (!checkingAcc) {
      showNotification('Cadastre uma conta bancária antes de reconciliar o recebimento.');
      return;
    }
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

  const handleUpdateAssetInline = (
    ticker: FixedPortfolioTicker,
    updates: InlineAssetOverride
  ) => {
    const now = new Date().toISOString();
    const ym = now.slice(0, 7);
    const today = now.slice(0, 10);

    setState((prev) => {
      const updatedInvestments = prev.investments.map((asset) => {
        if (asset.ticker !== ticker) return asset;
        return {
          ...asset,
          currentPriceCents: updates.priceCents ?? asset.currentPriceCents,
          pvp: updates.pvp !== undefined ? updates.pvp : asset.pvp,
          lastDividendPerShareCents:
            updates.lastDividendPerShareCents !== undefined
              ? updates.lastDividendPerShareCents
              : asset.lastDividendPerShareCents,
          lastValuationTimestamp: now,
          provenance: {
            ...asset.provenance,
            source: updates.provenanceSource || 'MANUAL',
            valuationTimestamp: now,
            retrievalTimestamp: now,
            isManual: (updates.provenanceSource || 'MANUAL') === 'MANUAL',
            isStale: false,
          },
        };
      });

      let updatedDividends = prev.monthlyDividends;
      if (updates.lastDividendPerShareCents !== undefined) {
        const targetAsset = updatedInvestments.find((a) => a.ticker === ticker);
        const shares = targetAsset?.quantity ?? 0;
        const grossTotal = Math.round(updates.lastDividendPerShareCents * shares);
        const { grossCents, irWithheldCents, netCents } = calcularProventoLiquido(
          ticker,
          grossTotal
        );

        const filtered = prev.monthlyDividends.filter(
          (d) => !(d.ticker === ticker && d.monthYear === ym)
        );
        if (grossCents > 0) {
          filtered.push({
            id: `div_${ticker}_${ym}_${Date.now()}`,
            ticker,
            monthYear: ym,
            dataCom: targetAsset?.lastDividendDataCom || today,
            sharesAtDataCom: shares,
            grossPerShareCents: updates.lastDividendPerShareCents,
            grossTotalCents: grossCents,
            irWithheldCents,
            netTotalCents: netCents,
          });
        }
        updatedDividends = filtered;
      }

      return {
        ...prev,
        investments: updatedInvestments,
        monthlyDividends: updatedDividends,
        investmentEngine: {
          ...prev.investmentEngine,
          lastMarketSyncAt: now,
        },
      };
    });

    showNotification(`${ticker} atualizado.`);
  };

  const handleUpdateEngineSettings = (updates: Partial<InvestmentEngineSettings>) => {
    setState((prev) => ({
      ...prev,
      investmentEngine: {
        ...prev.investmentEngine,
        ...updates,
      },
    }));
  };

  const handleSyncMarketData = async (overrideCsvUrl?: string) => {
    setIsSyncingMarket(true);
    const now = new Date().toISOString();
    const ym = now.slice(0, 7);
    const warnings: string[] = [];

    try {
      const selicRes = await fetchSelicBCB(true);
      if (!selicRes.ok && selicRes.error) {
        warnings.push(selicRes.error);
      }

      const csvUrl = (overrideCsvUrl ?? state.investmentEngine.sheetsCsvUrl).trim();
      let sheetsRowsCount = 0;
      let parsedRows: Awaited<ReturnType<typeof fetchGoogleSheetsMarketCsv>>['rows'] = [];

      if (csvUrl) {
        const sheetsRes = await fetchGoogleSheetsMarketCsv(csvUrl);
        if (sheetsRes.ok) {
          parsedRows = sheetsRes.rows;
          sheetsRowsCount = parsedRows.length;
        } else if (sheetsRes.error) {
          warnings.push(sheetsRes.error);
        }
      } else {
        warnings.push(
          'Nenhuma URL CSV do Google Sheets configurada. Selic consultada no BCB; cotações salvas foram mantidas.'
        );
      }

      setState((prev) => {
        const rowMap = new Map(parsedRows.map((r) => [r.ticker, r]));

        const updatedInvestments = prev.investments.map((asset) => {
          const row = rowMap.get(asset.ticker as FixedPortfolioTicker);
          if (!row) return asset;
          return {
            ...asset,
            currentPriceCents: row.precoCents ?? asset.currentPriceCents,
            pvp: row.pvp !== null ? row.pvp : asset.pvp,
            lastDividendPerShareCents:
              row.ultimoDividendoCotaCents !== null
                ? row.ultimoDividendoCotaCents
                : asset.lastDividendPerShareCents,
            lastDividendDataCom: row.dataCom ?? asset.lastDividendDataCom,
            lastValuationTimestamp: now,
            provenance: {
              ...asset.provenance,
              source: 'GOOGLE_SHEETS' as const,
              valuationTimestamp: now,
              retrievalTimestamp: now,
              isManual: false,
              isStale: false,
              notes: 'Sincronizado via CSV publicado do Google Sheets (=GOOGLEFINANCE)',
            },
          };
        });

        let updatedDividends = [...prev.monthlyDividends];
        for (const row of parsedRows) {
          if (row.ultimoDividendoCotaCents !== null && row.ultimoDividendoCotaCents > 0) {
            const targetAsset = updatedInvestments.find((a) => a.ticker === row.ticker);
            const shares = targetAsset?.quantity ?? 0;
            const grossTotal = Math.round(row.ultimoDividendoCotaCents * shares);
            const { grossCents, irWithheldCents, netCents } = calcularProventoLiquido(
              row.ticker,
              grossTotal
            );
            updatedDividends = updatedDividends.filter(
              (d) => !(d.ticker === row.ticker && d.monthYear === ym)
            );
            if (grossCents > 0) {
              updatedDividends.push({
                id: `div_sheets_${row.ticker}_${ym}_${Date.now()}`,
                ticker: row.ticker,
                monthYear: ym,
                dataCom: row.dataCom || now.slice(0, 10),
                sharesAtDataCom: shares,
                grossPerShareCents: row.ultimoDividendoCotaCents,
                grossTotalCents: grossCents,
                irWithheldCents,
                netTotalCents: netCents,
              });
            }
          }
        }

        return {
          ...prev,
          investments: updatedInvestments,
          monthlyDividends: updatedDividends,
          investmentEngine: {
            ...prev.investmentEngine,
            selicAnnualPct:
              selicRes.ok && selicRes.ratePct
                ? selicRes.ratePct
                : prev.investmentEngine.selicAnnualPct,
            selicSource: selicRes.ok ? 'BCB' : prev.investmentEngine.selicSource,
            selicUpdatedAt:
              selicRes.ok && selicRes.fetchedAt
                ? selicRes.fetchedAt
                : prev.investmentEngine.selicUpdatedAt,
            sheetsCsvUrl: csvUrl,
            lastMarketSyncAt: now,
            lastMarketSyncError: warnings.length > 0 ? warnings.join(' ') : null,
          },
        };
      });

      if (selicRes.ok && sheetsRowsCount > 0) {
        showNotification(
          `Sincronizado: Selic ${selicRes.ratePct?.toFixed(2).replace('.', ',')}% (BCB) e ${sheetsRowsCount} ativos via Google Sheets.`
        );
      } else if (selicRes.ok) {
        showNotification(
          `Selic atualizada via BCB: ${selicRes.ratePct?.toFixed(2).replace('.', ',')}% a.a.`
        );
      } else if (sheetsRowsCount > 0) {
        showNotification(`${sheetsRowsCount} ativos sincronizados via Google Sheets.`);
      } else {
        showNotification('Sincronização parcial: últimos valores salvos preservados.');
      }
    } finally {
      setIsSyncingMarket(false);
    }
  };

  const handleRecordInvestmentOperation = (payload: OperationSubmitPayload) => {
    const now = new Date().toISOString();
    const ym = payload.date.slice(0, 7);
    const defaultPfAccount =
      state.accounts.find((a) => a.ownership === 'PF' && a.type !== 'CREDIT_CARD') ||
      state.accounts[0];

    setState((prev) => {
      let updatedInvestments = [...prev.investments];
      let updatedDividends = [...prev.monthlyDividends];
      let updatedSales = [...prev.investmentSales];
      let updatedTransactions = [...prev.transactions];

      if (payload.kind === 'BUY') {
        updatedInvestments = prev.investments.map((asset) => {
          if (asset.ticker !== payload.ticker) return asset;
          return {
            ...asset,
            quantity: asset.quantity + payload.quantity,
            costBasisCents: asset.costBasisCents + payload.totalCents,
            currentPriceCents: payload.unitPriceCents,
            lastValuationTimestamp: now,
          };
        });

        if (defaultPfAccount) {
          updatedTransactions = [
            {
              id: `tx_buy_${payload.ticker}_${Date.now()}`,
              type: 'INVESTMENT_CONTRIBUTION',
              amountCents: payload.totalCents,
              currency: 'BRL',
              date: payload.date,
              description: `Compra ${payload.quantity}× ${payload.ticker}`,
              category: 'Aportes',
              accountId: defaultPfAccount.id,
              paymentMethod: 'TRANSFER',
              status: 'POSTED',
              notes: payload.notes,
            },
            ...updatedTransactions,
          ];
        }
      } else if (payload.kind === 'RF_CONTRIBUTION') {
        updatedInvestments = prev.investments.map((asset) => {
          if (asset.ticker !== 'RF') return asset;
          return {
            ...asset,
            quantity: 1,
            currentPriceCents: asset.currentPriceCents + payload.totalCents,
            costBasisCents: asset.costBasisCents + payload.totalCents,
            lastValuationTimestamp: now,
          };
        });

        if (defaultPfAccount) {
          updatedTransactions = [
            {
              id: `tx_rf_${Date.now()}`,
              type: 'INVESTMENT_CONTRIBUTION',
              amountCents: payload.totalCents,
              currency: 'BRL',
              date: payload.date,
              description: 'Aporte Renda Fixa (Longo Prazo)',
              category: 'Aportes',
              accountId: defaultPfAccount.id,
              paymentMethod: 'TRANSFER',
              status: 'POSTED',
              notes: payload.notes,
            },
            ...updatedTransactions,
          ];
        }
      } else if (payload.kind === 'SELL') {
        updatedInvestments = prev.investments.map((asset) => {
          if (asset.ticker !== payload.ticker) return asset;
          const remainingQty = Math.max(0, asset.quantity - payload.quantity);
          const avgCostRatio = asset.quantity > 0 ? remainingQty / asset.quantity : 0;
          return {
            ...asset,
            quantity: remainingQty,
            costBasisCents: Math.round(asset.costBasisCents * avgCostRatio),
            currentPriceCents: payload.unitPriceCents,
            lastValuationTimestamp: now,
          };
        });

        const saleRecord: InvestmentSaleRecord = {
          id: `sale_${payload.ticker}_${Date.now()}`,
          ticker: payload.ticker,
          date: payload.date,
          quantity: payload.quantity,
          unitPriceCents: payload.unitPriceCents,
          totalCents: payload.totalCents,
          directToFunnel: payload.directToFunnel !== false,
          notes: payload.notes,
        };
        updatedSales = [saleRecord, ...updatedSales];

        if (defaultPfAccount) {
          updatedTransactions = [
            {
              id: `tx_sell_${payload.ticker}_${Date.now()}`,
              type: 'INVESTMENT_WITHDRAWAL',
              amountCents: payload.totalCents,
              currency: 'BRL',
              date: payload.date,
              description: `Venda ${payload.quantity}× ${payload.ticker}${
                saleRecord.directToFunnel ? ' (Remanejamento)' : ''
              }`,
              category: 'Resgates & Remanejamento',
              accountId: defaultPfAccount.id,
              paymentMethod: 'TRANSFER',
              status: 'POSTED',
              notes: payload.notes,
            },
            ...updatedTransactions,
          ];
        }
      } else if (payload.kind === 'DIVIDEND') {
        const { grossCents, irWithheldCents, netCents } = calcularProventoLiquido(
          payload.ticker,
          payload.totalCents
        );
        const divRecord: MonthlyDividendRecord = {
          id: `div_${payload.ticker}_${Date.now()}`,
          ticker: payload.ticker,
          monthYear: ym,
          dataCom: payload.date,
          sharesAtDataCom: payload.quantity,
          grossPerShareCents: payload.grossPerShareCents ?? 0,
          grossTotalCents: grossCents,
          irWithheldCents,
          netTotalCents: netCents,
        };
        updatedDividends = [divRecord, ...updatedDividends];

        updatedInvestments = prev.investments.map((asset) => {
          if (asset.ticker !== payload.ticker) return asset;
          return {
            ...asset,
            lastDividendPerShareCents:
              payload.grossPerShareCents ?? asset.lastDividendPerShareCents,
            lastDividendDataCom: payload.date,
          };
        });

        if (defaultPfAccount && netCents > 0) {
          updatedTransactions = [
            {
              id: `tx_div_${payload.ticker}_${Date.now()}`,
              type: 'DIVIDEND',
              amountCents: netCents,
              currency: 'BRL',
              date: payload.date,
              description: `Provento Líquido ${payload.ticker}${
                irWithheldCents > 0 ? ` (IR retido ${formatCurrency(irWithheldCents)})` : ''
              }`,
              category: 'Dividendos',
              accountId: defaultPfAccount.id,
              paymentMethod: 'TRANSFER',
              merchantOrSource: payload.ticker,
              status: 'POSTED',
              notes: payload.notes,
            },
            ...updatedTransactions,
          ];
        }
      }

      return {
        ...prev,
        investments: updatedInvestments,
        monthlyDividends: updatedDividends,
        investmentSales: updatedSales,
        transactions: updatedTransactions,
      };
    });

    const labels: Record<OperationSubmitPayload['kind'], string> = {
      BUY: `Compra de ${payload.quantity}× ${payload.ticker} registrada.`,
      SELL: `Venda de ${payload.quantity}× ${payload.ticker} registrada${
        payload.directToFunnel !== false ? ' e direcionada ao funil de aportes.' : '.'
      }`,
      RF_CONTRIBUTION: `Aporte de ${formatCurrency(payload.totalCents)} em Renda Fixa registrado.`,
      DIVIDEND: `Provento de ${payload.ticker} registrado no funil do mês.`,
    };
    showNotification(labels[payload.kind]);
  };

  const handleConfirmContributionPlan = (ordens: OrdemSugerida[], dateIso: string) => {
    if (ordens.length === 0) return;
    const now = new Date().toISOString();
    const defaultPfAccount =
      state.accounts.find((a) => a.ownership === 'PF' && a.type !== 'CREDIT_CARD') ||
      state.accounts[0];

    setState((prev) => {
      const updatedInvestments = prev.investments.map((asset) => {
        const matchingOrders = ordens.filter((o) => o.ticker === asset.ticker);
        if (matchingOrders.length === 0) return asset;

        if (asset.ticker === 'RF') {
          const totalAdded = matchingOrders.reduce((s, o) => s + o.valorEstimadoCents, 0);
          return {
            ...asset,
            quantity: 1,
            currentPriceCents: asset.currentPriceCents + totalAdded,
            costBasisCents: asset.costBasisCents + totalAdded,
            lastValuationTimestamp: now,
          };
        }

        const totalSharesAdded = matchingOrders.reduce((s, o) => s + o.cotasInteiras, 0);
        const totalCostAdded = matchingOrders.reduce((s, o) => s + o.valorEstimadoCents, 0);
        return {
          ...asset,
          quantity: asset.quantity + totalSharesAdded,
          costBasisCents: asset.costBasisCents + totalCostAdded,
          lastValuationTimestamp: now,
        };
      });

      const newLedgerTxs: Transaction[] = defaultPfAccount
        ? ordens.map((ordem, idx) => ({
            id: `tx_plano_${ordem.ticker}_${Date.now()}_${idx}`,
            type: 'INVESTMENT_CONTRIBUTION' as const,
            amountCents: ordem.valorEstimadoCents,
            currency: 'BRL' as const,
            date: dateIso,
            description: ordem.isExchangeTraded
              ? `Aporte Plano Mensal: ${ordem.cotasInteiras}× ${ordem.ticker}`
              : 'Aporte Plano Mensal: Renda Fixa (RF)',
            category: 'Aportes',
            accountId: defaultPfAccount.id,
            paymentMethod: 'TRANSFER' as const,
            status: 'POSTED' as const,
            notes: ordem.motivo,
          }))
        : [];

      const currentYm = dateIso.slice(0, 7);
      const updatedSales = prev.investmentSales.map((s) =>
        s.date.startsWith(currentYm) && s.directToFunnel
          ? {
              ...s,
              directToFunnel: false,
              notes: `${s.notes ? `${s.notes} · ` : ''}Aportado em ${dateIso}`,
            }
          : s
      );

      return {
        ...prev,
        investments: updatedInvestments,
        transactions: [...newLedgerTxs, ...prev.transactions],
        investmentSales: updatedSales,
      };
    });

    const summaryText = ordens
      .map((o) =>
        o.isExchangeTraded ? `${o.cotasInteiras}× ${o.ticker}` : `RF ${formatCurrency(o.valorEstimadoCents)}`
      )
      .join(' + ');
    showNotification(`Aporte confirmado e gravado na carteira: ${summaryText}.`);
  };

  const handleUpdateGoogleSettings = (newSettings: GoogleIntegrationSettings) => {
    setState((prev) => ({
      ...prev,
      googleSettings: newSettings,
    }));
    showNotification('Configurações de integração salvas.');
  };

  const handleResetData = () => {
    setState(StorageService.buildDemoState());
    showNotification('Dados de demonstração carregados no cofre.');
  };

  const handleClearData = () => {
    setState(StorageService.buildEmptyPersonalState());
    showNotification('Todos os registros foram zerados.');
  };

  // =========================================================================
  // AUTH & VAULT GATE RENDERING
  // =========================================================================
  if (gateState !== 'UNLOCKED') {
    return (
      <VaultAuthGate
        mode={gateState}
        userEmail={authUser?.email}
        unauthorizedEmail={unauthorizedEmail}
        vaultMeta={vaultMeta}
        hasLegacyLocalData={StorageService.hasLegacyLocalPlaintext()}
        isBusy={authBusy}
        errorMessage={authError}
        onSignInWithGoogle={handleSignInWithGoogle}
        onSignOut={handleSignOut}
        onCreateVault={handleCreateVault}
        onUnlockVault={handleUnlockVault}
      />
    );
  }

  const pendingCount = state.transactions.filter(
    (t) => t.isIncomplete && (t.resolutionStatus === 'UNRESOLVED' || !t.resolutionStatus)
  ).length;

  return (
    <div className="min-h-screen bg-[#F7F7F5] dark:bg-[#050505] text-[#111111] dark:text-[#F5F5F5] flex flex-col transition-colors duration-200">
      <Header
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenQuickAdd={() => setIsQuickAddOpen(true)}
        onNavigateTab={setCurrentTab}
        onLockVault={handleLockVault}
        vaultSyncStatus={vaultSyncStatus}
        pendingCount={pendingCount}
      />

      <div className="flex-1 flex w-full">
        <Navigation
          currentTab={currentTab}
          onSelectTab={setCurrentTab}
          onOpenQuickAdd={() => setIsQuickAddOpen(true)}
          pendingCount={pendingCount}
        />

        <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full min-w-0">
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
              onAddAccount={handleAddAccount}
              onRemoveAccount={handleRemoveAccount}
            />
          )}

          {currentTab === 'fluxo' && (
            <FluxoView state={state} onNavigateTab={setCurrentTab} />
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
              onUpdateAssetInline={handleUpdateAssetInline}
              onUpdateEngineSettings={handleUpdateEngineSettings}
              onSyncMarketData={handleSyncMarketData}
              onRecordOperation={handleRecordInvestmentOperation}
              onConfirmContributionPlan={handleConfirmContributionPlan}
              onNavigateTab={setCurrentTab}
              isSyncingMarket={isSyncingMarket}
            />
          )}

          {currentTab === 'planning' && (
            <PlanningView
              state={state}
              onOpenQuickAdd={() => setIsQuickAddOpen(true)}
              onAddGoal={handleAddGoal}
              onUpdateGoal={handleUpdateGoal}
              onDeleteGoal={handleDeleteGoal}
              onUpdateBudget={handleUpdateBudget}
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
              ownerEmail={authUser?.email || ''}
              vaultMeta={vaultMeta}
              vaultSyncStatus={vaultSyncStatus}
              vaultSyncError={vaultSyncError}
              onSaveVaultNow={() => flushEncryptedSave(state, false)}
              onLockVault={handleLockVault}
              onSignOut={handleSignOut}
              onRotateVaultPassphrase={handleRotateVaultPassphrase}
              onImportState={handleImportState}
              onUpdateGoogleSettings={handleUpdateGoogleSettings}
              onSyncGoogleCalendar={handleSyncGoogleCalendar}
              onResetData={handleResetData}
              onClearData={handleClearData}
              showNotification={showNotification}
              isSyncing={isSyncing}
            />
          )}
        </main>
      </div>

      <QuickAddModal
        isOpen={isQuickAddOpen}
        onClose={() => setIsQuickAddOpen(false)}
        state={state}
        onSaveTransaction={handleSaveTransaction}
      />

      {notification && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-4 md:right-8 z-50 bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs sm:text-sm font-medium px-4 py-3 rounded-lg border border-[#27272A] dark:border-[#D4D4CE] shadow-xl max-w-md"
        >
          <span>{notification}</span>
        </div>
      )}
    </div>
  );
}
