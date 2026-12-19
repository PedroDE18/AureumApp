import React, { useState, useEffect, useRef, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { StorageService, AppState } from './services/storage';
import { auth, googleProvider } from './services/firebase';
import {
  createEncryptedVault,
  decryptRemoteVault,
  fetchEncryptedVault,
  mergeVaultStates,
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
import { SettingsView, SettingsSubTab } from './components/settings/SettingsView';
import { QuickAddModal } from './components/QuickAddModal';
import { QuickFeedbackModal } from './components/feedback/FeedbackBacklogView';
import { VaultAuthGate, InitialDatasetChoice } from './components/auth/VaultAuthGate';
import {
  Transaction,
  ProfessionalReceivable,
  CalendarEvent,
  GoogleIntegrationSettings,
  ThemeMode,
  FinancialAccount,
  CreditCard,
  SavingsGoal,
  Budget,
  FixedPortfolioTicker,
  InvestmentEngineSettings,
  MonthlyDividendRecord,
  InvestmentSaleRecord,
  FrictionFeedbackItem,
} from './types';
import { GoogleIntegrationsService, DetectedShiftEvent } from './services/googleIntegrations';
import {
  fetchSelicBCB,
  fetchGoogleSheetsMarketCsv,
  parseMarketCsv,
  ParsedMarketRow,
} from './services/marketDataService';
import {
  calcularProventoLiquido,
  OrdemSugerida,
} from './domain/investmentEngine';
import {
  calculateAccountBalances,
  calculateCardStatementBreakdown,
  formatCurrency,
  generateInstallmentSchedule,
  getDefaultAccount,
  getEffectiveStatementMonth,
  getStatementMonthForDate,
} from './domain/financial';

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
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('VAULT');
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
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

  // 2. Manual & Debounced Encrypted Cloud Save with automatic conflict merge (phone <-> web)
  const flushEncryptedSave = useCallback(
    async (targetState: AppState, silent = true) => {
      if (!authUser || !vaultKey || !vaultMetaRef.current || isSavingRef.current) return;
      const serialized = JSON.stringify(targetState);
      const hasLocalChanges = serialized !== lastSavedJsonRef.current;

      // On manual sync with no local unsaved changes, actively pull from Firestore!
      if (!hasLocalChanges) {
        if (silent) return;
        isSavingRef.current = true;
        setVaultSyncStatus('SAVING');
        setVaultSyncError(null);
        try {
          const remoteMeta = await fetchEncryptedVault(authUser.uid);
          if (remoteMeta && remoteMeta.revision > vaultMetaRef.current.revision) {
            const remoteState = await decryptRemoteVault(authUser, vaultKey, remoteMeta);
            vaultMetaRef.current = remoteMeta;
            setVaultMeta(remoteMeta);
            lastSavedJsonRef.current = JSON.stringify(remoteState);
            setState(remoteState);
            setVaultSyncStatus('SYNCED');
            showNotification(`Dados atualizados da nuvem (rev. ${remoteMeta.revision}).`);
          } else {
            setVaultSyncStatus('SYNCED');
            showNotification('Cofre já está sincronizado com a nuvem.');
          }
        } catch (err: unknown) {
          const msg =
            err instanceof Error ? err.message : 'Falha ao verificar atualizações na nuvem.';
          setVaultSyncStatus('ERROR');
          setVaultSyncError(msg);
          showNotification('Erro ao sincronizar com a nuvem.');
        } finally {
          isSavingRef.current = false;
        }
        return;
      }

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
          showNotification(`Cofre criptografado e salvo na nuvem (rev. ${updatedMeta.revision}).`);
        }
      } catch (err: unknown) {
        // Attempt automatic non-destructive merge if another device bumped the revision
        try {
          const remoteMeta = await fetchEncryptedVault(authUser.uid);
          if (remoteMeta && remoteMeta.revision > vaultMetaRef.current.revision) {
            const remoteState = await decryptRemoteVault(authUser, vaultKey, remoteMeta);
            const mergedState = mergeVaultStates(remoteState, targetState);
            const mergedMeta = await saveEncryptedVault(
              authUser,
              vaultKey,
              remoteMeta,
              mergedState
            );
            vaultMetaRef.current = mergedMeta;
            setVaultMeta(mergedMeta);
            lastSavedJsonRef.current = JSON.stringify(mergedState);
            setState(mergedState);
            setVaultSyncStatus('SYNCED');
            showNotification(
              `Alterações mescladas com a nuvem sem perda de dados (rev. ${mergedMeta.revision}).`
            );
            return;
          }
        } catch {
          // Fall through to report the original save error cleanly
        }

        const msg =
          err instanceof Error ? err.message : 'Falha ao salvar cofre criptografado na nuvem.';
        setVaultSyncStatus('ERROR');
        setVaultSyncError(msg);
        if (!silent) {
          showNotification(`Erro ao salvar na nuvem: ${msg}`);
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

  const handleUpdateTransaction = (updated: Transaction) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => (t.id === updated.id ? updated : t)),
    }));
    showNotification(`Lançamento "${updated.description}" atualizado.`);
  };

  const handleBulkImportTransactions = (incoming: Transaction[]) => {
    if (incoming.length === 0) return;
    let added = 0;
    let skipped = 0;
    setState((prev) => {
      const existingKeys = new Set(
        prev.transactions
          .filter((t) => t.status !== 'VOIDED')
          .map((t) => `${t.date}|${t.description.toLowerCase().trim()}|${t.amountCents}|${t.creditCardId || ''}`)
      );
      const uniqueNew: Transaction[] = [];
      for (const tx of incoming) {
        const key = `${tx.date}|${tx.description.toLowerCase().trim()}|${tx.amountCents}|${tx.creditCardId || ''}`;
        if (existingKeys.has(key)) {
          skipped += 1;
          continue;
        }
        existingKeys.add(key);
        uniqueNew.push(tx);
      }
      added = uniqueNew.length;
      if (added === 0) return prev;
      return {
        ...prev,
        transactions: [...uniqueNew, ...prev.transactions],
      };
    });
    showNotification(
      added > 0
        ? `${added} lançamentos importados${skipped > 0 ? ` (${skipped} duplicados ignorados)` : ''}.`
        : `Nenhum lançamento novo (${skipped} já existiam).`
    );
  };

  const handleAssignUnassignedCardExpenses = (targetCardId: string) => {
    const targetCard = state.creditCards.find((c) => c.id === targetCardId);
    if (!targetCard) return;

    let count = 0;
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => {
        const isCardExp =
          t.status !== 'VOIDED' &&
          !t.creditCardId &&
          (t.type === 'CARD_PURCHASE' || (t.type === 'EXPENSE' && t.paymentMethod === 'CREDIT_CARD'));
        if (!isCardExp) return t;
        // Prefer matching account when the unassigned tx is already linked to a specific account
        if (t.accountId && targetCard.linkedAccountId && t.accountId !== targetCard.linkedAccountId) {
          return t;
        }
        count += 1;
        return {
          ...t,
          creditCardId: targetCard.id,
          accountId: targetCard.linkedAccountId || t.accountId,
        };
      }),
    }));

    showNotification(
      count > 0
        ? `${count} lançamentos vinculados ao cartão "${targetCard.name}".`
        : `Nenhum lançamento sem cartão corresponde à conta vinculada a "${targetCard.name}".`
    );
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

  const handleAddAccount = (account: FinancialAccount, linkedCard?: CreditCard) => {
    setState((prev) => {
      const existingBankCount = prev.accounts.filter((a) => a.type !== 'CREDIT_CARD').length;
      const shouldBeDefault = account.isDefault || existingBankCount === 0;
      const normalizedExisting = shouldBeDefault
        ? prev.accounts.map((a) => ({ ...a, isDefault: false }))
        : prev.accounts;
      const newAcc: FinancialAccount = { ...account, isDefault: shouldBeDefault };

      return {
        ...prev,
        accounts: [newAcc, ...normalizedExisting],
        creditCards: linkedCard ? [linkedCard, ...prev.creditCards] : prev.creditCards,
      };
    });
    showNotification(
      linkedCard
        ? `Conta "${account.name}" e cartão "${linkedCard.name}" adicionados.`
        : `Conta "${account.name}" adicionada.`
    );
  };

  const handleRemoveAccount = (accountId: string) => {
    setState((prev) => {
      const removedWasDefault = prev.accounts.find((a) => a.id === accountId)?.isDefault;
      const remaining = prev.accounts.filter((a) => a.id !== accountId);
      if (removedWasDefault) {
        const firstBankIdx = remaining.findIndex((a) => a.type !== 'CREDIT_CARD');
        if (firstBankIdx >= 0) {
          remaining[firstBankIdx] = { ...remaining[firstBankIdx], isDefault: true };
        }
      }
      return {
        ...prev,
        accounts: remaining,
      };
    });
    showNotification('Conta bancária removida.');
  };

  const handleSetDefaultAccount = (accountId: string) => {
    const target = state.accounts.find((a) => a.id === accountId);
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => ({
        ...a,
        isDefault: a.id === accountId,
      })),
    }));
    showNotification(
      target ? `"${target.name}" definida como conta padrão.` : 'Conta padrão atualizada.'
    );
  };

  const handleAddCreditCard = (card: CreditCard) => {
    setState((prev) => ({
      ...prev,
      creditCards: [card, ...prev.creditCards],
    }));
    showNotification(
      `Cartão "${card.name}" associado (fecha dia ${card.closingDay}, vence dia ${card.dueDay}).`
    );
  };

  const handleRemoveCreditCard = (cardId: string) => {
    setState((prev) => ({
      ...prev,
      creditCards: prev.creditCards.filter((c) => c.id !== cardId),
    }));
    showNotification('Cartão de crédito removido.');
  };

  const handleUpdateAccount = (updated: FinancialAccount) => {
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => (a.id === updated.id ? updated : a)),
    }));
    showNotification(`Conta "${updated.name}" atualizada.`);
  };

  const handleUpdateCreditCard = (updated: CreditCard) => {
    setState((prev) => ({
      ...prev,
      creditCards: prev.creditCards.map((c) => (c.id === updated.id ? updated : c)),
      // Always refresh automatic billingMonth on non-installment card purchases
      transactions: prev.transactions.map((t) => {
        if (
          t.status === 'VOIDED' ||
          t.creditCardId !== updated.id ||
          t.installmentId ||
          t.billingMonthManual ||
          t.type === 'CARD_PAYMENT'
        ) {
          return t;
        }
        return {
          ...t,
          billingMonth: getStatementMonthForDate(t.date, updated),
        };
      }),
    }));
    showNotification(`Cartão "${updated.name}" atualizado.`);
  };

  const handlePayCreditCardBill = (
    card: CreditCard,
    amountCents: number,
    payingAccountId: string,
    dateIso: string,
    billingMonth?: string
  ) => {
    const resolvedMonth = billingMonth || dateIso.slice(0, 7);
    const legacyCardAcc = state.accounts.find(
      (a) =>
        a.type === 'CREDIT_CARD' &&
        (a.name.toLowerCase() === card.name.toLowerCase() ||
          a.institution.toLowerCase() === card.institution.toLowerCase())
    );

    const paymentTx: Transaction = {
      id: `tx_cc_pay_${Date.now()}`,
      type: 'CARD_PAYMENT',
      amountCents,
      currency: card.currency || 'BRL',
      date: dateIso,
      billingMonth: resolvedMonth,
      description: `Pagamento Fatura ${resolvedMonth} · ${card.name}`,
      category: 'Pagamento de Fatura',
      accountId: payingAccountId,
      targetAccountId: legacyCardAcc?.id,
      creditCardId: card.id,
      paymentMethod: 'TRANSFER',
      merchantOrSource: card.institution,
      status: 'POSTED',
    };

    setState((prev) => ({
      ...prev,
      transactions: [paymentTx, ...prev.transactions],
    }));

    showNotification(
      `Fatura ${resolvedMonth} de ${card.name} paga (${formatCurrency(amountCents)}).`
    );
  };

  const handleReconcileAccountBalance = (accountId: string, targetBalanceCents: number) => {
    setState((prev) => {
      const account = prev.accounts.find((a) => a.id === accountId);
      if (!account) return prev;
      const balances = calculateAccountBalances(prev.accounts, prev.transactions);
      const current = balances[accountId] ?? account.initialBalanceCents;
      const delta = targetBalanceCents - current;
      if (delta === 0) return prev;
      return {
        ...prev,
        accounts: prev.accounts.map((a) =>
          a.id === accountId
            ? { ...a, initialBalanceCents: a.initialBalanceCents + delta }
            : a
        ),
      };
    });
    showNotification(`Saldo conciliado para ${formatCurrency(targetBalanceCents)}.`);
  };

  const handleReconcileCardStatement = (
    card: CreditCard,
    targetBillCents: number,
    referenceMonth: string
  ) => {
    setState((prev) => {
      // 1. Mark every statement strictly before referenceMonth as PAID (no cash debit)
      const nextStatuses: Record<string, { status: 'OPEN' | 'CLOSED' | 'PAID' | 'INSTALLMENT'; note?: string }> = {
        ...(card.statementStatuses || {}),
      };
      for (const t of prev.transactions) {
        if (t.status === 'VOIDED' || t.creditCardId !== card.id) continue;
        const m = getEffectiveStatementMonth(t, card);
        if (m < referenceMonth && nextStatuses[m]?.status !== 'INSTALLMENT') {
          nextStatuses[m] = { status: 'PAID', note: nextStatuses[m]?.note };
        }
      }

      // 2. Compute current open bill for referenceMonth after marking older months PAID
      const tempCard: CreditCard = { ...card, statementStatuses: nextStatuses };
      const breakdown = calculateCardStatementBreakdown(tempCard, prev.transactions, referenceMonth);
      const delta = targetBillCents - breakdown.currentBillCents;

      const updatedCards = prev.creditCards.map((c) => (c.id === card.id ? tempCard : c));
      if (delta === 0) {
        return { ...prev, creditCards: updatedCards };
      }

      const adjTx: Transaction = {
        id: `tx_cc_adj_${Date.now()}`,
        type: delta > 0 ? 'EXPENSE' : 'REFUND',
        amountCents: Math.abs(delta),
        currency: card.currency || 'BRL',
        date: `${referenceMonth}-01`,
        billingMonth: referenceMonth,
        billingMonthManual: true,
        description: `Ajuste de Conciliação · ${card.name} (${referenceMonth})`,
        category: 'Outros',
        accountId: card.linkedAccountId,
        creditCardId: card.id,
        paymentMethod: 'CREDIT_CARD',
        merchantOrSource: card.institution,
        status: 'POSTED',
      };

      return {
        ...prev,
        creditCards: updatedCards,
        transactions: [adjTx, ...prev.transactions],
      };
    });

    showNotification(
      `Fatura ${referenceMonth} de ${card.name} conciliada em ${formatCurrency(targetBillCents)} (faturas anteriores marcadas como pagas).`
    );
  };

  const handleInstallmentCardBill = (
    card: CreditCard,
    amountCents: number,
    installmentCount: number,
    monthlyInterestRatePct: number,
    billingMonth: string
  ) => {
    const baseId = `tx_cc_instbill_${Date.now()}`;
    const billingStartDate = `${billingMonth}-01`;

    // Start installments IN the current billingMonth (1st installment included in current bill)
    const schedule = generateInstallmentSchedule(
      amountCents,
      installmentCount,
      billingStartDate,
      card,
      monthlyInterestRatePct,
      billingMonth
    );

    const installmentTxs: Transaction[] = schedule.map((item) => ({
      id: `${baseId}_${item.installmentNumber}`,
      type: 'CARD_PURCHASE',
      amountCents: item.amountCents,
      currency: card.currency || 'BRL',
      date: item.date,
      billingMonth: item.billingMonth,
      interestRateMonthlyPct: monthlyInterestRatePct > 0 ? monthlyInterestRatePct : undefined,
      description: `Parcelamento Fatura ${billingMonth} · ${card.name} (${item.installmentNumber}/${installmentCount})`,
      category: 'Parcelamento de Fatura',
      accountId: card.linkedAccountId,
      creditCardId: card.id,
      paymentMethod: 'CREDIT_CARD',
      merchantOrSource: card.institution,
      installmentId: baseId,
      installmentNumber: item.installmentNumber,
      totalInstallments: installmentCount,
      status: 'POSTED',
    }));

    const totalNew = schedule.reduce((acc, s) => acc + s.amountCents, 0);
    const installmentNote = `Parcelada em ${installmentCount}x de ${formatCurrency(schedule[0]?.amountCents || 0)}${monthlyInterestRatePct > 0 ? ` (${monthlyInterestRatePct}% a.m.)` : ''} · Total ${formatCurrency(totalNew)}`;

    // Mark original statement as INSTALLMENT WITHOUT debiting checking account cash!
    setState((prev) => ({
      ...prev,
      transactions: [...installmentTxs, ...prev.transactions],
      creditCards: prev.creditCards.map((c) =>
        c.id === card.id
          ? {
              ...c,
              statementStatuses: {
                ...(c.statementStatuses || {}),
                [billingMonth]: {
                  status: 'INSTALLMENT',
                  note: installmentNote,
                },
              },
            }
          : c
      ),
    }));

    showNotification(
      `Fatura ${billingMonth} parcelada em ${installmentCount}x (1ª parcela incluída em ${billingMonth}, sem debitar da conta).`
    );
  };

  const handleTransferToGoal = (
    goalId: string,
    accountId: string,
    amountCents: number,
    dateIso: string
  ) => {
    const goal = state.goals.find((g) => g.id === goalId);
    if (!goal || amountCents <= 0 || !accountId) return;

    const tx: Transaction = {
      id: `tx_goal_${Date.now()}`,
      type: 'TRANSFER',
      amountCents,
      currency: 'BRL',
      date: dateIso,
      description: `Aporte na meta · ${goal.name}`,
      category: 'Metas & Cofrinhos',
      accountId,
      paymentMethod: 'TRANSFER',
      status: 'POSTED',
    };

    setState((prev) => ({
      ...prev,
      transactions: [tx, ...prev.transactions],
      goals: prev.goals.map((g) =>
        g.id === goalId
          ? {
              ...g,
              currentCents: g.currentCents + amountCents,
              lastUpdatedAt: new Date().toISOString(),
            }
          : g
      ),
    }));

    showNotification(`Transferido ${formatCurrency(amountCents)} para "${goal.name}".`);
  };

  const handleAddCalendarEvent = (event: CalendarEvent) => {
    setState((prev) => ({
      ...prev,
      calendarEvents: [event, ...prev.calendarEvents],
    }));
    showNotification(`Evento "${event.title}" adicionado ao calendário.`);
  };

  const handleUpdateCalendarEvent = (event: CalendarEvent) => {
    setState((prev) => ({
      ...prev,
      calendarEvents: prev.calendarEvents.map((e) => (e.id === event.id ? event : e)),
    }));
    showNotification(`Evento "${event.title}" atualizado.`);
  };

  const handleDeleteCalendarEvent = (eventId: string) => {
    setState((prev) => ({
      ...prev,
      calendarEvents: prev.calendarEvents.filter((e) => e.id !== eventId),
    }));
    showNotification('Evento removido do calendário.');
  };

  const handleAddFeedbackItem = (item: FrictionFeedbackItem) => {
    setState((prev) => ({
      ...prev,
      feedbackItems: [item, ...(prev.feedbackItems || [])],
    }));
    showNotification('Atrito/melhoria salvo no backlog do cofre.');
  };

  const handleUpdateFeedbackItem = (item: FrictionFeedbackItem) => {
    setState((prev) => ({
      ...prev,
      feedbackItems: (prev.feedbackItems || []).map((f) => (f.id === item.id ? item : f)),
    }));
  };

  const handleDeleteFeedbackItem = (itemId: string) => {
    setState((prev) => ({
      ...prev,
      feedbackItems: (prev.feedbackItems || []).filter((f) => f.id !== itemId),
    }));
    showNotification('Registro removido do backlog.');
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

  const handleAddBudget = (budget: Budget) => {
    setState((prev) => ({
      ...prev,
      budgets: [budget, ...prev.budgets.filter((b) => b.category !== budget.category)],
    }));
    showNotification(`Orçamento de "${budget.category}" criado.`);
  };

  const handleDeleteBudget = (budgetId: string) => {
    setState((prev) => ({
      ...prev,
      budgets: prev.budgets.filter((b) => b.id !== budgetId),
    }));
    showNotification('Orçamento removido.');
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
    const checkingAcc = getDefaultAccount(state.accounts) || state.accounts[0];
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

  const applyMarketRowsToState = useCallback(
    (
      prev: AppState,
      parsedRows: ParsedMarketRow[],
      now: string,
      ym: string,
      notesLabel: string
    ): { investments: AppState['investments']; monthlyDividends: AppState['monthlyDividends'] } => {
      const rowMap = new Map(parsedRows.map((r) => [r.ticker, r]));

      const updatedInvestments = prev.investments.map((asset) => {
        const row = rowMap.get(asset.ticker as FixedPortfolioTicker);
        if (!row) return asset;

        const nextDividendPerShareCents =
          row.ultimoDividendoCotaCents !== null &&
          (row.ultimoDividendoCotaCents > 0 || asset.ticker === 'WRLD11')
            ? row.ultimoDividendoCotaCents
            : asset.lastDividendPerShareCents;

        return {
          ...asset,
          currentPriceCents: row.precoCents ?? asset.currentPriceCents,
          pvp: row.pvp !== null ? row.pvp : asset.pvp,
          lastDividendPerShareCents: nextDividendPerShareCents,
          lastDividendDataCom: row.dataCom ?? asset.lastDividendDataCom,
          lastValuationTimestamp: now,
          provenance: {
            ...asset.provenance,
            source: 'GOOGLE_SHEETS' as const,
            valuationTimestamp: now,
            retrievalTimestamp: now,
            isManual: false,
            isStale: false,
            notes: notesLabel,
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

      return { investments: updatedInvestments, monthlyDividends: updatedDividends };
    },
    []
  );

  const handleImportMarketCsvText = (csvText: string): { ok: boolean; message: string } => {
    const now = new Date().toISOString();
    const ym = now.slice(0, 7);
    const { rows, warnings } = parseMarketCsv(csvText);

    if (rows.length === 0) {
      const errorMsg =
        warnings[0] ||
        'Nenhum dos 5 tickers fixos (WRLD11, DIVD11, MXRF11, BTLG11, SNEL11) com valores válidos foi encontrado no CSV.';
      setState((prev) => ({
        ...prev,
        investmentEngine: {
          ...prev.investmentEngine,
          lastMarketSyncError: errorMsg,
        },
      }));
      showNotification(errorMsg);
      return { ok: false, message: errorMsg };
    }

    setState((prev) => {
      const { investments, monthlyDividends } = applyMarketRowsToState(
        prev,
        rows,
        now,
        ym,
        'Importado diretamente via CSV do Google Sheets'
      );
      return {
        ...prev,
        investments,
        monthlyDividends,
        investmentEngine: {
          ...prev.investmentEngine,
          lastMarketSyncAt: now,
          lastMarketSyncError: warnings.length > 0 ? warnings.join(' ') : null,
        },
      };
    });

    const tickersList = rows.map((r) => r.ticker).join(', ');
    const summaryMsg =
      warnings.length > 0
        ? `${rows.length} ativos atualizados (${tickersList}). Aviso: ${warnings[0]}`
        : `${rows.length} ativos atualizados via CSV (${tickersList}).`;
    showNotification(summaryMsg);
    return { ok: true, message: summaryMsg };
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
      let parsedRows: ParsedMarketRow[] = [];

      if (csvUrl) {
        const sheetsRes = await fetchGoogleSheetsMarketCsv(csvUrl);
        if (sheetsRes.ok) {
          parsedRows = sheetsRes.rows;
          sheetsRowsCount = parsedRows.length;
          if (sheetsRes.warnings && sheetsRes.warnings.length > 0) {
            warnings.push(...sheetsRes.warnings);
          }
        } else if (sheetsRes.error) {
          warnings.push(sheetsRes.error);
        }
      } else {
        warnings.push(
          'Nenhuma URL CSV do Google Sheets configurada. Selic consultada no BCB; cotações salvas foram mantidas.'
        );
      }

      setState((prev) => {
        const { investments, monthlyDividends } = applyMarketRowsToState(
          prev,
          parsedRows,
          now,
          ym,
          'Sincronizado via CSV do Google Sheets (=GOOGLEFINANCE)'
        );

        return {
          ...prev,
          investments,
          monthlyDividends,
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
      } else if (sheetsRowsCount > 0) {
        showNotification(`${sheetsRowsCount} ativos sincronizados via Google Sheets.`);
      } else if (selicRes.ok) {
        showNotification(
          `Selic atualizada via BCB: ${selicRes.ratePct?.toFixed(2).replace('.', ',')}% a.a.`
        );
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
      (payload.accountId && state.accounts.find((a) => a.id === payload.accountId)) ||
      state.accounts.find((a) => a.ownership === 'PF' && a.type !== 'CREDIT_CARD' && /ita[uú]/i.test(`${a.name} ${a.institution}`)) ||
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
      state.accounts.find((a) => a.ownership === 'PF' && a.type !== 'CREDIT_CARD' && /ita[uú]/i.test(`${a.name} ${a.institution}`)) ||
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
        theme={theme}
        onToggleTheme={toggleTheme}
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

  const openFeedbackCount = (state.feedbackItems || []).filter(
    (f) => f.status !== 'RESOLVIDO'
  ).length;

  const handleSelectTab = (tab: TabType) => {
    if (tab === 'settings' && currentTab !== 'settings') {
      setSettingsSubTab('VAULT');
    }
    setCurrentTab(tab);
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] dark:bg-[#050505] text-[#111111] dark:text-[#F5F5F5] flex flex-col transition-colors duration-200">
      <Header
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenQuickAdd={() => setIsQuickAddOpen(true)}
        onOpenQuickFeedback={() => setIsFeedbackModalOpen(true)}
        onNavigateTab={handleSelectTab}
        onLockVault={handleLockVault}
        vaultSyncStatus={vaultSyncStatus}
        pendingCount={pendingCount}
        openFeedbackCount={openFeedbackCount}
      />

      <div className="flex-1 flex w-full">
        <Navigation
          currentTab={currentTab}
          onSelectTab={handleSelectTab}
          onOpenQuickAdd={() => setIsQuickAddOpen(true)}
          pendingCount={pendingCount}
        />

        <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full min-w-0">
          {currentTab === 'overview' && (
            <OverviewView
              state={state}
              onOpenQuickAdd={() => setIsQuickAddOpen(true)}
              onNavigateTab={handleSelectTab}
            />
          )}

          {currentTab === 'contas' && (
            <ContasView
              state={state}
              onOpenQuickAdd={() => setIsQuickAddOpen(true)}
              onAddAccount={handleAddAccount}
              onUpdateAccount={handleUpdateAccount}
              onRemoveAccount={handleRemoveAccount}
              onSetDefaultAccount={handleSetDefaultAccount}
              onAddCreditCard={handleAddCreditCard}
              onUpdateCreditCard={handleUpdateCreditCard}
              onRemoveCreditCard={handleRemoveCreditCard}
              onPayCreditCardBill={handlePayCreditCardBill}
              onInstallmentCardBill={handleInstallmentCardBill}
              onReconcileAccountBalance={handleReconcileAccountBalance}
              onReconcileCardStatement={handleReconcileCardStatement}
              onAssignUnassignedCardExpenses={handleAssignUnassignedCardExpenses}
            />
          )}

          {currentTab === 'fluxo' && (
            <FluxoView state={state} onNavigateTab={handleSelectTab} />
          )}

          {currentTab === 'activity' && (
            <ActivityView
              state={state}
              onVoidTransaction={handleVoidTransaction}
              onUpdateTransaction={handleUpdateTransaction}
              onBulkImportTransactions={handleBulkImportTransactions}
              onOpenQuickAdd={() => setIsQuickAddOpen(true)}
            />
          )}

          {currentTab === 'calendar' && (
            <CalendarView
              state={state}
              onSyncCalendar={handleSyncGoogleCalendar}
              onConfirmShift={handleConfirmGoogleShift}
              onReconcileShiftAsReceived={handleReconcileShiftAsReceived}
              onAddCalendarEvent={handleAddCalendarEvent}
              onUpdateCalendarEvent={handleUpdateCalendarEvent}
              onDeleteCalendarEvent={handleDeleteCalendarEvent}
              isSyncing={isSyncing}
            />
          )}

          {currentTab === 'investments' && (
            <InvestmentsView
              state={state}
              onUpdateAssetInline={handleUpdateAssetInline}
              onUpdateEngineSettings={handleUpdateEngineSettings}
              onSyncMarketData={handleSyncMarketData}
              onImportMarketCsvText={handleImportMarketCsvText}
              onRecordOperation={handleRecordInvestmentOperation}
              onConfirmContributionPlan={handleConfirmContributionPlan}
              onNavigateTab={handleSelectTab}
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
              onTransferToGoal={handleTransferToGoal}
              onAddBudget={handleAddBudget}
              onDeleteBudget={handleDeleteBudget}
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
              onUpdateEngineSettings={handleUpdateEngineSettings}
              onSyncMarketData={handleSyncMarketData}
              onImportMarketCsvText={handleImportMarketCsvText}
              onResetData={handleResetData}
              onClearData={handleClearData}
              onAddFeedbackItem={handleAddFeedbackItem}
              onUpdateFeedbackItem={handleUpdateFeedbackItem}
              onDeleteFeedbackItem={handleDeleteFeedbackItem}
              initialSubTab={settingsSubTab}
              showNotification={showNotification}
              isSyncing={isSyncing}
              isSyncingMarket={isSyncingMarket}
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

      <QuickFeedbackModal
        isOpen={isFeedbackModalOpen}
        currentTab={currentTab}
        openCount={openFeedbackCount}
        onClose={() => setIsFeedbackModalOpen(false)}
        onAddItem={handleAddFeedbackItem}
        onOpenFullBacklog={() => {
          setSettingsSubTab('FEEDBACK');
          setCurrentTab('settings');
        }}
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
