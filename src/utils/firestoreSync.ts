import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { StatementSummaryMetadata, TagRule, TransactionRecord } from '../types/ipcas';
import { mergeDefaultTagRules, normalizeVietnamese } from './ipcasClassifier';

export function sanitizeDocId(rawId: string, fallbackPrefix = 'item'): string {
  const ascii = normalizeVietnamese(String(rawId || ''))
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const base = ascii || fallbackPrefix;
  return base.slice(0, 128);
}

export async function ensureUserProfile(user: User): Promise<void> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const safeEmail = (user.email || `${user.uid}@user.local`).slice(0, 256);
  const safeDisplayName = user.displayName ? user.displayName.slice(0, 128) : undefined;

  if (!snap.exists()) {
    try {
      await setDoc(userRef, {
        ownerId: user.uid,
        email: safeEmail,
        ...(safeDisplayName ? { displayName: safeDisplayName } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
  } else {
    const existing = snap.data();
    if (existing.email !== safeEmail || existing.displayName !== safeDisplayName) {
      try {
        await updateDoc(userRef, {
          email: safeEmail,
          ...(safeDisplayName ? { displayName: safeDisplayName } : {}),
          updatedAt: serverTimestamp()
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, userPath);
      }
    }
  }
}

function buildTransactionPayload(
  userId: string,
  tx: TransactionRecord,
  safeId: string,
  sortIndex: number
) {
  const safeYear = Number.isFinite(tx.year)
    ? Math.max(1990, Math.min(2100, Math.trunc(tx.year)))
    : new Date().getFullYear();
  const safeMonth = Number.isFinite(tx.month)
    ? Math.max(1, Math.min(12, Math.trunc(tx.month)))
    : 1;

  return {
    ownerId: userId,
    id: safeId,
    date: String(tx.date || `${safeYear}-01-01`).slice(0, 20),
    displayDate: String(tx.displayDate || `01/01/${safeYear}`).slice(0, 20),
    year: safeYear,
    month: safeMonth,
    sheetName: String(tx.sheetName || '').slice(0, 128),
    trcd: String(tx.trcd || '').slice(0, 32),
    trcdnm: String(tx.trcdnm || '').slice(0, 128),
    refNo: String(tx.refNo || safeId).slice(0, 128),
    description: String(tx.description || '').slice(0, 1000),
    debit: Math.max(0, Number.isFinite(tx.debit) ? Number(tx.debit) : 0),
    credit: Math.max(0, Number.isFinite(tx.credit) ? Number(tx.credit) : 0),
    balance: Number.isFinite(tx.balance) ? Number(tx.balance) : 0,
    beforeBalance: Number.isFinite(tx.beforeBalance) ? Number(tx.beforeBalance) : 0,
    ...(tx.trTime ? { trTime: String(tx.trTime).slice(0, 32) } : {}),
    category: String(tx.category || 'Chưa phân loại').slice(0, 128) || 'Chưa phân loại',
    isUnclear: Boolean(tx.isUnclear),
    manualOverride: Boolean(tx.manualOverride),
    sortIndex: Math.max(0, Math.trunc(sortIndex))
  };
}

function buildRulePayload(userId: string, rule: TagRule, safeId: string) {
  const safeKeywords = Array.isArray(rule.keywords)
    ? rule.keywords
        .map((k) => String(k || '').trim().slice(0, 120))
        .filter(Boolean)
        .slice(0, 100)
    : [];
  const safeDirection: 'IN' | 'OUT' | 'BOTH' =
    rule.direction === 'IN' || rule.direction === 'OUT' || rule.direction === 'BOTH'
      ? rule.direction
      : 'BOTH';

  return {
    ownerId: userId,
    id: safeId,
    category: String(rule.category || 'Chưa phân loại').slice(0, 128) || 'Chưa phân loại',
    keywords: safeKeywords,
    direction: safeDirection,
    priority: Math.max(0, Math.min(1000, Math.trunc(Number(rule.priority) || 50))),
    description: String(rule.description || '').slice(0, 500),
    isCustom: Boolean(rule.isCustom)
  };
}

export async function syncFullLedgerToCloud(
  user: User,
  transactions: TransactionRecord[],
  rules: TagRule[],
  metadata: StatementSummaryMetadata,
  hasCustomImport: boolean,
  options?: { replaceTransactions?: boolean }
): Promise<TransactionRecord[]> {
  await ensureUserProfile(user);

  const uid = user.uid;
  const txCollectionPath = `users/${uid}/transactions`;
  const rulesCollectionPath = `users/${uid}/rules`;
  const metaDocPath = `users/${uid}/ledger/state`;

  // Ensure every transaction has a unique, rule-safe ID
  const seenTxIds = new Set<string>();
  const normalizedTxs: TransactionRecord[] = transactions.map((tx, idx) => {
    let candidate = sanitizeDocId(tx.id || `tx_${idx}`, `tx_${idx}`);
    if (seenTxIds.has(candidate)) {
      const suffix = `_${idx}`;
      candidate = `${candidate.slice(0, 128 - suffix.length)}${suffix}`;
    }
    seenTxIds.add(candidate);
    return candidate === tx.id ? tx : { ...tx, id: candidate };
  });

  // Read existing doc IDs to distinguish create vs update (preserving createdAt)
  let existingTxIds = new Set<string>();
  try {
    const txSnap = await getDocs(
      query(collection(db, 'users', uid, 'transactions'), where('ownerId', '==', uid))
    );
    existingTxIds = new Set(txSnap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, txCollectionPath);
  }

  let existingRuleIds = new Set<string>();
  try {
    const ruleSnap = await getDocs(
      query(collection(db, 'users', uid, 'rules'), where('ownerId', '==', uid))
    );
    existingRuleIds = new Set(ruleSnap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, rulesCollectionPath);
  }

  // Batch operations (limit 400 per commit to stay safely under 500)
  // Write rules first so newly created/updated #Tags commit in Batch 1 immediately
  type OpFn = (batch: ReturnType<typeof writeBatch>) => void;
  const ops: OpFn[] = [];

  const nextRuleIds = new Set<string>();
  rules.forEach((rule, idx) => {
    const safeRuleId = sanitizeDocId(rule.id || `rule_${idx}`, `rule_${idx}`);
    nextRuleIds.add(safeRuleId);
    const ref = doc(db, 'users', uid, 'rules', safeRuleId);
    const payload = buildRulePayload(uid, rule, safeRuleId);
    if (existingRuleIds.has(safeRuleId)) {
      ops.push((batch) =>
        batch.update(ref, {
          keywords: payload.keywords,
          direction: payload.direction,
          priority: payload.priority,
          description: payload.description,
          updatedAt: serverTimestamp()
        })
      );
    } else {
      ops.push((batch) =>
        batch.set(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        })
      );
    }
  });

  existingRuleIds.forEach((oldRuleId) => {
    if (!nextRuleIds.has(oldRuleId)) {
      const ref = doc(db, 'users', uid, 'rules', oldRuleId);
      ops.push((batch) => batch.delete(ref));
    }
  });

  if (options?.replaceTransactions) {
    existingTxIds.forEach((oldId) => {
      if (!seenTxIds.has(oldId)) {
        const ref = doc(db, 'users', uid, 'transactions', oldId);
        ops.push((batch) => batch.delete(ref));
      }
    });
  }

  normalizedTxs.forEach((tx, idx) => {
    const ref = doc(db, 'users', uid, 'transactions', tx.id);
    const payload = buildTransactionPayload(uid, tx, tx.id, idx);
    if (existingTxIds.has(tx.id)) {
      const { ownerId: _o, id: _i, ...updatable } = payload;
      ops.push((batch) =>
        batch.update(ref, {
          ...updatable,
          updatedAt: serverTimestamp()
        })
      );
    } else {
      ops.push((batch) =>
        batch.set(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        })
      );
    }
  });

  for (let i = 0; i < ops.length; i += 400) {
    const chunk = ops.slice(i, i + 400);
    const batch = writeBatch(db);
    chunk.forEach((fn) => fn(batch));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, txCollectionPath);
    }
  }

  // Update or create ledger/state last so listeners see all transactions in place
  const metaRef = doc(db, 'users', uid, 'ledger', 'state');
  try {
    const metaSnap = await getDoc(metaRef);
    const metaFields = {
      currency: String(metadata.currency || 'VND').slice(0, 16),
      statementPeriod: String(metadata.statementPeriod || 'Chưa có dữ liệu sao kê').slice(0, 160),
      lastUpdated: String(metadata.lastUpdated || new Date().toLocaleDateString('vi-VN')).slice(0, 64),
      hasCustomImport: Boolean(hasCustomImport),
      updatedAt: serverTimestamp()
    };

    if (metaSnap.exists()) {
      await updateDoc(metaRef, metaFields);
    } else {
      await setDoc(metaRef, {
        ownerId: uid,
        ...metaFields,
        createdAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, metaDocPath);
  }

  return normalizedTxs;
}

export async function syncSingleTransactionCategoryToCloud(
  user: User,
  tx: TransactionRecord,
  newCategory: string
): Promise<boolean> {
  const uid = user.uid;
  const safeId = sanitizeDocId(tx.id);
  const txPath = `users/${uid}/transactions/${safeId}`;
  const txRef = doc(db, 'users', uid, 'transactions', safeId);

  try {
    const snap = await getDoc(txRef);
    if (!snap.exists()) {
      return false;
    }
    await updateDoc(txRef, {
      category: String(newCategory || 'Chưa phân loại').slice(0, 128) || 'Chưa phân loại',
      isUnclear: false,
      manualOverride: true,
      updatedAt: serverTimestamp()
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, txPath);
  }
}

export async function clearAllCloudTransactions(user: User): Promise<void> {
  await ensureUserProfile(user);
  const uid = user.uid;
  const txCollectionPath = `users/${uid}/transactions`;
  const metaDocPath = `users/${uid}/ledger/state`;

  let existingTxIds: string[] = [];
  try {
    const txSnap = await getDocs(
      query(collection(db, 'users', uid, 'transactions'), where('ownerId', '==', uid))
    );
    existingTxIds = txSnap.docs.map((d) => d.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, txCollectionPath);
  }

  for (let i = 0; i < existingTxIds.length; i += 400) {
    const chunk = existingTxIds.slice(i, i + 400);
    const batch = writeBatch(db);
    chunk.forEach((txId) => {
      batch.delete(doc(db, 'users', uid, 'transactions', txId));
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, txCollectionPath);
    }
  }

  const metaRef = doc(db, 'users', uid, 'ledger', 'state');
  try {
    const metaSnap = await getDoc(metaRef);
    const emptyMetaFields = {
      currency: 'VND',
      statementPeriod: 'Chưa có dữ liệu sao kê. Vui lòng bấm "Load file" để nạp file Excel.',
      lastUpdated: new Date().toLocaleDateString('vi-VN'),
      hasCustomImport: false,
      updatedAt: serverTimestamp()
    };
    if (metaSnap.exists()) {
      await updateDoc(metaRef, emptyMetaFields);
    } else {
      await setDoc(metaRef, {
        ownerId: uid,
        ...emptyMetaFields,
        createdAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, metaDocPath);
  }
}

export async function ensureLegacyCloudDataPurged(user: User): Promise<boolean> {
  const uid = user.uid;
  const resetDocId = 'reset_20261208';
  const resetPath = `users/${uid}/ledger/${resetDocId}`;
  const resetRef = doc(db, 'users', uid, 'ledger', resetDocId);

  let resetSnap;
  try {
    resetSnap = await getDoc(resetRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, resetPath);
  }

  if (resetSnap.exists()) {
    return false;
  }

  await clearAllCloudTransactions(user);

  try {
    await setDoc(resetRef, {
      ownerId: uid,
      currency: 'VND',
      statementPeriod: 'PURGE_LEGACY_20261208',
      lastUpdated: new Date().toLocaleDateString('vi-VN'),
      hasCustomImport: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, resetPath);
  }

  return true;
}

export async function syncRulesToCloud(user: User, rules: TagRule[]): Promise<void> {
  await ensureUserProfile(user);
  const uid = user.uid;
  const rulesPath = `users/${uid}/rules`;

  let existingRuleIds = new Set<string>();
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'rules'), where('ownerId', '==', uid))
    );
    existingRuleIds = new Set(snap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, rulesPath);
  }

  const batch = writeBatch(db);
  const nextIds = new Set<string>();

  rules.forEach((rule, idx) => {
    const safeRuleId = sanitizeDocId(rule.id || `rule_${idx}`, `rule_${idx}`);
    nextIds.add(safeRuleId);
    const ref = doc(db, 'users', uid, 'rules', safeRuleId);
    const payload = buildRulePayload(uid, rule, safeRuleId);
    if (existingRuleIds.has(safeRuleId)) {
      batch.update(ref, {
        keywords: payload.keywords,
        direction: payload.direction,
        priority: payload.priority,
        description: payload.description,
        updatedAt: serverTimestamp()
      });
    } else {
      batch.set(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
  });

  existingRuleIds.forEach((oldId) => {
    if (!nextIds.has(oldId)) {
      batch.delete(doc(db, 'users', uid, 'rules', oldId));
    }
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, rulesPath);
  }
}

export interface CloudLedgerSnapshot {
  metaExists: boolean;
  hasCustomImport: boolean;
  metadata: StatementSummaryMetadata | null;
  transactions: TransactionRecord[];
  rules: TagRule[];
}

export function subscribeCloudLedger(
  user: User,
  onUpdate: (snapshot: CloudLedgerSnapshot) => void
): Unsubscribe {
  const uid = user.uid;
  let metaLoaded = false;
  let txLoaded = false;
  let rulesLoaded = false;

  let metaExists = false;
  let hasCustomImport = false;
  let metadata: StatementSummaryMetadata | null = null;
  let transactions: TransactionRecord[] = [];
  let rules: TagRule[] = [];

  const emitIfReady = () => {
    if (!metaLoaded || !txLoaded || !rulesLoaded) return;
    onUpdate({
      metaExists,
      hasCustomImport,
      metadata,
      transactions,
      rules
    });
  };

  const metaRef = doc(db, 'users', uid, 'ledger', 'state');
  const unsubMeta = onSnapshot(
    metaRef,
    (snap) => {
      metaLoaded = true;
      if (snap.exists()) {
        const d = snap.data();
        metaExists = true;
        hasCustomImport = Boolean(d.hasCustomImport);
        metadata = {
          currency: String(d.currency || 'VND'),
          statementPeriod: String(d.statementPeriod || ''),
          lastUpdated: String(d.lastUpdated || '')
        };
      } else {
        metaExists = false;
        hasCustomImport = false;
        metadata = null;
      }
      emitIfReady();
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${uid}/ledger/state`);
    }
  );

  const txQuery = query(
    collection(db, 'users', uid, 'transactions'),
    where('ownerId', '==', uid)
  );
  const unsubTx = onSnapshot(
    txQuery,
    (snap) => {
      txLoaded = true;
      const rows = snap.docs.map((d) => {
        const data = d.data();
        return {
          sortIndex: typeof data.sortIndex === 'number' ? data.sortIndex : 0,
          record: {
            id: String(data.id || d.id),
            date: String(data.date || ''),
            displayDate: String(data.displayDate || ''),
            year: Number(data.year || new Date().getFullYear()),
            month: Number(data.month || 1),
            sheetName: String(data.sheetName || ''),
            trcd: String(data.trcd || ''),
            trcdnm: String(data.trcdnm || ''),
            refNo: String(data.refNo || ''),
            description: String(data.description || ''),
            debit: Number(data.debit || 0),
            credit: Number(data.credit || 0),
            balance: Number(data.balance || 0),
            beforeBalance: Number(data.beforeBalance || 0),
            trTime: data.trTime ? String(data.trTime) : undefined,
            category: String(data.category || 'Chưa phân loại'),
            isUnclear: Boolean(data.isUnclear),
            manualOverride: Boolean(data.manualOverride)
          } as TransactionRecord
        };
      });
      rows.sort((a, b) => a.sortIndex - b.sortIndex);
      transactions = rows.map((r) => r.record);
      emitIfReady();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${uid}/transactions`);
    }
  );

  const rulesQuery = query(
    collection(db, 'users', uid, 'rules'),
    where('ownerId', '==', uid)
  );
  const unsubRules = onSnapshot(
    rulesQuery,
    (snap) => {
      rulesLoaded = true;
      const loadedRules: TagRule[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          category: String(data.category || 'Chưa phân loại'),
          keywords: Array.isArray(data.keywords) ? data.keywords.map(String) : [],
          direction:
            data.direction === 'IN' || data.direction === 'OUT' || data.direction === 'BOTH'
              ? data.direction
              : 'BOTH',
          priority: typeof data.priority === 'number' ? data.priority : Number(data.priority ?? 50),
          description: String(data.description || ''),
          isCustom: Boolean(data.isCustom)
        };
      });
      loadedRules.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
      rules = loadedRules.length > 0 ? mergeDefaultTagRules(loadedRules) : [];
      emitIfReady();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${uid}/rules`);
    }
  );

  return () => {
    unsubMeta();
    unsubTx();
    unsubRules();
  };
}
