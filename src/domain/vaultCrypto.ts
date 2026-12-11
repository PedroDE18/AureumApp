/**
 * Aureum — Client-Side Authenticated Encryption & Vault Blueprint Validation
 *
 * Implements pragmatic, OWASP-aligned end-to-end client-side encryption using
 * the native Web Crypto API (zero external crypto dependencies):
 * - Key Derivation: PBKDF2-HMAC-SHA256 (310,000 iterations, random 128-bit salt)
 * - Authenticated Cipher: AES-256-GCM (fresh 96-bit random IV per write)
 * - Context Binding: AAD bound to `${ownerUid}:aureum-vault:v1`
 * - Key Hygiene: Derived CryptoKey is non-extractable and lives strictly in RAM
 * - Integrity Verification: SHA-256 digest of ciphertext verified prior to decryption
 */

export const AUTHORIZED_OWNER_EMAIL = 'pedro.reis.md@gmail.com';

export const VAULT_SCHEMA_VERSION = 1 as const;
export const VAULT_KDF_ALGORITHM = 'PBKDF2-SHA256' as const;
export const VAULT_DEFAULT_KDF_ITERATIONS = 310_000;
export const VAULT_MIN_KDF_ITERATIONS = 100_000;
export const VAULT_MAX_KDF_ITERATIONS = 1_000_000;
export const VAULT_CIPHER_ALGORITHM = 'AES-256-GCM' as const;
export const VAULT_MAX_CIPHERTEXT_B64_LENGTH = 850_000;
export const VAULT_MIN_PASSPHRASE_LENGTH = 6;

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const BASE64_PATTERN = /^[A-Za-z0-9+/=]+$/;
const SHA256_HEX_PATTERN = /^[a-f0-9]{64}$/;

export const VAULT_REQUIRED_KEYS = [
  'ownerUid',
  'ownerEmail',
  'schemaVersion',
  'kdfAlgorithm',
  'kdfIterations',
  'saltB64',
  'cipherAlgorithm',
  'ivB64',
  'ciphertextB64',
  'payloadChecksum',
  'revision',
  'createdAt',
  'updatedAt',
] as const;

export const SAVE_VAULT_AFFECTED_KEYS = new Set([
  'ivB64',
  'ciphertextB64',
  'payloadChecksum',
  'revision',
  'updatedAt',
]);

export const ROTATE_VAULT_AFFECTED_KEYS = new Set([
  'kdfIterations',
  'saltB64',
  'ivB64',
  'ciphertextB64',
  'payloadChecksum',
  'revision',
  'updatedAt',
]);

export interface EncryptedVaultDocument {
  ownerUid: string;
  ownerEmail: string;
  schemaVersion: 1;
  kdfAlgorithm: 'PBKDF2-SHA256';
  kdfIterations: number;
  saltB64: string;
  cipherAlgorithm: 'AES-256-GCM';
  ivB64: string;
  ciphertextB64: string;
  payloadChecksum: string;
  revision: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface EncryptedBlobResult {
  ivB64: string;
  ciphertextB64: string;
  payloadChecksum: string;
}

export function isAuthorizedOwnerEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === AUTHORIZED_OWNER_EMAIL;
}

