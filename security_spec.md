# Security Specification — Sao Kê IPCAS Cloud Sync

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}` and its subcollections (`ledger`, `transactions`, `rules`) MUST carry `ownerId == request.auth.uid == userId`. Cross-user read or write access is unconditionally denied.
2. **Verified Identity**: All mutations (`create`, `update`, `delete`) require a signed-in Firebase Auth user with `request.auth.token.email_verified == true`.
3. **Parent Integrity (Master Gate)**: Subcollection writes (`ledger`, `transactions`, `rules`) verify `exists(/databases/$(database)/documents/users/$(userId))` and matching `ownerId == request.auth.uid`.
4. **Immutable Audit Fields**: `ownerId` and `createdAt` cannot change on update; `createdAt` on create and `updatedAt` on create/update must equal server `request.time`.
5. **Bounded Types & Strict Keys**: Every string has explicit `.size()` bounds, document IDs match `^[a-zA-Z0-9_\-]+$` with length `<= 128`, `keywords` list is bounded to `<= 100` items, and shadow/unknown keys are rejected via `hasOnly()`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: Reading `/users/u1/transactions/tx1` with `auth == null` -> `PERMISSION_DENIED`.
2. **Cross-Tenant Read**: User `u2` reading `/users/u1/transactions/tx1` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: User `u1` creating `/users/u1/transactions/tx1` with `ownerId: "u2"` -> `PERMISSION_DENIED`.
4. **Unverified Email Write**: User `u1` with `email_verified: false` creating `/users/u1/ledger/state` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection**: User `u1` sending `{ ..., isAdmin: true }` in `transactions` -> `PERMISSION_DENIED` (`hasOnly` rejection).
6. **ID Poisoning**: Creating `/users/u1/transactions/bad id with spaces!` -> `PERMISSION_DENIED` (`isValidId` regex rejection).
7. **Oversized Description (DoW)**: Creating transaction with `description` length 5000 (`> 1000`) -> `PERMISSION_DENIED`.
8. **Invalid Monetary Value**: Creating transaction with negative `debit: -100` or string `credit: "1000"` -> `PERMISSION_DENIED`.
9. **Immutable Timestamp Tampering**: Updating `transactions/tx1` while altering `createdAt` or setting `updatedAt` to a client-forged timestamp -> `PERMISSION_DENIED`.
10. **Immutable Owner Tampering**: Updating `rules/rule-1` to change `ownerId` -> `PERMISSION_DENIED`.
11. **Unbounded Array / Invalid Direction**: Creating `TagRule` with `direction: "ALL"` (not in `['IN','OUT','BOTH']`) or `keywords.length > 100` -> `PERMISSION_DENIED`.
12. **Orphaned Subcollection Write**: Creating `/users/u1/transactions/tx1` when parent `/users/u1` document does not exist -> `PERMISSION_DENIED`.

## 3. Verification Runner
See `firestore.rules.test.ts` for automated assertion coverage of all 12 adversarial payloads against the schema invariants.
