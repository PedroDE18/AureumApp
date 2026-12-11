import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AUTHORIZED_OWNER_EMAIL,
  VAULT_CIPHER_ALGORITHM,
  VAULT_DEFAULT_KDF_ITERATIONS,
  VAULT_KDF_ALGORITHM,
  VAULT_MAX_CIPHERTEXT_B64_LENGTH,
  VAULT_SCHEMA_VERSION,
  decryptVaultPayload,
  deriveVaultKey,
  encryptVaultPayload,
  generateSaltB64,
  validateEncryptedVaultWrite,
} from './vaultCrypto';

const OWNER_UID = 'uid_pedro_owner_01';
const SERVER_TS_CREATE = 'SERVER_TS_T0';
const SERVER_TS_UPDATE = 'SERVER_TS_T1';

function buildValidVaultDoc(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    ownerUid: OWNER_UID,
    ownerEmail: AUTHORIZED_OWNER_EMAIL,
    schemaVersion: VAULT_SCHEMA_VERSION,
    kdfAlgorithm: VAULT_KDF_ALGORITHM,
    kdfIterations: VAULT_DEFAULT_KDF_ITERATIONS,
    saltB64: 'YWJjZGVmZ2hpamtsbW5vcA==',
    cipherAlgorithm: VAULT_CIPHER_ALGORITHM,
    ivB64: 'MTIzNDU2Nzg5MDEy',
    ciphertextB64: 'ZW5jcnlwdGVkX3BheWxvYWRfZGF0YV92MQ==',
    payloadChecksum: 'a'.repeat(64),
    revision: 1,
    createdAt: SERVER_TS_CREATE,
    updatedAt: SERVER_TS_CREATE,
    ...overrides,
  };
}

test('Web Crypto AES-256-GCM + PBKDF2-SHA256 round-trip encrypts and decrypts financial state cleanly', async () => {
  const saltB64 = generateSaltB64();
  const key = await deriveVaultKey('MinhaChaveForte2026!', saltB64, 100_000);
  const sampleState = {
    accounts: [{ id: 'acc_1', name: 'Nubank PF', initialBalanceCents: 1245000 }],
    receivables: [{ id: 'rec_1', netExpectedCents: 420000 }],
  };

  const encrypted = await encryptVaultPayload(sampleState, key, OWNER_UID);
  assert.ok(encrypted.ivB64.length >= 12);
  assert.ok(encrypted.ciphertextB64.length >= 16);
  assert.equal(encrypted.payloadChecksum.length, 64);

  const decrypted = await decryptVaultPayload<typeof sampleState>(
    encrypted.ciphertextB64,
    encrypted.ivB64,
    encrypted.payloadChecksum,
    key,
    OWNER_UID
  );
  assert.deepEqual(decrypted, sampleState);

  // Fresh random IV on every write (same plaintext produces distinct ciphertexts)
  const encrypted2 = await encryptVaultPayload(sampleState, key, OWNER_UID);
  assert.notEqual(encrypted.ivB64, encrypted2.ivB64);
  assert.notEqual(encrypted.ciphertextB64, encrypted2.ciphertextB64);
});

test('Web Crypto rejects wrong passphrase, tampered ciphertext, and cross-UID AAD replay', async () => {
  const saltB64 = generateSaltB64();
  const rightKey = await deriveVaultKey('ChaveCorreta123', saltB64, 100_000);
  const wrongKey = await deriveVaultKey('ChaveErrada999', saltB64, 100_000);

  const encrypted = await encryptVaultPayload({ secret: 99900 }, rightKey, OWNER_UID);

  // 1. Wrong passphrase
  await assert.rejects(
    () =>
      decryptVaultPayload(
        encrypted.ciphertextB64,
        encrypted.ivB64,
        encrypted.payloadChecksum,
        wrongKey,
        OWNER_UID
      ),
    /Chave do cofre incorreta/
  );

  // 2. Tampered ciphertext
  const tamperedB64 = `${encrypted.ciphertextB64.slice(0, -4)}AAAA`;
  await assert.rejects(
    () =>
      decryptVaultPayload(
        tamperedB64,
        encrypted.ivB64,
        encrypted.payloadChecksum,
        rightKey,
        OWNER_UID
      ),
    /integridade/
  );

  // 3. Cross-UID AAD binding mismatch
  await assert.rejects(
    () =>
      decryptVaultPayload(
        encrypted.ciphertextB64,
        encrypted.ivB64,
        encrypted.payloadChecksum,
        rightKey,
        'uid_other_user'
      ),
    /Chave do cofre incorreta/
  );
});