function getCrypto(): Crypto {
  const c = globalThis.crypto;
  if (!c || !c.subtle) {
    throw new Error('Web Crypto API indisponível neste ambiente seguro.');
  }
  return c;
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateSaltB64(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  getCrypto().getRandomValues(bytes);
  return bytesToBase64(bytes);
}

export function generateIvB64(byteLength = 12): string {
  const bytes = new Uint8Array(byteLength);
  getCrypto().getRandomValues(bytes);
  return bytesToBase64(bytes);
}

export async function computeSha256Hex(text: string): Promise<string> {
  const encoded = new TextEncoder().encode(text);
  const digest = await getCrypto().subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function buildAadBytes(ownerUid: string): Uint8Array {
  return new TextEncoder().encode(`${ownerUid}:aureum-vault:v1`);
}

/**
 * Derives a non-extractable AES-256-GCM CryptoKey from a user passphrase and salt.
 * Key material never leaves Web Crypto and is never persisted to disk.
 */
export async function deriveVaultKey(
  passphrase: string,
  saltB64: string,
  iterations = VAULT_DEFAULT_KDF_ITERATIONS
): Promise<CryptoKey> {
  if (passphrase.length < VAULT_MIN_PASSPHRASE_LENGTH) {
    throw new Error(`A chave do cofre deve ter no mínimo ${VAULT_MIN_PASSPHRASE_LENGTH} caracteres.`);
  }
  if (
    !Number.isInteger(iterations) ||
    iterations < VAULT_MIN_KDF_ITERATIONS ||
    iterations > VAULT_MAX_KDF_ITERATIONS
  ) {
    throw new Error('Parâmetro de iterações PBKDF2 fora dos limites seguros.');
  }

  const cryptoApi = getCrypto();
  const keyMaterial = await cryptoApi.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  const saltBytes = base64ToBytes(saltB64);

  return cryptoApi.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts a JSON-serializable state object with AES-256-GCM using a fresh 96-bit IV
 * and ownerUid-bound Additional Authenticated Data (AAD).
 */
export async function encryptVaultPayload<T>(
  payload: T,
  key: CryptoKey,
  ownerUid: string
): Promise<EncryptedBlobResult> {
  const cryptoApi = getCrypto();
  const ivBytes = new Uint8Array(12);
  cryptoApi.getRandomValues(ivBytes);

  const plaintextBytes = new TextEncoder().encode(JSON.stringify(payload));
  const aadBytes = buildAadBytes(ownerUid);

  const cipherBuffer = await cryptoApi.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: ivBytes as BufferSource,
      additionalData: aadBytes as BufferSource,
      tagLength: 128,
    },
    key,
    plaintextBytes as BufferSource
  );

  const ciphertextB64 = bytesToBase64(new Uint8Array(cipherBuffer));
  if (ciphertextB64.length > VAULT_MAX_CIPHERTEXT_B64_LENGTH) {
    throw new Error(
      `Cofre excedeu o limite seguro de armazenamento (${ciphertextB64.length} / ${VAULT_MAX_CIPHERTEXT_B64_LENGTH} bytes).`
    );
  }

  const ivB64 = bytesToBase64(ivBytes);
  const payloadChecksum = await computeSha256Hex(ciphertextB64);

  return { ivB64, ciphertextB64, payloadChecksum };
}

/**
 * Verifies integrity checksum and decrypts an AES-256-GCM vault payload.
 * Throws a clear error if passphrase is wrong or ciphertext/AAD was tampered with.
 */
export async function decryptVaultPayload<T>(
  ciphertextB64: string,
  ivB64: string,
  expectedChecksum: string,
  key: CryptoKey,
  ownerUid: string
): Promise<T> {
  const actualChecksum = await computeSha256Hex(ciphertextB64);
  if (actualChecksum !== expectedChecksum) {
    throw new Error('Falha de integridade: assinatura SHA-256 do cofre não confere.');
  }

  const cryptoApi = getCrypto();
  const ivBytes = base64ToBytes(ivB64);
  const cipherBytes = base64ToBytes(ciphertextB64);
  const aadBytes = buildAadBytes(ownerUid);

  try {
    const plainBuffer = await cryptoApi.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: ivBytes as BufferSource,
        additionalData: aadBytes as BufferSource,
        tagLength: 128,
      },
      key,
      cipherBytes as BufferSource
    );
    const jsonText = new TextDecoder().decode(plainBuffer);
    return JSON.parse(jsonText) as T;
  } catch {
    throw new Error('Chave do cofre incorreta ou conteúdo adulterado.');
  }
}

export interface VaultValidationContext {
  authUid: string | null;
  authEmail: string | null;
  authEmailVerified: boolean;
  vaultId: string;
  mode: 'create' | 'save' | 'rotate';
  existing?: Record<string, unknown>;
  isServerTimeCreatedAt?: boolean;
  isServerTimeUpdatedAt?: boolean;
}

/**
 * Defensive TypeScript validation mirror synchronized verbatim with
 * `firebase-blueprint.json` and `firestore.rules`.
 */
