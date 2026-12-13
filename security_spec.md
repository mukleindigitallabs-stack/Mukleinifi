# Mukleinifi Security Rules Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Strict Tenant Isolation**: Every tenant subcollection document (`/tenants/{tenantId}/...`) MUST belong to a parent `/tenants/{tenantId}` whose `ownerUid` equals `request.auth.uid` (or caller is a verified Super Admin).
2. **Identity Integrity**: No user may create a `/users/{userId}` or `/tenants/{tenantId}` document claiming an `ownerUid` or `uid` other than `request.auth.uid` (unless verified Super Admin).
3. **Self-Assigned Privilege Prevention**: Users cannot assign themselves `SuperAdmin` role in `/users/{userId}` on creation or escalate their own role during update.
4. **PII Isolation**: `/users/{userId}` contains operator email and cannot be listed or read by other operators.
5. **Path & Size Hardening**: All document IDs (`userId`, `tenantId`, `recordId`) must match `^[a-zA-Z0-9_\-]+$` with length <= 128; all string fields have explicit `.size()` bounds.
6. **Temporal Integrity**: `createdAt` is immutable on update and validated as `request.time` on create; `updatedAt` equals `request.time` on create and update.
7. **Router Heartbeat Exception**: Unauthenticated writes are allowed only to a tenant's `/routerLinks/{routerId}` document when the router presents the active, random token stored in the owner-only `/routerLinkTokens/{routerId}` document. Writes are restricted to the router's own ID and heartbeat fields; reads remain tenant-owner-only and listing is disabled.
8. **Withdrawal & Payout Destination Isolation**: `/tenants/{tenantId}/withdrawals/{withdrawalId}` and `/tenants/{tenantId}/payoutSettings/{settingId}` are strictly scoped to the tenant owner (`ownerUid == request.auth.uid`) or verified Super Admin (`email_verified == true`). Withdrawals cannot be deleted by operators to preserve payout ledger integrity.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read of `/tenants/ten_kampala_metro`.
2. Unauthenticated write to `/tenants/ten_kampala_metro/vouchers/vch_hack`.
3. Cross-tenant read: Operator B (`uid_b`) reading `/tenants/ten_a/routers/rtr_1` owned by `uid_a`.
4. Cross-tenant list: Operator B querying `/tenants/ten_a/payments` without `ownerUid == uid_b`.
5. Identity spoofing: Operator B creating `/tenants/ten_spoof` with `ownerUid: "uid_a"`.
6. Self-privilege escalation: Operator A creating `/users/uid_a` with `role: "SuperAdmin"`.
7. Shadow field injection: Creating `/tenants/ten_a` with extra ghost field `isVerified: true`.
8. Oversized ID poisoning: Writing `/tenants/ten_a/vouchers/${'x'.repeat(200)}`.
9. Email spoofing: Auth token with `email: "mukleindigitallabs@gmail.com"` and `email_verified: false` attempting admin list of all tenants.
10. Immutable field mutation: Updating `ownerUid` or `createdAt` on `/tenants/ten_a`.
11. Orphaned subcollection write: Creating `/tenants/nonexistent_tenant/vouchers/vch_1` where parent `/tenants/nonexistent_tenant` does not exist.
12. Value poisoning: Updating `monthlyFeeUgx` on `/tenants/ten_a` to a string `"free"` or negative number.
13. Cross-tenant withdrawal tampering: Operator B creating or reading `/tenants/ten_a/withdrawals/wdr_1` or `/tenants/ten_a/payoutSettings/default`.

