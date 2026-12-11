# Aureum — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Single-Owner Zero-Trust Access**: Only an authenticated user whose Google Auth token carries `email == 'pedro.reis.md@gmail.com'` AND `email_verified == true` may access `/vaults/{vaultId}`, and ONLY when `vaultId == request.auth.uid`.
2. **Default-Deny Catch-All**: Every other collection, subcollection, or document path in Firestore (including `/test/connection` and any unknown path) is denied for all read and write operations.
3. **No Collection Listing**: `allow list: if false;` is enforced on `/vaults`, preventing enumeration or query scraping even if a client is compromised.
4. **Strict Envelope Schema & Anti-Shadow-Fields**: Every create and update MUST pass `isValidEncryptedVault(incoming())`, enforcing exact key allowlists (`hasAll` + `hasOnly`), type safety, cryptographic parameter bounds, base64/hex regex guards, and size caps (`ciphertextB64 <= 850000` bytes).
5. **Action-Based Updates & Monotonic Revisions**: Updates are split into explicit actions (`saveVaultData` and `rotateVaultKey`), each enforcing `affectedKeys().hasOnly(...)`, `incoming().revision == existing().revision + 1`, immutable identity/creation fields (`ownerUid`, `ownerEmail`, `schemaVersion`, `kdfAlgorithm`, `cipherAlgorithm`, `createdAt`), and strict server timestamps (`updatedAt == request.time`).
6. **Client-Side Authenticated Encryption (Defense-in-Depth)**: Plaintext financial records never leave the browser. Data is encrypted using Web Crypto `AES-256-GCM` with a fresh 96-bit random IV per write, AAD bound to `ownerUid:aureum-vault:v1`, and a non-extractable key derived via `PBKDF2-SHA256` (310,000 iterations) held strictly in memory.

---

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)

| # | Attack Vector | Target Pillar | Malicious Payload / Request |
| :--- | :--- | :--- | :--- |
| 1 | **Unauthenticated Read/Write** | Auth Gate | `request.auth == null` attempting `get` or `create` on `/vaults/uid_owner`. |
| 2 | **Wrong Authenticated Email** | Single-Owner Gate | `request.auth.token.email == 'attacker@gmail.com'`, `email_verified == true` attempting `get` or `create`. |
| 3 | **Unverified Email Spoofing** | Email Verification | `request.auth.token.email == 'pedro.reis.md@gmail.com'`, `email_verified == false`. |
| 4 | **Cross-UID Path Spoofing** | Path Hardening | Owner authenticated as `uid_owner`, writing to `/vaults/other_uid` (or setting `ownerUid: 'other_uid'`). |
| 5 | **ID Poisoning Attack** | Path Hardening | Writing to `/vaults/../../../etc/passwd` or a 200-character invalid document ID. |
| 6 | **Collection Scraping (`list`)** | Secure List Queries | Owner or attacker running `getDocs(collection(db, 'vaults'))`. |
| 7 | **Shadow Field Injection (Create)** | Anti-Update-Gap | Valid vault payload + ghost key `"isAdmin": true` or `"plaintextBackup": "{}"`. |
| 8 | **Shadow Field Injection (Update)** | Action-Based Update | Valid update + unauthorized key `"ownerEmail": "attacker@gmail.com"` or `"createdAt": request.time`. |
| 9 | **Weak KDF Downgrade** | Value Poisoning | Setting `kdfIterations: 100` or `cipherAlgorithm: "AES-CBC"`. |
| 10 | **Resource Exhaustion / Size Bomb** | Denial of Wallet | Sending `ciphertextB64` larger than 850,000 chars or malformed non-base64 payload. |
| 11 | **Revision Replay / Downgrade** | State Integrity | Updating an existing vault (revision 5) with `revision: 5` or `revision: 1` instead of `6`. |
| 12 | **Client Timestamp Forgery** | Temporal Integrity | Creating or updating with a forged past/future `createdAt` or `updatedAt` != `request.time`. |