test('Dirty Dozen security payloads all return PERMISSION_DENIED', () => {
  const validCreate = buildValidVaultDoc();
  const validSave = buildValidVaultDoc({
    ivB64: 'OTg3NjU0MzIxMDk4',
    ciphertextB64: 'bmV3X2VuY3J5cHRlZF9wYXlsb2FkX3Yy',
    payloadChecksum: 'b'.repeat(64),
    revision: 2,
    updatedAt: SERVER_TS_UPDATE,
  });

  // Positive control: valid create and valid save pass
  assert.equal(
    validateEncryptedVaultWrite(validCreate, {
      authUid: OWNER_UID,
      authEmail: AUTHORIZED_OWNER_EMAIL,
      authEmailVerified: true,
      vaultId: OWNER_UID,
      mode: 'create',
      isServerTimeCreatedAt: true,
      isServerTimeUpdatedAt: true,
    }).ok,
    true
  );

  assert.equal(
    validateEncryptedVaultWrite(validSave, {
      authUid: OWNER_UID,
      authEmail: AUTHORIZED_OWNER_EMAIL,
      authEmailVerified: true,
      vaultId: OWNER_UID,
      mode: 'save',
      existing: validCreate,
      isServerTimeUpdatedAt: true,
    }).ok,
    true
  );

  // #1 Unauthenticated write
  assert.equal(
    validateEncryptedVaultWrite(validCreate, {
      authUid: null,
      authEmail: null,
      authEmailVerified: false,
      vaultId: OWNER_UID,
      mode: 'create',
      isServerTimeCreatedAt: true,
      isServerTimeUpdatedAt: true,
    }).ok,
    false
  );

  // #2 Wrong authenticated email
  assert.equal(
    validateEncryptedVaultWrite(validCreate, {
      authUid: OWNER_UID,
      authEmail: 'attacker@gmail.com',
      authEmailVerified: true,
      vaultId: OWNER_UID,
      mode: 'create',
      isServerTimeCreatedAt: true,
      isServerTimeUpdatedAt: true,
    }).ok,
    false
  );

  // #3 Unverified email spoofing
  assert.equal(
    validateEncryptedVaultWrite(validCreate, {
      authUid: OWNER_UID,
      authEmail: AUTHORIZED_OWNER_EMAIL,
      authEmailVerified: false,
      vaultId: OWNER_UID,
      mode: 'create',
      isServerTimeCreatedAt: true,
      isServerTimeUpdatedAt: true,
    }).ok,
    false
  );

  // #4 Cross-UID path spoofing
  assert.equal(
    validateEncryptedVaultWrite(validCreate, {
      authUid: OWNER_UID,
      authEmail: AUTHORIZED_OWNER_EMAIL,
      authEmailVerified: true,
      vaultId: 'uid_someone_else',
      mode: 'create',
      isServerTimeCreatedAt: true,
      isServerTimeUpdatedAt: true,
    }).ok,
    false
  );

  // #5 ID poisoning attack
  assert.equal(
    validateEncryptedVaultWrite(validCreate, {
      authUid: OWNER_UID,
      authEmail: AUTHORIZED_OWNER_EMAIL,
      authEmailVerified: true,
      vaultId: '../../../etc/passwd',
      mode: 'create',
      isServerTimeCreatedAt: true,
      isServerTimeUpdatedAt: true,
    }).ok,
    false
  );

  // #7 Shadow field injection on create
  assert.equal(
    validateEncryptedVaultWrite(buildValidVaultDoc({ isAdmin: true }), {
      authUid: OWNER_UID,
      authEmail: AUTHORIZED_OWNER_EMAIL,
      authEmailVerified: true,
      vaultId: OWNER_UID,
      mode: 'create',
      isServerTimeCreatedAt: true,
      isServerTimeUpdatedAt: true,
    }).ok,
    false
  );

  // #8 Unauthorized field mutation on save update (mutating createdAt or saltB64 in save action)
  assert.equal(
    validateEncryptedVaultWrite(
      { ...validSave, saltB64: 'b3RoZXJfc2FsdF92YWx1ZQ==' },
      {
        authUid: OWNER_UID,
        authEmail: AUTHORIZED_OWNER_EMAIL,
        authEmailVerified: true,
        vaultId: OWNER_UID,
        mode: 'save',
        existing: validCreate,
        isServerTimeUpdatedAt: true,
      }
    ).ok,
    false
  );

  // #9 Weak KDF downgrade
  assert.equal(
    validateEncryptedVaultWrite(buildValidVaultDoc({ kdfIterations: 100 }), {
      authUid: OWNER_UID,
      authEmail: AUTHORIZED_OWNER_EMAIL,
      authEmailVerified: true,
      vaultId: OWNER_UID,
      mode: 'create',
      isServerTimeCreatedAt: true,
      isServerTimeUpdatedAt: true,
    }).ok,
    false
  );

  // #10 Resource exhaustion / size bomb
  assert.equal(
    validateEncryptedVaultWrite(
      buildValidVaultDoc({ ciphertextB64: 'A'.repeat(VAULT_MAX_CIPHERTEXT_B64_LENGTH + 1) }),
      {
        authUid: OWNER_UID,
        authEmail: AUTHORIZED_OWNER_EMAIL,
        authEmailVerified: true,
        vaultId: OWNER_UID,
        mode: 'create',
        isServerTimeCreatedAt: true,
        isServerTimeUpdatedAt: true,
      }
    ).ok,
    false
  );

  // #11 Revision replay / downgrade
  assert.equal(
    validateEncryptedVaultWrite(
      { ...validSave, revision: 1 },
      {
        authUid: OWNER_UID,
        authEmail: AUTHORIZED_OWNER_EMAIL,
        authEmailVerified: true,
        vaultId: OWNER_UID,
        mode: 'save',
        existing: validCreate,
        isServerTimeUpdatedAt: true,
      }
    ).ok,
    false
  );

  // #12 Client timestamp forgery
  assert.equal(
    validateEncryptedVaultWrite(validSave, {
      authUid: OWNER_UID,
      authEmail: AUTHORIZED_OWNER_EMAIL,
      authEmailVerified: true,
      vaultId: OWNER_UID,
      mode: 'save',
      existing: validCreate,
      isServerTimeUpdatedAt: false,
    }).ok,
    false
  );
});

test('Production firestore.rules enforces all mandatory Zero-Trust single-owner gates', () => {
  const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
  assert.match(rulesText, /rules_version\s*=\s*'2'/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  assert.match(rulesText, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(rulesText, /request\.auth\.token\.email\s*==\s*'pedro\.reis\.md@gmail\.com'/);
  assert.match(rulesText, /allow list:\s*if false;/);
  assert.match(rulesText, /isValidEncryptedVault\(incoming\(\)\)/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly/);
  assert.match(rulesText, /incoming\(\)\.updatedAt\s*==\s*request\.time/);
  assert.match(rulesText, /850000/);
});
