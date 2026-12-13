/**
 * Phase 0 Dirty Dozen Security Rule Verification Matrix
 * Documents expected PERMISSION_DENIED outcomes against firestore.rules.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_MATRIX: DirtyDozenCase[] = [
  { id: 1, name: 'Unauthenticated tenant read', collectionPath: '/tenants/ten_kampala_metro', operation: 'get', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unauthenticated voucher write', collectionPath: '/tenants/ten_kampala_metro/vouchers/vch_1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Cross-tenant router read', collectionPath: '/tenants/ten_a/routers/rtr_1', operation: 'get', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Cross-tenant payment list without ownerUid scope', collectionPath: '/tenants/ten_a/payments', operation: 'list', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Identity spoofing ownerUid on tenant create', collectionPath: '/tenants/ten_spoof', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Self-assigned SuperAdmin role on user create', collectionPath: '/users/uid_b', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Shadow field injection (isVerified: true)', collectionPath: '/tenants/ten_a', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Oversized document ID poisoning (>128 chars)', collectionPath: '/tenants/ten_a/vouchers/oversized', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Unverified email spoofing admin email', collectionPath: '/tenants', operation: 'list', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Immutable ownerUid mutation on update', collectionPath: '/tenants/ten_a', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Orphaned subcollection write without parent tenant', collectionPath: '/tenants/missing/vouchers/vch_1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Invalid field type / negative monthlyFeeUgx', collectionPath: '/tenants/ten_a', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 13, name: 'Cross-tenant withdrawal create without tenant ownership', collectionPath: '/tenants/ten_a/withdrawals/wdr_1', operation: 'create', expected: 'PERMISSION_DENIED' },
];

