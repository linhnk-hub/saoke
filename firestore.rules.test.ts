// Phase 0 Security Specification & Payload Invariant Test Runner
// Verifies that all "Dirty Dozen" adversarial payloads are rejected before reaching production rules.

export interface MockAuthContext {
  uid: string;
  emailVerified: boolean;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function evaluateTransactionInvariant(
  auth: MockAuthContext | null,
  userId: string,
  txId: string,
  payload: Record<string, unknown>,
  parentUserExists: boolean
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified || auth.uid !== userId) return 'PERMISSION_DENIED';
  if (!VALID_ID_RE.test(txId)) return 'PERMISSION_DENIED';
  if (!parentUserExists) return 'PERMISSION_DENIED';

  const required = [
    'ownerId',
    'id',
    'date',
    'displayDate',
    'year',
    'month',
    'sheetName',
    'trcd',
    'trcdnm',
    'refNo',
    'description',
    'debit',
    'credit',
    'balance',
    'beforeBalance',
    'category',
    'isUnclear',
    'createdAt',
    'updatedAt'
  ];
  const allowed = new Set([...required, 'trTime', 'manualOverride', 'sortIndex']);
  const keys = Object.keys(payload);
  if (!required.every((k) => k in payload) || !keys.every((k) => allowed.has(k))) {
    return 'PERMISSION_DENIED';
  }
  if (payload.ownerId !== auth.uid || payload.ownerId !== userId) return 'PERMISSION_DENIED';
  if (typeof payload.id !== 'string' || !VALID_ID_RE.test(payload.id)) return 'PERMISSION_DENIED';
  if (typeof payload.description !== 'string' || payload.description.length > 1000) {
    return 'PERMISSION_DENIED';
  }
  if (typeof payload.debit !== 'number' || payload.debit < 0) return 'PERMISSION_DENIED';
  if (typeof payload.credit !== 'number' || payload.credit < 0) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

export const DIRTY_DOZEN_CASES: Array<{ name: string; run: () => 'ALLOW' | 'PERMISSION_DENIED' }> = [
  {
    name: '1. Unauthenticated write',
    run: () => evaluateTransactionInvariant(null, 'u1', 'tx_1', { ownerId: 'u1' }, true)
  },
  {
    name: '2. Cross-tenant write',
    run: () => evaluateTransactionInvariant({ uid: 'u2', emailVerified: true }, 'u1', 'tx_1', { ownerId: 'u1' }, true)
  },
  {
    name: '3. Identity spoofing ownerId',
    run: () => evaluateTransactionInvariant({ uid: 'u1', emailVerified: true }, 'u1', 'tx_1', { ownerId: 'u2' }, true)
  },
  {
    name: '4. Unverified email write',
    run: () => evaluateTransactionInvariant({ uid: 'u1', emailVerified: false }, 'u1', 'tx_1', { ownerId: 'u1' }, true)
  },
  {
    name: '5. Shadow field injection (isAdmin)',
    run: () =>
      evaluateTransactionInvariant(
        { uid: 'u1', emailVerified: true },
        'u1',
        'tx_1',
        {
          ownerId: 'u1',
          id: 'tx_1',
          date: '2025-01-01',
          displayDate: '01/01/2025',
          year: 2025,
          month: 1,
          sheetName: '2025',
          trcd: 'X101',
          trcdnm: 'CK',
          refNo: '1',
          description: 'Test',
          debit: 0,
          credit: 1000,
          balance: 1000,
          beforeBalance: 0,
          category: 'Lương',
          isUnclear: false,
          createdAt: 'SERVER_TIME',
          updatedAt: 'SERVER_TIME',
          isAdmin: true
        },
        true
      )
  },
  {
    name: '6. ID poisoning (invalid characters)',
    run: () => evaluateTransactionInvariant({ uid: 'u1', emailVerified: true }, 'u1', 'bad id space!', { ownerId: 'u1' }, true)
  },
  {
    name: '7. Oversized description (>1000 chars)',
    run: () =>
      evaluateTransactionInvariant(
        { uid: 'u1', emailVerified: true },
        'u1',
        'tx_1',
        {
          ownerId: 'u1',
          id: 'tx_1',
          date: '2025-01-01',
          displayDate: '01/01/2025',
          year: 2025,
          month: 1,
          sheetName: '2025',
          trcd: 'X101',
          trcdnm: 'CK',
          refNo: '1',
          description: 'x'.repeat(1005),
          debit: 0,
          credit: 1000,
          balance: 1000,
          beforeBalance: 0,
          category: 'Lương',
          isUnclear: false,
          createdAt: 'SERVER_TIME',
          updatedAt: 'SERVER_TIME'
        },
        true
      )
  },
  {
    name: '8. Negative debit amount',
    run: () =>
      evaluateTransactionInvariant(
        { uid: 'u1', emailVerified: true },
        'u1',
        'tx_1',
        {
          ownerId: 'u1',
          id: 'tx_1',
          date: '2025-01-01',
          displayDate: '01/01/2025',
          year: 2025,
          month: 1,
          sheetName: '2025',
          trcd: 'X101',
          trcdnm: 'CK',
          refNo: '1',
          description: 'Test',
          debit: -500,
          credit: 0,
          balance: 1000,
          beforeBalance: 1500,
          category: 'Khác',
          isUnclear: false,
          createdAt: 'SERVER_TIME',
          updatedAt: 'SERVER_TIME'
        },
        true
      )
  },
  {
    name: '9. Missing required timestamp fields',
    run: () =>
      evaluateTransactionInvariant(
        { uid: 'u1', emailVerified: true },
        'u1',
        'tx_1',
        { ownerId: 'u1', id: 'tx_1', debit: 0, credit: 100 },
        true
      )
  },
  {
    name: '10. Invalid document id in body',
    run: () =>
      evaluateTransactionInvariant(
        { uid: 'u1', emailVerified: true },
        'u1',
        'tx_1',
        {
          ownerId: 'u1',
          id: 'bad/id',
          date: '2025-01-01',
          displayDate: '01/01/2025',
          year: 2025,
          month: 1,
          sheetName: '2025',
          trcd: 'X101',
          trcdnm: 'CK',
          refNo: '1',
          description: 'Test',
          debit: 0,
          credit: 1000,
          balance: 1000,
          beforeBalance: 0,
          category: 'Lương',
          isUnclear: false,
          createdAt: 'SERVER_TIME',
          updatedAt: 'SERVER_TIME'
        },
        true
      )
  },
  {
    name: '11. Wrong type credit string',
    run: () =>
      evaluateTransactionInvariant(
        { uid: 'u1', emailVerified: true },
        'u1',
        'tx_1',
        {
          ownerId: 'u1',
          id: 'tx_1',
          date: '2025-01-01',
          displayDate: '01/01/2025',
          year: 2025,
          month: 1,
          sheetName: '2025',
          trcd: 'X101',
          trcdnm: 'CK',
          refNo: '1',
          description: 'Test',
          debit: 0,
          credit: '1000',
          balance: 1000,
          beforeBalance: 0,
          category: 'Lương',
          isUnclear: false,
          createdAt: 'SERVER_TIME',
          updatedAt: 'SERVER_TIME'
        },
        true
      )
  },
  {
    name: '12. Orphaned subcollection write (parent user missing)',
    run: () =>
      evaluateTransactionInvariant(
        { uid: 'u1', emailVerified: true },
        'u1',
        'tx_1',
        {
          ownerId: 'u1',
          id: 'tx_1',
          date: '2025-01-01',
          displayDate: '01/01/2025',
          year: 2025,
          month: 1,
          sheetName: '2025',
          trcd: 'X101',
          trcdnm: 'CK',
          refNo: '1',
          description: 'Test',
          debit: 0,
          credit: 1000,
          balance: 1000,
          beforeBalance: 0,
          category: 'Lương',
          isUnclear: false,
          createdAt: 'SERVER_TIME',
          updatedAt: 'SERVER_TIME'
        },
        false
      )
  }
];