export function validateEncryptedVaultWrite(
  data: Record<string, unknown>,
  ctx: VaultValidationContext
): { ok: true } | { ok: false; reason: string } {
  // 1. Auth Gate
  if (!ctx.authUid || !ctx.authEmailVerified || ctx.authEmail !== AUTHORIZED_OWNER_EMAIL) {
    return { ok: false, reason: 'PERMISSION_DENIED: usuário não é o proprietário verificado.' };
  }

  // 2. Path Hardening
  if (
    typeof ctx.vaultId !== 'string' ||
    ctx.vaultId.length < 1 ||
    ctx.vaultId.length > 128 ||
    !ID_PATTERN.test(ctx.vaultId) ||
    ctx.vaultId !== ctx.authUid
  ) {
    return { ok: false, reason: 'PERMISSION_DENIED: vaultId inválido ou não pertence ao UID.' };
  }

  // 3. Strict Key Check (hasAll + hasOnly)
  const keys = Object.keys(data);
  const allowedSet = new Set<string>(VAULT_REQUIRED_KEYS);
  for (const reqKey of VAULT_REQUIRED_KEYS) {
    if (!(reqKey in data)) {
      return { ok: false, reason: `PERMISSION_DENIED: campo obrigatório ausente (${reqKey}).` };
    }
  }
  for (const k of keys) {
    if (!allowedSet.has(k)) {
      return { ok: false, reason: `PERMISSION_DENIED: campo não autorizado detectado (${k}).` };
    }
  }

  // 4. Schema & Volumetric Checks
  if (
    typeof data.ownerUid !== 'string' ||
    data.ownerUid.length < 1 ||
    data.ownerUid.length > 128 ||
    !ID_PATTERN.test(data.ownerUid) ||
    data.ownerUid !== ctx.authUid
  ) {
    return { ok: false, reason: 'PERMISSION_DENIED: ownerUid inválido.' };
  }

  if (
    typeof data.ownerEmail !== 'string' ||
    data.ownerEmail.length < 5 ||
    data.ownerEmail.length > 254 ||
    data.ownerEmail !== AUTHORIZED_OWNER_EMAIL
  ) {
    return { ok: false, reason: 'PERMISSION_DENIED: ownerEmail inválido.' };
  }

  if (data.schemaVersion !== VAULT_SCHEMA_VERSION) {
    return { ok: false, reason: 'PERMISSION_DENIED: schemaVersion inválido.' };
  }

  if (data.kdfAlgorithm !== VAULT_KDF_ALGORITHM) {
    return { ok: false, reason: 'PERMISSION_DENIED: kdfAlgorithm inválido.' };
  }

  if (
    typeof data.kdfIterations !== 'number' ||
    !Number.isInteger(data.kdfIterations) ||
    data.kdfIterations < VAULT_MIN_KDF_ITERATIONS ||
    data.kdfIterations > VAULT_MAX_KDF_ITERATIONS
  ) {
    return { ok: false, reason: 'PERMISSION_DENIED: kdfIterations fora do intervalo seguro.' };
  }

  if (
    typeof data.saltB64 !== 'string' ||
    data.saltB64.length < 16 ||
    data.saltB64.length > 64 ||
    !BASE64_PATTERN.test(data.saltB64)
  ) {
    return { ok: false, reason: 'PERMISSION_DENIED: saltB64 inválido.' };
  }

  if (data.cipherAlgorithm !== VAULT_CIPHER_ALGORITHM) {
    return { ok: false, reason: 'PERMISSION_DENIED: cipherAlgorithm inválido.' };
  }

  if (
    typeof data.ivB64 !== 'string' ||
    data.ivB64.length < 12 ||
    data.ivB64.length > 32 ||
    !BASE64_PATTERN.test(data.ivB64)
  ) {
    return { ok: false, reason: 'PERMISSION_DENIED: ivB64 inválido.' };
  }

  if (
    typeof data.ciphertextB64 !== 'string' ||
    data.ciphertextB64.length < 16 ||
    data.ciphertextB64.length > VAULT_MAX_CIPHERTEXT_B64_LENGTH ||
    !BASE64_PATTERN.test(data.ciphertextB64)
  ) {
    return { ok: false, reason: 'PERMISSION_DENIED: ciphertextB64 inválido ou acima do limite.' };
  }

  if (
    typeof data.payloadChecksum !== 'string' ||
    data.payloadChecksum.length !== 64 ||
    !SHA256_HEX_PATTERN.test(data.payloadChecksum)
  ) {
    return { ok: false, reason: 'PERMISSION_DENIED: payloadChecksum inválido.' };
  }

  if (
    typeof data.revision !== 'number' ||
    !Number.isInteger(data.revision) ||
    data.revision < 1 ||
    data.revision > 10_000_000
  ) {
    return { ok: false, reason: 'PERMISSION_DENIED: revision inválido.' };
  }

  // 5. Temporal Integrity & Action-Based Transition Checks
  if (ctx.mode === 'create') {
    if (data.revision !== 1) {
      return { ok: false, reason: 'PERMISSION_DENIED: create exige revision == 1.' };
    }
    if (!ctx.isServerTimeCreatedAt || !ctx.isServerTimeUpdatedAt) {
      return { ok: false, reason: 'PERMISSION_DENIED: timestamps devem usar request.time.' };
    }
    return { ok: true };
  }

  // Update actions require existing doc
  if (!ctx.existing) {
    return { ok: false, reason: 'PERMISSION_DENIED: documento existente ausente para update.' };
  }
  if (!ctx.isServerTimeUpdatedAt) {
    return { ok: false, reason: 'PERMISSION_DENIED: updatedAt deve usar request.time.' };
  }

  const immutableKeys = [
    'ownerUid',
    'ownerEmail',
    'schemaVersion',
    'kdfAlgorithm',
    'cipherAlgorithm',
    'createdAt',
  ] as const;

  for (const key of immutableKeys) {
    if (data[key] !== ctx.existing[key]) {
      return { ok: false, reason: `PERMISSION_DENIED: campo imutável alterado (${key}).` };
    }
  }

  const prevRev = ctx.existing.revision;
  if (typeof prevRev !== 'number' || data.revision !== prevRev + 1) {
    return { ok: false, reason: 'PERMISSION_DENIED: revision deve incrementar exatamente +1.' };
  }

  const changedKeys = keys.filter((k) => data[k] !== ctx.existing![k]);
  const allowedChanged =
    ctx.mode === 'save' ? SAVE_VAULT_AFFECTED_KEYS : ROTATE_VAULT_AFFECTED_KEYS;

  for (const k of changedKeys) {
    if (!allowedChanged.has(k)) {
      return {
        ok: false,
        reason: `PERMISSION_DENIED: campo (${k}) não permitido na ação ${ctx.mode}.`,
      };
    }
  }

  return { ok: true };
}
