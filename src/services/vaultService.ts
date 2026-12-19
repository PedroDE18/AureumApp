import { User } from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { AppState, StorageService } from './storage';
import {
  AUTHORIZED_OWNER_EMAIL,
  VAULT_CIPHER_ALGORITHM,
  VAULT_DEFAULT_KDF_ITERATIONS,
  VAULT_KDF_ALGORITHM,
  VAULT_SCHEMA_VERSION,
  decryptVaultPayload,
  deriveVaultKey,
  encryptVaultPayload,
  EncryptedVaultDocument,
  generateSaltB64,
  validateEncryptedVaultWrite,
} from '../domain/vaultCrypto';

interface StoredVaultPayload {
  version: 1;
  savedAt: string;
  state: AppState;
}

export interface UnlockedVaultSession {
  key: CryptoKey;
  vault: EncryptedVaultDocument;
  state: AppState;
}

export function formatVaultTimestamp(ts: unknown): string {
  if (!ts) return '—';
  let date: Date | null = null;
  if (ts instanceof Timestamp) {
    date = ts.toDate();
  } else if (ts instanceof Date) {
    date = ts;
  } else if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    date = (ts as { toDate: () => Date }).toDate();
  } else if (typeof ts === 'string') {
    const parsed = new Date(ts);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  }
  if (!date) return '—';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export async function fetchEncryptedVault(uid: string): Promise<EncryptedVaultDocument | null> {
  const path = `vaults/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'vaults', uid));
    if (!snap.exists()) return null;
    return snap.data() as EncryptedVaultDocument;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createEncryptedVault(
  user: User,
  passphrase: string,
  initialState: AppState
): Promise<UnlockedVaultSession> {
  const uid = user.uid;
  const email = user.email ?? '';
  const path = `vaults/${uid}`;

  const saltB64 = generateSaltB64(16);
  const iterations = VAULT_DEFAULT_KDF_ITERATIONS;
  const key = await deriveVaultKey(passphrase, saltB64, iterations);

  const payload: StoredVaultPayload = {
    version: 1,
    savedAt: new Date().toISOString(),
    state: initialState,
  };

  const encrypted = await encryptVaultPayload(payload, key, uid);
  const nowServer = serverTimestamp();

  const docData: EncryptedVaultDocument = {
    ownerUid: uid,
    ownerEmail: AUTHORIZED_OWNER_EMAIL,
    schemaVersion: VAULT_SCHEMA_VERSION,
    kdfAlgorithm: VAULT_KDF_ALGORITHM,
    kdfIterations: iterations,
    saltB64,
    cipherAlgorithm: VAULT_CIPHER_ALGORITHM,
    ivB64: encrypted.ivB64,
    ciphertextB64: encrypted.ciphertextB64,
    payloadChecksum: encrypted.payloadChecksum,
    revision: 1,
    createdAt: nowServer,
    updatedAt: nowServer,
  };

  // Defensive blueprint validation before hitting Firestore
  const validation = validateEncryptedVaultWrite(docData as unknown as Record<string, unknown>, {
    authUid: uid,
    authEmail: email,
    authEmailVerified: user.emailVerified,
    vaultId: uid,
    mode: 'create',
    isServerTimeCreatedAt: true,
    isServerTimeUpdatedAt: true,
  });
  if (!validation.ok) {
    throw new Error(validation.reason);
  }

  try {
    await setDoc(doc(db, 'vaults', uid), docData);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  // Wipe legacy plaintext localStorage data now that encrypted cloud vault is live
  StorageService.purgeLegacyLocalPlaintext();

  const localSnapshot: EncryptedVaultDocument = {
    ...docData,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  return { key, vault: localSnapshot, state: initialState };
}

export async function unlockEncryptedVault(
  user: User,
  passphrase: string,
  vault: EncryptedVaultDocument
): Promise<UnlockedVaultSession> {
  const key = await deriveVaultKey(passphrase, vault.saltB64, vault.kdfIterations);
  const decrypted = await decryptVaultPayload<StoredVaultPayload>(
    vault.ciphertextB64,
    vault.ivB64,
    vault.payloadChecksum,
    key,
    user.uid
  );

  if (!decrypted || decrypted.version !== 1 || !decrypted.state) {
    throw new Error('Formato de cofre inválido.');
  }

  const hydratedState = StorageService.hydrateState(decrypted.state);
  StorageService.purgeLegacyLocalPlaintext();

  return { key, vault, state: hydratedState };
}

export async function decryptRemoteVault(
  user: User,
  key: CryptoKey,
  vault: EncryptedVaultDocument
): Promise<AppState> {
  const decrypted = await decryptVaultPayload<StoredVaultPayload>(
    vault.ciphertextB64,
    vault.ivB64,
    vault.payloadChecksum,
    key,
    user.uid
  );
  if (!decrypted || decrypted.version !== 1 || !decrypted.state) {
    throw new Error('Formato de cofre remoto inválido.');
  }
  return StorageService.hydrateState(decrypted.state);
}

function mergeById<T extends { id: string }>(remote: T[] = [], local: T[] = []): T[] {
  const map = new Map<string, T>();
  for (const item of remote) map.set(item.id, item);
  for (const item of local) map.set(item.id, item);
  return Array.from(map.values());
}

/**
 * Non-destructive merge by entity ID so concurrent phone & web edits never lose records.
 * Remote items absent locally are kept; local items absent remotely are kept;
 * same-ID items prefer the local edit.
 */
export function mergeVaultStates(remote: AppState, local: AppState): AppState {
  return StorageService.hydrateState({
    ...remote,
    ...local,
    accounts: mergeById(remote.accounts, local.accounts),
    creditCards: mergeById(remote.creditCards, local.creditCards),
    transactions: mergeById(remote.transactions, local.transactions),
    receivables: mergeById(remote.receivables, local.receivables),
    calendarEvents: mergeById(remote.calendarEvents, local.calendarEvents),
    budgets: mergeById(remote.budgets, local.budgets),
    goals: mergeById(remote.goals, local.goals),
    investments: mergeById(remote.investments, local.investments),
    monthlyDividends: mergeById(remote.monthlyDividends, local.monthlyDividends),
    investmentSales: mergeById(remote.investmentSales, local.investmentSales),
    feedbackItems: mergeById(remote.feedbackItems, local.feedbackItems),
  });
}

export async function saveEncryptedVault(
  user: User,
  key: CryptoKey,
  currentVault: EncryptedVaultDocument,
  nextState: AppState
): Promise<EncryptedVaultDocument> {
  const uid = user.uid;
  const path = `vaults/${uid}`;

  const payload: StoredVaultPayload = {
    version: 1,
    savedAt: new Date().toISOString(),
    state: nextState,
  };

  const encrypted = await encryptVaultPayload(payload, key, uid);
  const nextRevision = currentVault.revision + 1;
  const nowServer = serverTimestamp();

  const candidateFullDoc: EncryptedVaultDocument = {
    ...currentVault,
    ivB64: encrypted.ivB64,
    ciphertextB64: encrypted.ciphertextB64,
    payloadChecksum: encrypted.payloadChecksum,
    revision: nextRevision,
    updatedAt: nowServer,
  };

  const validation = validateEncryptedVaultWrite(
    candidateFullDoc as unknown as Record<string, unknown>,
    {
      authUid: uid,
      authEmail: user.email ?? '',
      authEmailVerified: user.emailVerified,
      vaultId: uid,
      mode: 'save',
      existing: currentVault as unknown as Record<string, unknown>,
      isServerTimeUpdatedAt: true,
    }
  );
  if (!validation.ok) {
    throw new Error(validation.reason);
  }

  try {
    await updateDoc(doc(db, 'vaults', uid), {
      ivB64: encrypted.ivB64,
      ciphertextB64: encrypted.ciphertextB64,
      payloadChecksum: encrypted.payloadChecksum,
      revision: nextRevision,
      updatedAt: nowServer,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return {
    ...candidateFullDoc,
    updatedAt: new Date().toISOString(),
  };
}

export async function rotateVaultPassphrase(
  user: User,
  currentVault: EncryptedVaultDocument,
  currentState: AppState,
  newPassphrase: string
): Promise<{ key: CryptoKey; vault: EncryptedVaultDocument }> {
  const uid = user.uid;
  const path = `vaults/${uid}`;

  const newSaltB64 = generateSaltB64(16);
  const iterations = VAULT_DEFAULT_KDF_ITERATIONS;
  const newKey = await deriveVaultKey(newPassphrase, newSaltB64, iterations);

  const payload: StoredVaultPayload = {
    version: 1,
    savedAt: new Date().toISOString(),
    state: currentState,
  };

  const encrypted = await encryptVaultPayload(payload, newKey, uid);
  const nextRevision = currentVault.revision + 1;
  const nowServer = serverTimestamp();

  const candidateFullDoc: EncryptedVaultDocument = {
    ...currentVault,
    kdfIterations: iterations,
    saltB64: newSaltB64,
    ivB64: encrypted.ivB64,
    ciphertextB64: encrypted.ciphertextB64,
    payloadChecksum: encrypted.payloadChecksum,
    revision: nextRevision,
    updatedAt: nowServer,
  };

  const validation = validateEncryptedVaultWrite(
    candidateFullDoc as unknown as Record<string, unknown>,
    {
      authUid: uid,
      authEmail: user.email ?? '',
      authEmailVerified: user.emailVerified,
      vaultId: uid,
      mode: 'rotate',
      existing: currentVault as unknown as Record<string, unknown>,
      isServerTimeUpdatedAt: true,
    }
  );
  if (!validation.ok) {
    throw new Error(validation.reason);
  }

  try {
    await updateDoc(doc(db, 'vaults', uid), {
      kdfIterations: iterations,
      saltB64: newSaltB64,
      ivB64: encrypted.ivB64,
      ciphertextB64: encrypted.ciphertextB64,
      payloadChecksum: encrypted.payloadChecksum,
      revision: nextRevision,
      updatedAt: nowServer,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return {
    key: newKey,
    vault: {
      ...candidateFullDoc,
      updatedAt: new Date().toISOString(),
    },
  };
}
