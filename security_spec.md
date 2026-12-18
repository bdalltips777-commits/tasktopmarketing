# Security Specification — tasktopmarketing

## 1. Data Invariants
1. **Strict Ownership & PII Isolation**: `users/{userId}` documents contain user email and balance and are readable only by the document owner (`authUid == request.auth.uid`) or verified admin. No blanket `list` is allowed on `users`.
2. **Self-Referral Prevention**: A user's `referredBy` field can never equal their own `uid`, and `referrals/{referralId}` strictly requires `referrerUid != referredUid` and `referrerAuthUid != referredAuthUid`.
3. **Zero-Balance Initialization**: Every newly created `users/{userId}` document must start with `balance == 0`, `todayEarning == 0`, `totalEarned == 0`, and `referralCount == 0`.
4. **Atomic Referral Increment**: Updating another user's `referralCount` is only permitted by `+1`, strictly via an atomic batch that creates `referrals/{request.auth.uid}` for the first time (`!exists` + `existsAfter`).
5. **No Client Balance Inflation**: Non-admin users can never increase their own `balance`, `todayEarning`, or `totalEarned`. Balance updates by owners are strictly downward deductions for withdrawals (`incoming().balance < existing().balance && incoming().balance >= 0`).
6. **Terminal State Locking**: Once a `taskSubmissions` or `withdrawals` document transitions out of `'pending'` into `'approved'` or `'rejected'`, non-admin updates are permanently rejected.
7. **Server Timestamps**: Every `createdAt` and `lastActive` timestamp must equal `request.time`.

## 2. The Dirty Dozen Adversarial Payloads
1. **Self-Assigned Balance**: Create `users/uid1` with `balance: 99999` -> `PERMISSION_DENIED`.
2. **Ghost / Shadow Field Injection**: Update `users/uid1` adding `{ isAdmin: true }` -> `PERMISSION_DENIED`.
3. **Self-Referral Attack**: Create `users/tg_123` with `referredBy: "tg_123"` -> `PERMISSION_DENIED`.
4. **Unpaired Referral Count Inflation**: Update `users/tg_999` with `{ referralCount: 10 }` without creating `referrals/{authUid}` -> `PERMISSION_DENIED`.
5. **PII Scraping**: Read `users/otherUserId` or `list` `users` as non-admin -> `PERMISSION_DENIED`.
6. **ID Poisoning**: Write to `users/../../bad$id` or 200-char ID -> `PERMISSION_DENIED`.
7. **Value Poisoning**: Update `users/uid1` with `name: "x".repeat(500)` -> `PERMISSION_DENIED`.
8. **Fake Timestamp**: Create `withdrawals/w1` with client-forged `createdAt` -> `PERMISSION_DENIED`.
9. **Pre-Approved Withdrawal**: Create `withdrawals/w1` with `status: "approved"` -> `PERMISSION_DENIED`.
10. **Pre-Approved Task Submission**: Create `taskSubmissions/s1` with `status: "approved"` -> `PERMISSION_DENIED`.
11. **Terminal State Override**: Non-admin updating an `'approved'` withdrawal back to `'pending'` -> `PERMISSION_DENIED`.
12. **Unverified Admin Email Spoof**: Non-verified token attempting admin task creation -> `PERMISSION_DENIED`.
