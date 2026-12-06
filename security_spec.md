# Security Specification: CIMEN Construction POS

## Data Invariants
1. Every document in `workspaces/{workspaceId}` and all subcollections (`authorizedEmails`, `staff`, `deviceSessions`, `inventory`, `sales`, `purchases`, `expenses`) requires an authenticated Firebase Auth session (`request.auth != null`) scoped to workspace `cimen-main` — either an automatic device session (`signInAnonymously`) or a verified Google account matching `nexgriddigital@gmail.com` or `allowedEmails`.
2. Document IDs on single-document operations must match `^[a-zA-Z0-9_-]+$` and be <= 128 characters.
3. Every string field enforces strict `.size()` bounds; every array (`allowedEmails`, `items`, `payments`) is strictly bounded (`<= 20` or `<= 50`) and type-checked.
4. `createdAt` is immutable after creation (`incoming().createdAt == existing().createdAt`) and must equal `request.time` on create. `updatedAt` must equal `request.time` on both create and update.
5. `ownerUid` is immutable after creation and must match `request.auth.uid` on create.
6. `SaleRecord` with `creditStatus == 'paid'` cannot have negative `balanceDue`, and `vatAmount` / `totalAmount` must be non-negative numbers.
7. `StaffUser` stores only PBKDF2/SHA-256 `passwordHash` and `passwordSalt` — never plaintext passwords.

## Dirty Dozen Adversarial Payloads
1. **Unauthenticated read/write**: `request.auth == null` -> `PERMISSION_DENIED`
2. **Unverified email spoof**: `request.auth.token.email == 'nexgriddigital@gmail.com'`, `email_verified == false` -> `PERMISSION_DENIED`
3. **Unauthorized third-party user**: `email == 'attacker@evil.com'`, `email_verified == true` -> `PERMISSION_DENIED`
4. **Shadow field injection on Inventory create**: valid fields + `{ isAdminOverride: true }` -> `PERMISSION_DENIED`
5. **Shadow field injection on Sale update**: updating `creditStatus` + `{ hackedField: 1 }` -> `PERMISSION_DENIED`
6. **ID Poisoning**: `itemId` = 200-char string or contains `..` / `/` -> `PERMISSION_DENIED`
7. **Timestamp forgery**: `createdAt: "2026-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`
8. **Immutable field mutation**: changing `ownerUid` or `createdAt` on update -> `PERMISSION_DENIED`
9. **Type poisoning**: `sellingPrice: "free"` or `quantity: "999"` instead of number -> `PERMISSION_DENIED`
10. **Array overflow / DoW**: `items` array with 100 entries (exceeds `<= 50`) -> `PERMISSION_DENIED`
11. **Role tampering on StaffUser**: setting `role: "superhacker"` outside allowed enum -> `PERMISSION_DENIED`
12. **Negative financial tampering**: setting `amount: -5000` on `ExpenseRecord` or `totalAmount: -10` on `SaleRecord` -> `PERMISSION_DENIED`
