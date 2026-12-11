import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Edit2,
  Filter,
  Fingerprint,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Menu,
  Moon,
  Plus,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
  Wallet,
  X
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import {
  SheetImportSummary,
  StatementSummaryMetadata,
  TagRule,
  TransactionCategory,
  TransactionRecord
} from './types/ipcas';
import {
  DEFAULT_STATEMENT_METADATA,
  DEFAULT_TAG_RULES,
  evaluateTransactionClassification,
  getEffectiveBeforeBalance,
  normalizeVietnamese,
  sortTransactionsChronologically
} from './utils/ipcasClassifier';
import { parseIpcasExcelFiles } from './utils/excelParser';
import {
  clearAllCloudTransactions,
  ensureLegacyCloudDataPurged,
  subscribeCloudLedger,
  syncFullLedgerToCloud,
  syncRulesToCloud,
  syncSingleTransactionCategoryToCloud
} from './utils/firestoreSync';
import {
  detectDeviceAuthLabel,
  isPlatformAuthenticatorSupported,
  loadSecurityConfig,
  registerPasskeyOrFaceId,
  saveSecurityConfig,
  SecurityAuthConfig,
  verifyMasterPassword,
  verifyPasskeyOrFaceId
} from './utils/webauthnAuth';

const STORAGE_KEY_TX = 'saoke_ipcas_transactions_v4';
const STORAGE_KEY_RULES = 'saoke_ipcas_rules_v4';
const STORAGE_KEY_META = 'saoke_ipcas_meta_v4';
const STORAGE_KEY_HAS_IMPORT = 'saoke_ipcas_has_custom_import_v4';

const PINNED_OVERVIEW_TAGS = new Set<string>();

if (typeof window !== 'undefined') {
  try {
    const legacyTxKeys = [
      'saoke_ipcas_transactions_v1',
      'saoke_ipcas_transactions_v2',
      'saoke_ipcas_transactions_v3',
      'saoke_ipcas_meta_v1',
      'saoke_ipcas_meta_v2',
      'saoke_ipcas_meta_v3',
      'saoke_ipcas_has_custom_import_v1',
      'saoke_ipcas_has_custom_import_v2',
      'saoke_ipcas_has_custom_import_v3'
    ];
    legacyTxKeys.forEach((k) => localStorage.removeItem(k));

    if (!localStorage.getItem(STORAGE_KEY_RULES)) {
      const prevRules = localStorage.getItem('saoke_ipcas_rules_v3');
      if (prevRules) {
        localStorage.setItem(STORAGE_KEY_RULES, prevRules);
      }
    }
    ['saoke_ipcas_rules_v1', 'saoke_ipcas_rules_v2', 'saoke_ipcas_rules_v3'].forEach((k) =>
      localStorage.removeItem(k)
    );
  } catch {
    // ignore storage errors
  }
}

const ALLOWED_AUTH_EMAIL = 'linhnk2013@gmail.com';

function isAuthorizedCloudUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.email &&
      user.email.toLowerCase() === ALLOWED_AUTH_EMAIL &&
      user.emailVerified
  );
}

function formatVND(amount: number): string {
  return new Intl.NumberFormat('vi-VN').format(Math.round(amount || 0)) + ' ₫';
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(false);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  const [rules, setRules] = useState<TagRule[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_RULES);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage error
    }
    return DEFAULT_TAG_RULES;
  });

  const [transactions, setTransactions] = useState<TransactionRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_TX);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage error
    }
    return [];
  });

  const [metadata, setMetadata] = useState<StatementSummaryMetadata>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_META);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return DEFAULT_STATEMENT_METADATA;
  });

  const [hasCustomImport, setHasCustomImport] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_HAS_IMPORT) === 'true';
    } catch {
      return false;
    }
  });
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);
  const [isCloudSyncing, setIsCloudSyncing] = useState<boolean>(false);

  const [sheetSummaries, setSheetSummaries] = useState<SheetImportSummary[]>([]);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editingRuleNameInput, setEditingRuleNameInput] = useState<string>('');
  const [editingRuleSettingsId, setEditingRuleSettingsId] = useState<string | null>(null);
  const [editingRuleDirectionInput, setEditingRuleDirectionInput] = useState<'IN' | 'OUT' | 'BOTH'>('OUT');
  const [editingRuleDescriptionInput, setEditingRuleDescriptionInput] = useState<string>('');
  const [deletingRuleTarget, setDeletingRuleTarget] = useState<TagRule | null>(null);
  const [hiddenCategories, setHiddenCategories] = useState<string[]>([]);
  const [selectedTxIds, setSelectedTxIds] = useState<Set<string>>(new Set());
  const [bulkCategoryInput, setBulkCategoryInput] = useState<TransactionCategory>('Chưa phân loại');
  const [draggedTagIndex, setDraggedTagIndex] = useState<number | null>(null);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);

  // Navigation & Filters
  const [activeSection, setActiveSection] = useState<
    'tongquan' | 'chitiet' | 'tag' | 'security'
  >('tongquan');
  const [selectedYear, setSelectedYear] = useState<number | 'ALL'>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<number | 'ALL'>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<
    TransactionCategory | 'ALL'
  >('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [directionFilter, setDirectionFilter] = useState<'ALL' | 'IN' | 'OUT'>('ALL');

  // Upload & Notification status
  const [isParsingExcel, setIsParsingExcel] = useState<boolean>(false);
  const [appendMode, setAppendMode] = useState<boolean>(false);
  const [loadMenuOpen, setLoadMenuOpen] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadMenuRef = useRef<HTMLDivElement | null>(null);

  const latestDataRef = useRef({
    transactions,
    rules,
    metadata,
    hasCustomImport
  });
  latestDataRef.current = {
    transactions,
    rules,
    metadata,
    hasCustomImport
  };
  const initialCloudHandledRef = useRef<string | null>(null);
  const initialAuthResolvedRef = useRef<boolean>(false);
  const pendingRulesWriteCountRef = useRef<number>(0);

  useEffect(() => {
    if (!loadMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (loadMenuRef.current && !loadMenuRef.current.contains(event.target as Node)) {
        setLoadMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLoadMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [loadMenuOpen]);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      const isFirstCheck = !initialAuthResolvedRef.current;
      initialAuthResolvedRef.current = true;

      if (!user) {
        setCloudUser(null);
        initialCloudHandledRef.current = null;
        setIsLocked(true);
        setIsAuthReady(true);
        return;
      }

      if (!isAuthorizedCloudUser(user)) {
        const rejectedEmail = user.email || 'không xác định';
        setCloudUser(null);
        initialCloudHandledRef.current = null;
        setIsLocked(true);
        setAuthMessage(
          `Tài khoản "${rejectedEmail}" không được cấp quyền truy cập`
        );
        try {
          await signOut(auth);
        } catch {
          // ignore signOut error
        }
        setIsAuthReady(true);
        return;
      }

      setCloudUser(user);
      if (isFirstCheck) {
        setIsLocked(false);
      }
      setIsAuthReady(true);
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!cloudUser || !isAuthorizedCloudUser(cloudUser)) return;
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    const initCloudSync = async () => {
      let didPurgeLegacy = false;
      try {
        setIsCloudSyncing(true);
        didPurgeLegacy = await ensureLegacyCloudDataPurged(cloudUser);
        if (cancelled) return;
        if (didPurgeLegacy) {
          setTransactions([]);
          setSheetSummaries([]);
          setMetadata(DEFAULT_STATEMENT_METADATA);
          setHasCustomImport(false);
          latestDataRef.current = {
            ...latestDataRef.current,
            transactions: [],
            metadata: DEFAULT_STATEMENT_METADATA,
            hasCustomImport: false
          };
          try {
            localStorage.removeItem(STORAGE_KEY_TX);
            localStorage.setItem(STORAGE_KEY_HAS_IMPORT, 'false');
          } catch {
            // ignore
          }
        }
      } catch (err) {
        console.error('Legacy cloud purge check error:', err);
      } finally {
        if (!cancelled) setIsCloudSyncing(false);
      }

      if (cancelled) return;

      unsubscribe = subscribeCloudLedger(cloudUser, (snapshot) => {
        const isFirstSyncForUid = initialCloudHandledRef.current !== cloudUser.uid;
        const localState = latestDataRef.current;

        if (isFirstSyncForUid) {
          initialCloudHandledRef.current = cloudUser.uid;
          if (snapshot.metaExists) {
            if (
              pendingRulesWriteCountRef.current === 0 &&
              (snapshot.rules.length > 0 || localState.rules.length === 0)
            ) {
              setRules(snapshot.rules);
            }
            if (snapshot.transactions.length > 0) {
              setTransactions(snapshot.transactions);
              if (snapshot.metadata) setMetadata(snapshot.metadata);
              setHasCustomImport(snapshot.hasCustomImport);
              try {
                localStorage.setItem(STORAGE_KEY_HAS_IMPORT, String(snapshot.hasCustomImport));
              } catch {
                // ignore
              }
              return;
            }
            if (!snapshot.hasCustomImport && localState.hasCustomImport && localState.transactions.length > 0 && !didPurgeLegacy) {
              setIsCloudSyncing(true);
              syncFullLedgerToCloud(
                cloudUser,
                localState.transactions,
                localState.rules,
                localState.metadata,
                true,
                { replaceTransactions: true }
              )
                .catch((err) => console.error('Upload local Excel to cloud error:', err))
                .finally(() => setIsCloudSyncing(false));
              return;
            }
            setTransactions([]);
            if (snapshot.metadata) setMetadata(snapshot.metadata);
            setHasCustomImport(false);
            try {
              localStorage.setItem(STORAGE_KEY_HAS_IMPORT, 'false');
            } catch {
              // ignore
            }
            return;
          }

          if (!snapshot.metaExists) {
            const effectiveRules =
              snapshot.rules.length > 0 && localState.rules.length === 0
                ? snapshot.rules
                : localState.rules;
            if (
              pendingRulesWriteCountRef.current === 0 &&
              snapshot.rules.length > 0 &&
              localState.rules.length === 0
            ) {
              setRules(snapshot.rules);
            }
            setIsCloudSyncing(true);
            syncFullLedgerToCloud(
              cloudUser,
              localState.transactions,
              effectiveRules,
              localState.metadata,
              localState.hasCustomImport,
              { replaceTransactions: true }
            )
              .catch((err) => {
                console.error('Initial cloud sync error:', err);
              })
              .finally(() => {
                setIsCloudSyncing(false);
              });
            return;
          }
        }

        if (pendingRulesWriteCountRef.current === 0) {
          setRules(snapshot.rules);
        }
        if (snapshot.transactions.length > 0 || !snapshot.hasCustomImport) {
          setTransactions(snapshot.transactions);
        }
        if (snapshot.metadata) {
          setMetadata(snapshot.metadata);
        }
        setHasCustomImport(snapshot.hasCustomImport);
        try {
          localStorage.setItem(STORAGE_KEY_HAS_IMPORT, String(snapshot.hasCustomImport));
        } catch {
          // ignore
        }
      });
    };

    initCloudSync();

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, [cloudUser]);

  const handleCloudSignOut = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      setStatusMessage(
        `Không thể đăng xuất: ${err instanceof Error ? err.message : 'Vui lòng thử lại.'}`
      );
    } finally {
      setCloudUser(null);
      initialCloudHandledRef.current = null;
      setTransactions([]);
      setSheetSummaries([]);
      setMetadata(DEFAULT_STATEMENT_METADATA);
      setHasCustomImport(false);
      setSelectedYear('ALL');
      setSelectedMonth('ALL');
      setSelectedCategory('ALL');
      setSearchQuery('');
      setDirectionFilter('ALL');
      setAuthMessage(null);
      setIsLocked(true);
      try {
        localStorage.removeItem(STORAGE_KEY_TX);
        localStorage.removeItem(STORAGE_KEY_META);
        localStorage.removeItem(STORAGE_KEY_HAS_IMPORT);
      } catch {
        // ignore storage errors
      }
    }
  };

  // Rule Editor & Add Custom Tag State
  const [newKeywordByRule, setNewKeywordByRule] = useState<Record<string, string>>({});
  const [addTagModalOpen, setAddTagModalOpen] = useState<boolean>(false);
  const [newTagName, setNewTagName] = useState<string>('');
  const [newTagDirection, setNewTagDirection] = useState<'IN' | 'OUT' | 'BOTH'>('OUT');
  const [newTagKeywordsInput, setNewTagKeywordsInput] = useState<string>('');
  const [newTagDescription, setNewTagDescription] = useState<string>('');

  // Authentication State (WebAuthn + Firebase Auth gate)
  const [securityConfig, setSecurityConfig] = useState<SecurityAuthConfig>(() =>
    loadSecurityConfig()
  );
  const [isLocked, setIsLocked] = useState<boolean>(true);
  const [unlockPinInput, setUnlockPinInput] = useState<string>('');
  const [failedPinAttempts, setFailedPinAttempts] = useState<number>(0);
  const [pinLockoutUntil, setPinLockoutUntil] = useState<number>(0);
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [isAuthBusy, setIsAuthBusy] = useState<boolean>(false);
  const [biometricSupported, setBiometricSupported] = useState<boolean>(true);
  const deviceAuthLabel = useMemo(() => detectDeviceAuthLabel(), []);

  useEffect(() => {
    isPlatformAuthenticatorSupported().then((supported) => {
      setBiometricSupported(supported);
    });
    // Ensure any legacy stored config is normalized without PIN fields
    saveSecurityConfig(loadSecurityConfig());
  }, []);

  const isAuthenticated = isAuthorizedCloudUser(cloudUser);

  // Automatically lock screen after 5 minutes of user inactivity (mouse move, click, touch, key, scroll)
  useEffect(() => {
    if (!isAuthenticated || isLocked) return;

    const IDLE_LOCK_TIMEOUT_MS = 300_000;
    let timeoutId: number | null = null;
    let lastActivityAt = Date.now();

    const triggerAutoLock = () => {
      setLoadMenuOpen(false);
      setAddTagModalOpen(false);
      setUnlockPinInput('');
      setAuthMessage(null);
      setIsLocked(true);
    };

    const resetIdleTimer = () => {
      lastActivityAt = Date.now();
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
      timeoutId = window.setTimeout(triggerAutoLock, IDLE_LOCK_TIMEOUT_MS);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (Date.now() - lastActivityAt >= IDLE_LOCK_TIMEOUT_MS) {
          triggerAutoLock();
        } else {
          resetIdleTimer();
        }
      }
    };

    const activityEvents: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'click',
      'keydown',
      'touchstart',
      'pointerdown',
      'scroll',
      'wheel'
    ];

    activityEvents.forEach((evt) => {
      window.addEventListener(evt, resetIdleTimer, { capture: true, passive: true });
    });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    resetIdleTimer();

    return () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
      activityEvents.forEach((evt) => {
        window.removeEventListener(evt, resetIdleTimer, { capture: true });
      });
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isAuthenticated, isLocked]);

  const updateSecurityConfig = (next: SecurityAuthConfig) => {
    setSecurityConfig(next);
    saveSecurityConfig(next);
  };

  const handleRegisterFaceIdOrPasskey = async (mode: 'platform' | 'any' = 'platform') => {
    setIsAuthBusy(true);
    setAuthMessage(null);
    const res = await registerPasskeyOrFaceId(mode);

    if (res.success && res.credentialId) {
      const nextCfg: SecurityAuthConfig = {
        ...securityConfig,
        enabled: true,
        credentialId: res.credentialId,
        registeredRpId: res.registeredRpId,
        registeredDeviceLabel: res.deviceLabel,
        updatedAt: new Date().toLocaleString('vi-VN')
      };
      updateSecurityConfig(nextCfg);
      setIsAuthBusy(false);
      setStatusMessage(
        `Đã lưu Passkey thành công cho "${res.registeredRpId || window.location.hostname}" (${res.deviceLabel}).`
      );
      setTimeout(() => setStatusMessage(null), 5000);
    } else {
      setIsAuthBusy(false);
      setAuthMessage(
        res.error ||
          'Trình duyệt hiện tại chặn hộp thoại Passkey trong khung nhúng. Bạn có thể mở khóa trực tiếp bằng mật khẩu.'
      );
    }
  };

  const handleGoogleSignIn = async () => {
    setIsAuthBusy(true);
    setAuthMessage(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        if (isAuthorizedCloudUser(cred.user)) {
          setCloudUser(cred.user);
          setIsLocked(false);
          setStatusMessage('Đã đăng nhập và mở khóa thành công.');
          setTimeout(() => setStatusMessage(null), 4000);
        } else {
          setAuthMessage(
            `Tài khoản "${cred.user.email || 'không xác định'}" không được cấp quyền truy cập`
          );
          await signOut(auth);
          setCloudUser(null);
          setIsLocked(true);
        }
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-blocked') {
        setAuthMessage(
          'Trình duyệt đang chặn cửa sổ đăng nhập Google. Vui lòng cho phép popup và thử lại.'
        );
      } else if (
        code !== 'auth/popup-closed-by-user' &&
        code !== 'auth/cancelled-popup-request'
      ) {
        setAuthMessage(
          `Không thể đăng nhập Google: ${err instanceof Error ? err.message : 'Vui lòng thử lại.'}`
        );
      }
    } finally {
      setIsAuthBusy(false);
    }
  };

  const handleUnlockWithFaceIdOrPasskey = async () => {
    if (!isAuthorizedCloudUser(cloudUser)) {
      setAuthMessage('Vui lòng đăng nhập Google trước khi sử dụng Passkey.');
      return;
    }
    setIsAuthBusy(true);
    setAuthMessage(null);
    const res = await verifyPasskeyOrFaceId(
      securityConfig.credentialId,
      securityConfig.registeredRpId
    );
    setIsAuthBusy(false);

    if (res.success) {
      setIsLocked(false);
      setUnlockPinInput('');
      setFailedPinAttempts(0);
      setPinLockoutUntil(0);
      setAuthMessage(null);
    } else {
      setAuthMessage(
        res.error ||
          'Không thể xác thực sinh trắc học. Vui lòng thử lại hoặc đăng nhập lại bằng Google.'
      );
    }
  };

  const handleUnlockWithPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthorizedCloudUser(cloudUser)) {
      setAuthMessage('Vui lòng đăng nhập Google trước.');
      return;
    }
    const now = Date.now();
    if (pinLockoutUntil > now) {
      const waitSec = Math.ceil((pinLockoutUntil - now) / 1000);
      setAuthMessage(`Nhập sai quá nhiều lần. Vui lòng thử lại sau ${waitSec} giây.`);
      return;
    }

    setIsAuthBusy(true);
    const isValid = await verifyMasterPassword(unlockPinInput);
    setIsAuthBusy(false);

    if (isValid) {
      setIsLocked(false);
      setUnlockPinInput('');
      setFailedPinAttempts(0);
      setPinLockoutUntil(0);
      setAuthMessage(null);
    } else {
      const nextAttempts = failedPinAttempts + 1;
      setFailedPinAttempts(nextAttempts);
      if (nextAttempts >= 5) {
        setPinLockoutUntil(Date.now() + 30000);
        setFailedPinAttempts(0);
        setAuthMessage('Đã nhập sai 5 lần liên tiếp. Tạm khóa thử mật khẩu trong 30 giây.');
      } else {
        setAuthMessage(`Mật khẩu không chính xác (${nextAttempts}/5 lần thử).`);
      }
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_RULES, JSON.stringify(rules));
    } catch {
      // ignore quota error
    }
  }, [rules]);

  useEffect(() => {
    if (!isAuthorizedCloudUser(cloudUser)) return;
    try {
      localStorage.setItem(STORAGE_KEY_TX, JSON.stringify(transactions));
      localStorage.setItem(STORAGE_KEY_META, JSON.stringify(metadata));
    } catch {
      // ignore quota error
    }
  }, [transactions, metadata, cloudUser]);

  const handleReclassifyAll = (updatedRules: TagRule[] = rules) => {
    const nextTxs = transactions.map((tx) => {
      if (tx.manualOverride) return tx;
      const evalRes = evaluateTransactionClassification(
        tx.description,
        tx.description,
        tx.trcd,
        tx.trcdnm,
        tx.debit,
        tx.credit,
        updatedRules
      );
      return {
        ...tx,
        category: evalRes.category,
        isUnclear: evalRes.isUnclear,
        unclearReason: evalRes.unclearReason,
        suggestion: evalRes.suggestion
      };
    });
    setTransactions(nextTxs);
    const activeUser = cloudUser || auth.currentUser;
    if (activeUser) {
      setIsCloudSyncing(true);
      pendingRulesWriteCountRef.current += 1;
      const syncPromise =
        nextTxs.length === 0
          ? syncRulesToCloud(activeUser, updatedRules)
          : syncFullLedgerToCloud(activeUser, nextTxs, updatedRules, metadata, hasCustomImport);
      syncPromise
        .catch((err) => console.error('Cloud reclassify sync failed:', err))
        .finally(() => {
          pendingRulesWriteCountRef.current = Math.max(0, pendingRulesWriteCountRef.current - 1);
          setIsCloudSyncing(false);
        });
    }
    setStatusMessage('Đã cập nhật và tự động gán lại #Tag cho toàn bộ giao dịch sao kê.');
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const handleExcelFilesUpload = async (fileList: FileList) => {
    setIsParsingExcel(true);
    setStatusMessage(null);
    try {
      const result = await parseIpcasExcelFiles(
        fileList,
        rules,
        transactions,
        sheetSummaries,
        appendMode
      );
      if (result.transactions.length === 0) {
        setStatusMessage(
          'Không tìm thấy dòng giao dịch hợp lệ trong file. Hãy kiểm tra lại định dạng cột trdt / rem / acctccyamt.'
        );
      } else {
        setTransactions(result.transactions);
        setSheetSummaries(result.sheetSummaries);
        setMetadata(result.metadata);
        setHasCustomImport(true);
        try {
          localStorage.setItem(STORAGE_KEY_HAS_IMPORT, 'true');
        } catch {
          // ignore
        }
        setSelectedYear('ALL');
        setSelectedMonth('ALL');
        setSelectedCategory('ALL');

        const activeUser = cloudUser || auth.currentUser;
        if (activeUser) {
          initialCloudHandledRef.current = activeUser.uid;
          setIsCloudSyncing(true);
          try {
            const syncedTxs = await syncFullLedgerToCloud(
              activeUser,
              result.transactions,
              rules,
              result.metadata,
              true,
              { replaceTransactions: !appendMode }
            );
            setTransactions(syncedTxs);
            setStatusMessage(
              `Đã phân tích và lưu dữ liệu ${syncedTxs.length.toLocaleString('vi-VN')} giao dịch (${result.sheetSummaries.length} sheet)`
            );
          } catch (syncErr) {
            setStatusMessage(
              `Đã nạp ${result.transactions.length.toLocaleString('vi-VN')} giao dịch trên máy này, nhưng gặp lỗi khi lưu lên Firestore (saoke): ${syncErr instanceof Error ? syncErr.message : ''}`
            );
          } finally {
            setIsCloudSyncing(false);
          }
        } else {
          setStatusMessage(
            `Đã phân tích ${result.transactions.length.toLocaleString('vi-VN')} giao dịch từ ${result.sheetSummaries.length} sheet (chưa có phiên Google để lưu lên Firestore saoke).`
          );
        }
      }
    } catch (err) {
      setStatusMessage(
        `Lỗi khi đọc file sao kê: ${err instanceof Error ? err.message : 'Định dạng không hợp lệ'}`
      );
    } finally {
      setIsParsingExcel(false);
    }
  };

  const handleClearAllTransactions = async () => {
    setLoadMenuOpen(false);
    setTransactions([]);
    setMetadata(DEFAULT_STATEMENT_METADATA);
    setSheetSummaries([]);
    setHasCustomImport(false);
    try {
      localStorage.removeItem(STORAGE_KEY_TX);
      localStorage.setItem(STORAGE_KEY_HAS_IMPORT, 'false');
    } catch {
      // ignore
    }
    setSelectedYear('ALL');
    setSelectedMonth('ALL');
    setSelectedCategory('ALL');
    setDirectionFilter('ALL');
    setSearchQuery('');
    const activeUser = cloudUser || auth.currentUser;
    if (activeUser) {
      setIsCloudSyncing(true);
      try {
        await clearAllCloudTransactions(activeUser);
        setStatusMessage('Đã xóa toàn bộ dữ liệu Excel trên thiết bị và trên Firestore (saoke).');
      } catch (err) {
        setStatusMessage(
          `Đã xóa dữ liệu trên máy, nhưng gặp lỗi khi xóa trên Firestore: ${err instanceof Error ? err.message : ''}`
        );
      } finally {
        setIsCloudSyncing(false);
      }
    } else {
      setStatusMessage('Đã xóa toàn bộ dữ liệu Excel trên thiết bị.');
    }
    setTimeout(() => setStatusMessage(null), 4500);
  };

  const handleManualCategoryChange = (txId: string, newCat: TransactionCategory) => {
    const targetTx = transactions.find((t) => t.id === txId);
    const nextTxs = transactions.map((tx) =>
      tx.id === txId
        ? {
            ...tx,
            category: newCat,
            isUnclear: false,
            manualOverride: true
          }
        : tx
    );
    setTransactions(nextTxs);
    const activeUser = cloudUser || auth.currentUser;
    if (activeUser && targetTx) {
      syncSingleTransactionCategoryToCloud(activeUser, targetTx, newCat)
        .then((updated) => {
          if (!updated) {
            return syncFullLedgerToCloud(activeUser, nextTxs, rules, metadata, hasCustomImport);
          }
          return undefined;
        })
        .catch((err) => console.error('Cloud category update failed:', err));
    }
  };

  const handleBulkCategoryChange = (targetCategory: TransactionCategory) => {
    const selectedIdsInView = new Set(filteredTransactions.filter((t) => selectedTxIds.has(t.id)).map((t) => t.id));
    if (selectedIdsInView.size === 0) return;
    const nextTxs = transactions.map((tx) => {
      if (selectedIdsInView.has(tx.id)) {
        return {
          ...tx,
          category: targetCategory,
          isUnclear: false,
          manualOverride: true
        };
      }
      return tx;
    });
    setTransactions(nextTxs);
    const count = selectedIdsInView.size;
    setSelectedTxIds((prev) => {
      const next = new Set(prev);
      for (const id of selectedIdsInView) next.delete(id);
      return next;
    });
    const activeUser = cloudUser || auth.currentUser;
    if (activeUser) {
      setIsCloudSyncing(true);
      pendingRulesWriteCountRef.current += 1;
      syncFullLedgerToCloud(activeUser, nextTxs, rules, metadata, hasCustomImport)
        .catch((err) => console.error('Cloud bulk category update failed:', err))
        .finally(() => {
          pendingRulesWriteCountRef.current = Math.max(0, pendingRulesWriteCountRef.current - 1);
          setIsCloudSyncing(false);
        });
    }
    setStatusMessage(`Đã chuyển ${count} giao dịch sang #Tag "${targetCategory}".`);
    setTimeout(() => setStatusMessage(null), 4500);
  };

  const handleAddKeyword = (ruleId: string) => {
    const rawKw = (newKeywordByRule[ruleId] || '').trim().toLowerCase();
    if (!rawKw) return;

    const updated = rules.map((r) => {
      if (r.id !== ruleId) return r;
      if (r.keywords.includes(rawKw)) return r;
      return { ...r, keywords: [...r.keywords, rawKw] };
    });
    setRules(updated);
    setNewKeywordByRule((prev) => ({ ...prev, [ruleId]: '' }));
    handleReclassifyAll(updated);
  };

  const allCategories = useMemo<TransactionCategory[]>(() => {
    const list: string[] = [];
    const seen = new Set<string>();
    rules.forEach((r) => {
      const cat = (r.category || '').trim();
      const key = cat.toLocaleLowerCase('vi-VN');
      if (cat && key !== 'chưa phân loại' && !seen.has(key)) {
        seen.add(key);
        list.push(cat);
      }
    });
    return list;
  }, [rules]);

  const visibleCategories = useMemo(
    () => allCategories.filter((cat) => !hiddenCategories.includes(cat)),
    [allCategories, hiddenCategories]
  );

  const handleCommitTagDrop = (fromIdx: number, insertIdx: number) => {
    if (
      Number.isNaN(fromIdx) ||
      fromIdx < 0 ||
      fromIdx >= visibleCategories.length ||
      insertIdx < 0 ||
      insertIdx > visibleCategories.length
    ) {
      setDraggedTagIndex(null);
      setDropTargetIndex(null);
      return;
    }

    const adjustedInsertIdx = insertIdx > fromIdx ? insertIdx - 1 : insertIdx;
    if (fromIdx === adjustedInsertIdx) {
      setDraggedTagIndex(null);
      setDropTargetIndex(null);
      return;
    }

    const oldRulesMap = new Map(rules.map((r) => [r.category, r]));
    const restRules = rules.filter((r) => !visibleCategories.includes(r.category));
    const newVisibleOrder = [...visibleCategories];
    const [moved] = newVisibleOrder.splice(fromIdx, 1);
    newVisibleOrder.splice(adjustedInsertIdx, 0, moved);

    const reorderedRules = [
      ...(newVisibleOrder.map((c) => oldRulesMap.get(c)).filter(Boolean) as TagRule[]),
      ...restRules
    ].map((rule, idx) => ({
      ...rule,
      priority: Math.max(0, 999 - idx)
    }));
    setRules(reorderedRules);
    setDraggedTagIndex(null);
    setDropTargetIndex(null);

    const activeUser = cloudUser || auth.currentUser;
    if (activeUser) {
      pendingRulesWriteCountRef.current += 1;
      syncRulesToCloud(activeUser, reorderedRules)
        .catch((err) => console.error('Cloud rules reorder failed:', err))
        .finally(() => {
          pendingRulesWriteCountRef.current = Math.max(0, pendingRulesWriteCountRef.current - 1);
        });
    }
  };

  const handleOpenAddTagModal = () => {
    setNewTagName('');
    setNewTagDirection('OUT');
    setNewTagKeywordsInput('');
    setNewTagDescription('');
    setAddTagModalOpen(true);
  };

  const handleCreateCustomTag = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = newTagName.trim();
    if (!cleanedName) return;

    const cleanedKey = cleanedName.toLocaleLowerCase('vi-VN');
    const existing = rules.find(
      (r) => (r.category || '').trim().toLocaleLowerCase('vi-VN') === cleanedKey
    );
    const parsedKeywords = newTagKeywordsInput
      .split(/[,;\n]/)
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);
    const fallbackKw = normalizeVietnamese(cleanedName);
    const finalKeywords = Array.from(
      new Set(parsedKeywords.length > 0 ? parsedKeywords : fallbackKw ? [fallbackKw] : [])
    );

    let updatedRules: TagRule[];
    if (existing) {
      updatedRules = rules.map((r) =>
        r.id === existing.id
          ? {
              ...r,
              direction: newTagDirection,
              keywords: Array.from(new Set([...r.keywords, ...finalKeywords])),
              description: newTagDescription.trim() || r.description
            }
          : r
      );
    } else {
      const newRule: TagRule = {
        id: `rule-custom-${Date.now()}`,
        category: cleanedName,
        keywords: finalKeywords,
        direction: newTagDirection,
        priority: 97,
        description: newTagDescription.trim().slice(0, 500),
        isCustom: true
      };
      updatedRules = [newRule, ...rules].map((rule, idx) => ({
        ...rule,
        priority: Math.max(0, 999 - idx)
      }));
    }

    const targetCategory = existing ? existing.category : cleanedName;
    setHiddenCategories((prev) =>
      prev.filter((c) => c.trim().toLocaleLowerCase('vi-VN') !== cleanedKey)
    );
    setRules(updatedRules);
    handleReclassifyAll(updatedRules);
    setSelectedCategory(targetCategory);
    setAddTagModalOpen(false);
    setStatusMessage(`Đã thêm #Tag "${cleanedName}".`);
    setTimeout(() => setStatusMessage(null), 4500);
  };

  const handleDeleteCustomTag = (ruleId: string) => {
    const target = rules.find((r) => r.id === ruleId);
    if (!target) return;
    const updated = rules.filter((r) => r.id !== ruleId);
    setRules(updated);
    if (selectedCategory === target.category) {
      setSelectedCategory('ALL');
    }
    handleReclassifyAll(updated);
    setDeletingRuleTarget(null);
    setStatusMessage(`Đã xóa #Tag "${target.category}".`);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const handleRemoveKeyword = (ruleId: string, kwToRemove: string) => {
    const updated = rules.map((r) => {
      if (r.id !== ruleId) return r;
      return { ...r, keywords: r.keywords.filter((k) => k !== kwToRemove) };
    });
    setRules(updated);
    handleReclassifyAll(updated);
  };

  const handleSaveRuleCategory = (ruleId: string) => {
    const newName = editingRuleNameInput.trim();
    if (!newName) {
      setEditingRuleId(null);
      return;
    }
    const oldRule = rules.find((r) => r.id === ruleId);
    if (!oldRule) return;
    const oldCat = oldRule.category;

    const updatedRules = rules.map((r) =>
      r.id === ruleId ? { ...r, id: `rule-custom-${Date.now()}`, category: newName } : r
    );
    setRules(updatedRules);

    // Also update transactions that had the old category (if manual override or matching category)
    const nextTxs = transactions.map((t) => {
      if (t.category === oldCat) {
        return { ...t, category: newName };
      }
      return t;
    });
    setTransactions(nextTxs);

    setHiddenCategories((prev) =>
      prev.filter(
        (c) =>
          c.trim().toLocaleLowerCase('vi-VN') !== newName.toLocaleLowerCase('vi-VN') &&
          c !== oldCat
      )
    );
    if (selectedCategory === oldCat) {
      setSelectedCategory(newName);
    }

    const activeUser = cloudUser || auth.currentUser;
    if (activeUser) {
      pendingRulesWriteCountRef.current += 1;
      syncFullLedgerToCloud(activeUser, nextTxs, updatedRules, metadata, hasCustomImport)
        .catch((err) => console.error('Cloud ledger sync failed:', err))
        .finally(() => {
          pendingRulesWriteCountRef.current = Math.max(0, pendingRulesWriteCountRef.current - 1);
        });
    }

    setEditingRuleId(null);
    setStatusMessage(`Đã đổi tên #Tag từ "${oldCat}" thành "${newName}".`);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const handleSaveRuleSettings = (ruleId: string) => {
    const targetRule = rules.find((r) => r.id === ruleId);
    if (!targetRule) {
      setEditingRuleSettingsId(null);
      return;
    }

    const nextDescription = editingRuleDescriptionInput.trim().slice(0, 500);
    const needsReclassify = targetRule.direction !== editingRuleDirectionInput;

    const updatedRules = rules.map((r) =>
      r.id === ruleId
        ? {
            ...r,
            direction: editingRuleDirectionInput,
            description: nextDescription
          }
        : r
    );

    setRules(updatedRules);
    setEditingRuleSettingsId(null);

    if (needsReclassify) {
      handleReclassifyAll(updatedRules);
    } else {
      const activeUser = cloudUser || auth.currentUser;
      if (activeUser) {
        pendingRulesWriteCountRef.current += 1;
        syncRulesToCloud(activeUser, updatedRules)
          .catch((err) => console.error('Cloud rules note update failed:', err))
          .finally(() => {
            pendingRulesWriteCountRef.current = Math.max(
              0,
              pendingRulesWriteCountRef.current - 1
            );
          });
      }
    }

    const dirLabel =
      editingRuleDirectionInput === 'IN'
        ? 'Tiền vào (+)'
        : editingRuleDirectionInput === 'OUT'
        ? 'Tiền ra (-)'
        : 'Cả 2 chiều';
    setStatusMessage(
      `Đã cập nhật thiết lập #Tag "${targetRule.category}" (${dirLabel}).`
    );
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const availableYears = useMemo(() => {
    const set = new Set<number>();
    transactions.forEach((t) => set.add(t.year));
    return Array.from(set).sort((a, b) => b - a);
  }, [transactions]);

  const availableMonths = useMemo(() => {
    const set = new Set<number>();
    transactions.forEach((t) => {
      if (selectedYear === 'ALL' || t.year === selectedYear) {
        set.add(t.month);
      }
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [transactions, selectedYear]);

  const chronologicalTransactions = useMemo(
    () => sortTransactionsChronologically(transactions),
    [transactions]
  );

  const isUnclassifiedCategory = (category?: string): boolean => {
    const trimmed = (category || '').trim();
    return !trimmed || trimmed.toLocaleLowerCase('vi-VN') === 'chưa phân loại';
  };

  const nonCategoryFilteredTransactions = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return chronologicalTransactions.filter((t) => {
      if (selectedYear !== 'ALL' && t.year !== selectedYear) return false;
      if (selectedMonth !== 'ALL' && t.month !== selectedMonth) return false;
      if (directionFilter === 'IN' && t.credit <= 0) return false;
      if (directionFilter === 'OUT' && t.debit <= 0) return false;
      if (q) {
        const hay = `${t.description} ${t.displayDate} ${t.refNo} ${t.trcd} ${t.trcdnm} ${t.category} ${t.sheetName} ${t.credit} ${t.debit}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [chronologicalTransactions, selectedYear, selectedMonth, directionFilter, searchQuery]);

  const unclassifiedCount = useMemo(
    () => nonCategoryFilteredTransactions.filter((t) => isUnclassifiedCategory(t.category)).length,
    [nonCategoryFilteredTransactions]
  );

  const filteredTransactions = useMemo(() => {
    if (selectedCategory === 'ALL') return nonCategoryFilteredTransactions;
    if (selectedCategory === 'Chưa phân loại') {
      return nonCategoryFilteredTransactions.filter((t) => isUnclassifiedCategory(t.category));
    }
    return nonCategoryFilteredTransactions.filter((t) => t.category === selectedCategory);
  }, [nonCategoryFilteredTransactions, selectedCategory]);

  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 50;

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedYear, selectedMonth, selectedCategory, searchQuery, directionFilter]);

  const totalPages = Math.ceil(filteredTransactions.length / pageSize) || 1;
  const paginatedTransactions = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredTransactions.slice(start, start + pageSize);
  }, [filteredTransactions, currentPage]);

  const selectedVisibleCount = useMemo(() => {
    return filteredTransactions.filter((t) => selectedTxIds.has(t.id)).length;
  }, [filteredTransactions, selectedTxIds]);

  // Compute KPIs including: Tổng thu nhập tiền lương, Tổng thu, Tổng chi, Số dư đầu, Số dư cuối
  const kpiMetrics = useMemo(() => {
    // filteredTransactions is already derived from balance-chain sorted chronologicalTransactions
    const chrono = filteredTransactions;

    let totalCredit = 0;
    let creditCount = 0;
    let totalDebit = 0;
    let debitCount = 0;
    let salaryTotal = 0;
    let salaryCount = 0;
    let bonusTotal = 0;
    let bonusCount = 0;
    let allowanceTotal = 0;
    let allowanceCount = 0;
    let mealTotal = 0;
    let mealCount = 0;
    let overtimeTotal = 0;
    let overtimeCount = 0;
    let feeTotal = 0;
    let feeCount = 0;
    let overdraftInterestTotal = 0;
    let interestTotal = 0;
    let interestCount = 0;
    let bondInterestTotal = 0;
    let bondInterestCount = 0;

    chrono.forEach((t) => {
      totalCredit += t.credit;
      if (t.credit > 0) creditCount++;
      totalDebit += t.debit;
      if (t.debit > 0) debitCount++;

      const normCat = normalizeVietnamese(t.category);
      if (normCat === 'luong') {
        salaryTotal += t.credit;
        salaryCount++;
      } else if (normCat === 'thuong' || normCat === 'thuong phu cap') {
        bonusTotal += t.credit;
        bonusCount++;
      } else if (normCat === 'phu cap an ca ngoai gio' || normCat === 'phu cap') {
        allowanceTotal += t.credit;
        allowanceCount++;
      } else if (normCat === 'an ca') {
        mealTotal += t.credit;
        mealCount++;
      } else if (normCat === 'ngoai gio') {
        overtimeTotal += t.credit;
        overtimeCount++;
      } else if (normCat === 'phi dich vu') {
        feeTotal += t.debit;
        feeCount++;
      } else if (normCat === 'lai thau chi') {
        overdraftInterestTotal += t.debit;
        feeCount++;
      } else if (normCat === 'lai tien gui') {
        interestTotal += t.credit;
        interestCount++;
      } else if (normCat === 'lai trai phieu' || normCat === 'trai phieu') {
        bondInterestTotal += t.credit;
        bondInterestCount++;
      }
    });

    // Tổng thu nhập tiền lương = Lương + Thưởng + Phụ cấp + Ăn ca + Ngoài giờ
    const totalIncome = salaryTotal + bonusTotal + allowanceTotal + mealTotal + overtimeTotal;
    const totalIncomeCount =
      salaryCount + bonusCount + allowanceCount + mealCount + overtimeCount;

    // Số dư đầu & Số dư cuối
    const openingBalance = chrono.length > 0 ? getEffectiveBeforeBalance(chrono[0]) : 0;
    const openingDate = chrono.length > 0 ? chrono[0].displayDate : '—';
    const closingBalance = chrono.length > 0 ? chrono[chrono.length - 1].balance : 0;
    const closingDate = chrono.length > 0 ? chrono[chrono.length - 1].displayDate : '—';

    // Tổng chi:
    const impliedTotalOutflow = Math.max(
      totalDebit,
      openingBalance + totalCredit - closingBalance
    );
    const totalSpending =
      selectedCategory === 'ALL' && !searchQuery && directionFilter === 'ALL'
        ? impliedTotalOutflow
        : totalDebit;

    return {
      totalCredit,
      creditCount,
      totalDebit,
      debitCount,
      totalIncome,
      totalIncomeCount,
      totalSpending,
      openingBalance,
      openingDate,
      closingBalance,
      closingDate,
      salaryTotal,
      salaryCount,
      bonusTotal,
      bonusCount,
      allowanceTotal,
      allowanceCount,
      mealTotal,
      mealCount,
      overtimeTotal,
      overtimeCount,
      feeTotal,
      feeCount,
      overdraftInterestTotal,
      interestTotal,
      interestCount,
      bondInterestTotal,
      bondInterestCount
    };
  }, [filteredTransactions, selectedCategory, searchQuery, directionFilter]);

  const selectedTagRule = useMemo(
    () => (selectedCategory === 'ALL' ? undefined : rules.find((r) => r.category === selectedCategory)),
    [rules, selectedCategory]
  );

  const isSelectedTagInflow = useMemo(() => {
    if (selectedCategory === 'ALL') return true;
    if (kpiMetrics.totalCredit > 0 && kpiMetrics.totalDebit === 0) return true;
    if (kpiMetrics.totalDebit > 0 && kpiMetrics.totalCredit === 0) return false;
    if (kpiMetrics.totalCredit === 0 && kpiMetrics.totalDebit === 0) {
      return selectedTagRule?.direction === 'IN';
    }
    return kpiMetrics.totalCredit > kpiMetrics.totalDebit;
  }, [selectedCategory, kpiMetrics.totalCredit, kpiMetrics.totalDebit, selectedTagRule]);

  const periodBreakdown = useMemo(() => {
    const isSingleYear = availableYears.length === 1 || selectedYear !== 'ALL';
    const chronoAll = chronologicalTransactions;

    const map = new Map<
      string,
      {
        key: string;
        label: string;
        sortOrder: number;
        year: number;
        month?: number;
        txCount: number;
        openingBalance: number;
        closingBalance: number;
        totalIncome: number;
        salary: number;
        bonus: number;
        mealAndOt: number;
        totalSpending: number;
        feeAndOverdraft: number;
        interest: number;
        totalIn: number;
        totalOut: number;
      }
    >();

    chronoAll.forEach((t) => {
      if (selectedYear !== 'ALL' && t.year !== selectedYear) return;
      const key = isSingleYear ? `${t.year}-${String(t.month).padStart(2, '0')}` : `${t.year}`;
      const label = isSingleYear
        ? `Tháng ${String(t.month).padStart(2, '0')}/${t.year}`
        : `Năm ${t.year}`;
      const sortOrder = isSingleYear ? t.year * 100 + t.month : t.year;

      const existing = map.get(key) || {
        key,
        label,
        sortOrder,
        year: t.year,
        month: isSingleYear ? t.month : undefined,
        txCount: 0,
        openingBalance: getEffectiveBeforeBalance(t),
        closingBalance: t.balance,
        totalIncome: 0,
        salary: 0,
        bonus: 0,
        mealAndOt: 0,
        totalSpending: 0,
        feeAndOverdraft: 0,
        interest: 0,
        totalIn: 0,
        totalOut: 0
      };

      existing.txCount += 1;
      existing.totalIn += t.credit;
      existing.totalOut += t.debit;
      existing.closingBalance = t.balance;

      const normCat = normalizeVietnamese(t.category);
      if (normCat === 'luong') {
        existing.salary += t.credit;
        existing.totalIncome += t.credit;
      }
      if (normCat === 'thuong' || normCat === 'thuong phu cap') {
        existing.bonus += t.credit;
        existing.totalIncome += t.credit;
      }
      if (
        normCat === 'phu cap an ca ngoai gio' ||
        normCat === 'phu cap' ||
        normCat === 'an ca' ||
        normCat === 'ngoai gio'
      ) {
        existing.mealAndOt += t.credit;
        existing.totalIncome += t.credit;
      }
      if (normCat === 'phi dich vu' || normCat === 'lai thau chi') {
        existing.feeAndOverdraft += t.debit;
      }
      if (normCat === 'lai tien gui') {
        existing.interest += t.credit;
      }

      existing.totalSpending = Math.max(
        existing.totalOut,
        existing.openingBalance + existing.totalIn - existing.closingBalance
      );

      map.set(key, existing);
    });

    const list = Array.from(map.values()).sort((a, b) => a.sortOrder - b.sortOrder);
    for (let i = 1; i < list.length; i++) {
      list[i].openingBalance = list[i - 1].closingBalance;
    }
    return list;
  }, [chronologicalTransactions, availableYears, selectedYear]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<
      TransactionCategory,
      { category: TransactionCategory; count: number; credit: number; debit: number }
    >();

    allCategories.forEach((c) => {
      map.set(c, { category: c, count: 0, credit: 0, debit: 0 });
    });

    filteredTransactions.forEach((t) => {
      const item = map.get(t.category) || {
        category: t.category,
        count: 0,
        credit: 0,
        debit: 0
      };
      item.count += 1;
      item.credit += t.credit;
      item.debit += t.debit;
      map.set(t.category, item);
    });

    const configuredCategories = new Set(rules.map((r) => (r.category || '').trim()));
    return Array.from(map.values()).filter(
      (x) =>
        x.count > 0 ||
        PINNED_OVERVIEW_TAGS.has(x.category) ||
        configuredCategories.has(x.category)
    );
  }, [filteredTransactions, allCategories, rules]);

  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#090D16] text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#9B1B30] text-white flex items-center justify-center mx-auto shadow-md">
            <Lock className="w-5 h-5" />
          </div>
          <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Đang kiểm tra trạng thái đăng nhập...
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || isLocked) {
    return (
      <div className="min-h-screen bg-[#090D16] flex flex-col items-center justify-start pt-20 sm:pt-32 p-4 gap-3">
        <div className="w-fit bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-1 shadow-2xl text-center">
          <div className="w-fit mx-auto flex flex-col items-stretch gap-1">
            <h1 className="px-0.5 pt-0.5 text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              SAO KÊ
            </h1>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isAuthBusy}
              aria-label="Đăng nhập"
              title="Đăng nhập"
              className="w-full py-2.5 text-sm font-semibold text-white bg-[#9B1B30] hover:bg-[#7D1526] rounded-xl transition-colors shadow-md flex items-center justify-center cursor-pointer disabled:opacity-60"
            >
              {isAuthBusy ? (
                <span className="text-xs">...</span>
              ) : (
                <Power className="w-5 h-5 mx-auto shrink-0" />
              )}
            </button>
          </div>
        </div>

        {authMessage && (
          <div className="w-full max-w-xs p-3 rounded-xl bg-rose-950/80 border border-rose-800 text-xs text-rose-200 text-center">
            {authMessage}
          </div>
        )}

        {isAuthenticated && (
          <div className="w-full max-w-xs space-y-2 text-center">
            <p className="text-xs text-slate-400">
              Phiên làm việc đang tạm khóa. Xác thực lại để tiếp tục.
            </p>
            {securityConfig.credentialId && (
              <button
                type="button"
                onClick={handleUnlockWithFaceIdOrPasskey}
                disabled={isAuthBusy}
                className="w-full py-2.5 px-4 text-xs sm:text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Fingerprint className="w-4 h-4 shrink-0" />
                <span>Mở khóa nhanh ({deviceAuthLabel})</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleCloudSignOut}
              disabled={isAuthBusy}
              className="w-full py-1.5 px-4 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
            >
              Đăng xuất tài khoản
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#090D16] text-slate-900 dark:text-slate-100 pb-20 lg:pb-12">
      {/* Hidden Excel/CSV File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;
          if (files && files.length > 0) handleExcelFilesUpload(files);
          e.target.value = '';
        }}
      />

      {/* TOP BAR CONTRACT: Strictly 3 zones separated by gap-4 sm:gap-8 */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-4 sm:gap-8 px-4 sm:px-8 py-3 bg-[#9B1B30] text-white border-b-2 border-[#C5A059] shadow-sm">
        {/* Zone 1: Single text element wordmark */}
        {/* Zone 1: Mobile 3-line Menu + Wordmark */}
        <div className="flex items-center gap-2 shrink-0">
          <a
            href="#tongquan"
            onClick={(e) => {
              e.preventDefault();
              setActiveSection('tongquan');
            }}
            className="flex items-center text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            SAO KÊ
          </a>
        </div>

        {/* Zone 2: 3 concise single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-white/90">
          <a
            href="#tongquan"
            onClick={(e) => {
              e.preventDefault();
              setActiveSection('tongquan');
            }}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 ${
              activeSection === 'tongquan'
                ? 'underline decoration-[#C5A059] decoration-2 underline-offset-8 text-white font-semibold'
                : ''
            }`}
          >
            Tổng quan
          </a>
          <a
            href="#chitiet"
            onClick={(e) => {
              e.preventDefault();
              setActiveSection('chitiet');
            }}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 ${
              activeSection === 'chitiet'
                ? 'underline decoration-[#C5A059] decoration-2 underline-offset-8 text-white font-semibold'
                : ''
            }`}
          >
            Chi tiết
          </a>
          <a
            href="#tag"
            onClick={(e) => {
              e.preventDefault();
              setActiveSection('tag');
            }}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 ${
              activeSection === 'tag'
                ? 'underline decoration-[#C5A059] decoration-2 underline-offset-8 text-white font-semibold'
                : ''
            }`}
          >
            #Tag
          </a>
        </nav>

        {/* Zone 3: Load file dropdown + Theme toggle + Thoát */}
        <div className="flex items-center gap-2 shrink-0">
          <div ref={loadMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                                setLoadMenuOpen((prev) => !prev);
              }}
              disabled={isParsingExcel || isCloudSyncing}
              aria-expanded={loadMenuOpen}
              aria-haspopup="menu"
              aria-label="Load file"
              title="Load file"
              className="px-2.5 md:px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-900 bg-[#E5C158] hover:bg-[#D8B243] rounded-xl transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 min-h-[38px] min-w-[38px] cursor-pointer shadow-xs"
            >
              {isParsingExcel || isCloudSyncing ? (
                <RefreshCw className="w-4 h-4 shrink-0 animate-spin" />
              ) : (
                <Upload className="w-4 h-4 shrink-0" />
              )}
              <span className="hidden md:inline">
                {isParsingExcel ? 'Đang đọc file...' : isCloudSyncing ? 'Đang lưu...' : 'Load file'}
              </span>
              <ChevronDown
                className={`hidden md:inline-block w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                  loadMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {loadMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1.5 z-50 text-slate-800 dark:text-slate-100"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAppendMode(false);
                    setLoadMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-start gap-2.5 cursor-pointer"
                >
                  <Upload className="w-4 h-4 mt-0.5 text-[#9B1B30] dark:text-[#f0657b] shrink-0" />
                  <div>
                    <div className="text-xs sm:text-sm font-semibold">Load lần đầu</div>
                    
                  </div>
                </button>

                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAppendMode(true);
                    setLoadMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-start gap-2.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4 mt-0.5 text-[#9B1B30] dark:text-[#f0657b] shrink-0" />
                  <div>
                    <div className="text-xs sm:text-sm font-semibold">Load bổ sung</div>
                    
                  </div>
                </button>

                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={handleClearAllTransactions}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors flex items-start gap-2.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 mt-0.5 text-rose-600 dark:text-rose-400 shrink-0" />
                  <div>
                    <div className="text-xs sm:text-sm font-semibold text-rose-600 dark:text-rose-400">
                      Xóa hết dữ liệu
                    </div>
                    
                  </div>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setDarkMode(!darkMode)}
            aria-label="Chuyển đổi giao diện sáng / tối"
            title="Chuyển đổi giao diện sáng / tối"
            className="px-2.5 md:px-3.5 py-2 text-xs sm:text-sm font-semibold text-white/90 hover:text-white bg-white/10 hover:bg-white/20 rounded-xl transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 min-h-[38px] min-w-[38px] cursor-pointer"
          >
            {darkMode ? <Sun className="w-4 h-4 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
            <span className="hidden md:inline">Giao diện</span>
          </button>

          <button
            type="button"
            onClick={handleCloudSignOut}
            aria-label="Thoát và khóa chương trình"
            title="Thoát và khóa chương trình"
            className="px-2.5 md:px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-white/15 hover:bg-white/25 rounded-xl transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 min-h-[38px] min-w-[38px] cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline">Thoát</span>
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-[1380px] mx-auto px-4 sm:px-8 pt-6 space-y-6">
        {/* Status Toast Alert */}
        {statusMessage && (
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-[#C5A059] text-sm flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 font-medium text-slate-800 dark:text-slate-100">
              <Check className="w-4 h-4 text-[#1E6B38] shrink-0" />
              <span>{statusMessage}</span>
            </div>
            <button
              onClick={() => setStatusMessage(null)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Đóng
            </button>
          </div>
        )}




        {activeSection !== 'tag' && (
          <>
            {/* KPI SECTION: When filtering by #Tag, show ONLY Tổng thu or Tổng chi (no Số dư đầu / Số dư cuối) */}
            {selectedCategory !== 'ALL' ? (
              <section className={`grid ${kpiMetrics.totalCredit > 0 && kpiMetrics.totalDebit > 0 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'} max-w-2xl gap-3.5`}>
                {(kpiMetrics.totalCredit > 0 || (kpiMetrics.totalCredit === 0 && kpiMetrics.totalDebit === 0 && isSelectedTagInflow)) && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2 gap-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Tổng thu
                      </span>
                      <ArrowDownRight className="w-4 h-4 text-[#1E6B38] shrink-0" />
                    </div>
                    <div className="text-xl sm:text-2xl font-bold font-mono-tabular text-[#1E6B38] dark:text-emerald-400">
                      +{formatVND(kpiMetrics.totalCredit)}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                      <span>#Tag: {selectedCategory}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{kpiMetrics.creditCount} giao dịch</span>
                    </div>
                  </div>
                )}
                {(kpiMetrics.totalDebit > 0 || (kpiMetrics.totalCredit === 0 && kpiMetrics.totalDebit === 0 && !isSelectedTagInflow)) && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2 gap-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Tổng chi
                      </span>
                      <ArrowUpRight className="w-4 h-4 text-rose-600 shrink-0" />
                    </div>
                    <div className="text-xl sm:text-2xl font-bold font-mono-tabular text-rose-600 dark:text-rose-400">
                      -{formatVND(kpiMetrics.totalDebit)}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                      <span>#Tag: {selectedCategory}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{kpiMetrics.debitCount} giao dịch</span>
                    </div>
                  </div>
                )}
              </section>
            ) : (
          <>
            {/* PRIMARY 5-COLUMN KPI ROW: Tổng thu nhập tiền lương, Tổng thu, Tổng chi, Số dư đầu, Số dư cuối */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              {/* KPI 1: Tổng thu nhập tiền lương */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2 gap-1.5">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Tổng thu nhập tiền lương
                  </span>
                  <ArrowDownRight className="w-4 h-4 text-[#1E6B38] shrink-0" />
                </div>
                <div className="text-lg sm:text-xl font-bold font-mono-tabular text-[#1E6B38] dark:text-emerald-400">
                  +{formatVND(kpiMetrics.totalIncome)}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono-tabular">{kpiMetrics.totalIncomeCount} khoản</span>
                </div>
              </div>

              {/* KPI 2: Tổng thu */}
              <div
                onClick={() => {
                  setSelectedCategory('ALL');
                  setDirectionFilter(directionFilter === 'IN' ? 'ALL' : 'IN');
                  setActiveSection('chitiet');
                }}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between hover:border-[#1E6B38] transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2 gap-1.5">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Tổng thu
                  </span>
                  <ArrowDownRight className="w-4 h-4 text-[#1E6B38] shrink-0" />
                </div>
                <div className="text-lg sm:text-xl font-bold font-mono-tabular text-[#1E6B38] dark:text-emerald-400">
                  +{formatVND(kpiMetrics.totalCredit)}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono-tabular">{kpiMetrics.creditCount} giao dịch</span>
                  <span aria-hidden="true">·</span>
                  <span>Lãi TG: +{formatVND(kpiMetrics.interestTotal)}</span>
                </div>
              </div>

              {/* KPI 3: Tổng chi */}
              <div
                onClick={() => {
                  setSelectedCategory('ALL');
                  setDirectionFilter(directionFilter === 'OUT' ? 'ALL' : 'OUT');
                  setActiveSection('chitiet');
                }}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between hover:border-rose-500 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2 gap-1.5">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Tổng chi
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-rose-600 shrink-0" />
                </div>
                <div className="text-lg sm:text-xl font-bold font-mono-tabular text-rose-600 dark:text-rose-400">
                  -{formatVND(kpiMetrics.totalSpending)}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                  <span>Phí DV: -{formatVND(kpiMetrics.feeTotal)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Lãi TC: -{formatVND(kpiMetrics.overdraftInterestTotal)}</span>
                </div>
              </div>

              {/* KPI 4: Số dư đầu */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2 gap-1.5">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Số dư đầu
                  </span>
                  <Wallet className="w-4 h-4 text-slate-400 shrink-0" />
                </div>
                <div className="text-lg sm:text-xl font-bold font-mono-tabular text-slate-900 dark:text-white">
                  {formatVND(kpiMetrics.openingBalance)}
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <span>Trước GD đầu kỳ ({kpiMetrics.openingDate})</span>
                </div>
              </div>

              {/* KPI 5: Số dư cuối */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2 gap-1.5">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Số dư cuối
                  </span>
                  <Wallet className="w-4 h-4 text-[#9B1B30] dark:text-[#f0657b] shrink-0" />
                </div>
                <div className="text-lg sm:text-xl font-bold font-mono-tabular text-slate-900 dark:text-white">
                  {formatVND(kpiMetrics.closingBalance)}
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <span>Sau GD cuối kỳ ({kpiMetrics.closingDate})</span>
                </div>
              </div>
            </section>

            {/* SECONDARY 6-COLUMN BREAKDOWN ROW: Lương, Thưởng, Phụ cấp ăn ca ngoài giờ, Lãi tiền gửi, Lãi Trái phiếu, Phí dịch vụ & lãi thấu chi */}
            <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
              {(() => {
                const handleBreakdownClick = (
                  normalizedTargets: string[],
                  fallbackCategory: string
                ) => {
                  const found = new Set<string>();
                  rules.forEach((r) => {
                    if (normalizedTargets.includes(normalizeVietnamese(r.category))) {
                      found.add(r.category);
                    }
                  });
                  transactions.forEach((t) => {
                    if (normalizedTargets.includes(normalizeVietnamese(t.category))) {
                      found.add(t.category);
                    }
                  });
                  const candidates = Array.from(found);
                  const targets = candidates.length > 0 ? candidates : [fallbackCategory];
                  const idx = targets.indexOf(selectedCategory);
                  if (idx === -1) {
                    setSelectedCategory(targets[0]);
                  } else if (idx + 1 < targets.length) {
                    setSelectedCategory(targets[idx + 1]);
                  } else {
                    setSelectedCategory('ALL');
                  }
                  setActiveSection('chitiet');
                };

                const allowanceMealOtTotal =
                  kpiMetrics.allowanceTotal + kpiMetrics.mealTotal + kpiMetrics.overtimeTotal;
                const allowanceMealOtCount =
                  kpiMetrics.allowanceCount + kpiMetrics.mealCount + kpiMetrics.overtimeCount;

                return (
                  <>
                    <div
                      onClick={() => handleBreakdownClick(['luong'], 'Lương')}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 hover:border-[#9B1B30] transition-colors cursor-pointer"
                    >
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Lương
                      </div>
                      <div className="text-base sm:text-lg font-bold font-mono-tabular text-[#1E6B38] dark:text-emerald-400 mt-1">
                        +{formatVND(kpiMetrics.salaryTotal)}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
                        {kpiMetrics.salaryCount} giao dịch
                      </div>
                    </div>

                    <div
                      onClick={() =>
                        handleBreakdownClick(['thuong', 'thuong phu cap'], 'Thưởng')
                      }
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 hover:border-[#9B1B30] transition-colors cursor-pointer"
                    >
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Thưởng
                      </div>
                      <div className="text-base sm:text-lg font-bold font-mono-tabular text-[#9A742B] dark:text-[#E5C158] mt-1">
                        +{formatVND(kpiMetrics.bonusTotal)}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
                        {kpiMetrics.bonusCount} giao dịch
                      </div>
                    </div>

                    <div
                      onClick={() =>
                        handleBreakdownClick(
                          ['phu cap an ca ngoai gio', 'phu cap', 'an ca', 'ngoai gio'],
                          'Phụ cấp, ăn ca, ngoài giờ'
                        )
                      }
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 hover:border-[#9B1B30] transition-colors cursor-pointer"
                    >
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Phụ cấp, ăn ca, ngoài giờ
                      </div>
                      <div className="text-base sm:text-lg font-bold font-mono-tabular text-[#9A742B] dark:text-[#E5C158] mt-1">
                        +{formatVND(allowanceMealOtTotal)}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
                        {allowanceMealOtCount} giao dịch
                      </div>
                    </div>

                    <div
                      onClick={() => handleBreakdownClick(['lai tien gui'], 'Lãi tiền gửi')}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 hover:border-[#9B1B30] transition-colors cursor-pointer"
                    >
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Lãi tiền gửi
                      </div>
                      <div className="text-base sm:text-lg font-bold font-mono-tabular text-[#1E6B38] dark:text-emerald-400 mt-1">
                        +{formatVND(kpiMetrics.interestTotal)}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
                        {kpiMetrics.interestCount} giao dịch
                      </div>
                    </div>

                    <div
                      onClick={() =>
                        handleBreakdownClick(['lai trai phieu', 'trai phieu'], 'Lãi Trái phiếu')
                      }
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 hover:border-[#9B1B30] transition-colors cursor-pointer"
                    >
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Lãi Trái phiếu
                      </div>
                      <div className="text-base sm:text-lg font-bold font-mono-tabular text-[#1E6B38] dark:text-emerald-400 mt-1">
                        +{formatVND(kpiMetrics.bondInterestTotal)}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
                        {kpiMetrics.bondInterestCount} giao dịch
                      </div>
                    </div>

                    <div
                      onClick={() =>
                        handleBreakdownClick(['phi dich vu', 'lai thau chi'], 'Phí dịch vụ')
                      }
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 hover:border-[#9B1B30] transition-colors cursor-pointer"
                    >
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Phí dịch vụ &amp; lãi thấu chi
                      </div>
                      <div className="text-base sm:text-lg font-bold font-mono-tabular text-rose-600 dark:text-rose-400 mt-1">
                        -{formatVND(kpiMetrics.feeTotal + kpiMetrics.overdraftInterestTotal)}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
                        {kpiMetrics.feeCount} giao dịch
                      </div>
                    </div>
                  </>
                );
              })()}
            </section>
          </>
        )}

        {/* Interactive Year / Month & Search / #Tag Filter Bar */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
          {/* Year row */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 mr-1">
              Năm:
            </span>
            <button
              onClick={() => {
                setSelectedYear('ALL');
                setSelectedMonth('ALL');
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedYear === 'ALL'
                  ? 'bg-[#9B1B30] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              Tất cả ({availableYears.length} năm)
            </button>
            {availableYears.map((yr) => (
              <button
                key={yr}
                onClick={() => {
                  setSelectedYear(yr);
                  setSelectedMonth('ALL');
                }}
                className={`px-3 py-1.5 text-xs font-mono-tabular font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedYear === yr
                    ? 'bg-[#9B1B30] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                {yr}
              </button>
            ))}
          </div>

          {/* Month row below Year row */}
          {availableMonths.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 mr-1">
                Tháng:
              </span>
              <button
                onClick={() => setSelectedMonth('ALL')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedMonth === 'ALL'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                Cả năm
              </button>
              {availableMonths.map((m) => (
                <button
                  key={m}
                  onClick={() => setSelectedMonth(m)}
                  className={`px-2.5 py-1 text-xs font-mono-tabular font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedMonth === m
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  T{String(m).padStart(2, '0')}
                </button>
              ))}
            </div>
          )}

          {/* Search Input + Add Tag above #Tag Filter */}
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm nhanh"
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 focus:outline-none focus:border-[#9B1B30]"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenAddTagModal}
                  className="px-3.5 py-2 text-xs sm:text-sm font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl hover:opacity-90 transition-opacity flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Thêm #Tag</span>
                </button>
              </div>
            </div>

            <div
              className="flex flex-wrap items-center gap-1.5 pt-1"
              onDragOver={(e) => {
                if (draggedTagIndex !== null) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDropTargetIndex(null);
                }
              }}
              onDrop={(e) => {
                if (draggedTagIndex === null) return;
                e.preventDefault();
                const targetSlot =
                  dropTargetIndex !== null ? dropTargetIndex : visibleCategories.length;
                handleCommitTagDrop(draggedTagIndex, targetSlot);
              }}
            >
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 mr-1">
                #Tag:
              </span>
              <button
                onClick={() => setSelectedCategory('ALL')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === 'ALL'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                Tất cả ({nonCategoryFilteredTransactions.length})
              </button>

              {visibleCategories.map((cat, index) => {
                const isDraggingThis = draggedTagIndex === index;
                const isEffectiveGap =
                  draggedTagIndex !== null &&
                  dropTargetIndex !== null &&
                  dropTargetIndex !== draggedTagIndex &&
                  dropTargetIndex !== draggedTagIndex + 1;
                const pushLeft = isEffectiveGap && index === dropTargetIndex - 1;
                const pushRight = isEffectiveGap && index === dropTargetIndex;

                return (
                  <div
                    key={cat}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', String(index));
                      setDraggedTagIndex(index);
                      setDropTargetIndex(index);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = 'move';
                      const rect = e.currentTarget.getBoundingClientRect();
                      const isAfterMidpoint = e.clientX > rect.left + rect.width / 2;
                      const nextSlot = isAfterMidpoint ? index + 1 : index;
                      if (dropTargetIndex !== nextSlot) {
                        setDropTargetIndex(nextSlot);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const fromIdx =
                        draggedTagIndex !== null
                          ? draggedTagIndex
                          : Number(e.dataTransfer.getData('text/plain'));
                      const targetSlot = dropTargetIndex !== null ? dropTargetIndex : index;
                      handleCommitTagDrop(fromIdx, targetSlot);
                    }}
                    onDragEnd={() => {
                      setDraggedTagIndex(null);
                      setDropTargetIndex(null);
                    }}
                    className={`relative group inline-flex items-center transition-all duration-200 ease-out ${
                      isDraggingThis ? 'opacity-35 scale-90' : ''
                    } ${pushLeft ? '-translate-x-1.5 mr-5 sm:mr-6' : ''} ${
                      pushRight ? 'translate-x-1.5 ml-5 sm:ml-6' : ''
                    }`}
                    title="Kéo thả để đổi vị trí tag"
                  >
                    {pushRight && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -left-3.5 sm:-left-4 top-1/2 -translate-y-1/2 w-1 h-6 rounded-full bg-[#9B1B30] dark:bg-[#E5C158] shadow-xs"
                      />
                    )}
                    {pushLeft && dropTargetIndex === visibleCategories.length && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-3.5 sm:-right-4 top-1/2 -translate-y-1/2 w-1 h-6 rounded-full bg-[#9B1B30] dark:bg-[#E5C158] shadow-xs"
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-grab active:cursor-grabbing ${
                        selectedCategory === cat
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setHiddenCategories((prev) => [...prev, cat]);
                        if (selectedCategory === cat) setSelectedCategory('ALL');
                      }}
                      title="Ẩn tag này trên thanh lọc"
                      className={`absolute -top-1.5 -right-1.5 w-4 h-4 bg-slate-800 text-white rounded-full text-[10px] flex items-center justify-center opacity-0 transition-opacity shadow-xs cursor-pointer ${
                        draggedTagIndex === null
                          ? 'group-hover:opacity-100'
                          : 'pointer-events-none'
                      }`}
                    >
                      ×
                    </button>
                  </div>
                );
              })}

              {(unclassifiedCount > 0 || selectedCategory === 'Chưa phân loại') && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedCategory((prev) =>
                      prev === 'Chưa phân loại' ? 'ALL' : 'Chưa phân loại'
                    )
                  }
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategory === 'Chưa phân loại'
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold'
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                  }`}
                >
                  Chưa phân loại ({unclassifiedCount})
                </button>
              )}

              {hiddenCategories.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHiddenCategories([])}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  + Hiện lại {hiddenCategories.length} tag đã ẩn
                </button>
              )}
            </div>
          </div>
        </section>
          </>
        )}

        {/* SECTION 1: OVERVIEW (Tổng quan) */}
        {activeSection === 'tongquan' && (
          <div className="space-y-6">
            {transactions.length === 0 ? (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 sm:p-10 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-[#9B1B30]/10 text-[#9B1B30] dark:text-[#f0657b] flex items-center justify-center mx-auto">
                  <Upload className="w-6 h-6" />
                </div>
                <div className="space-y-1.5 max-w-lg mx-auto">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    Chưa có dữ liệu sao kê Excel
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Toàn bộ dữ liệu mẫu cũ đã được xóa. Bấm <strong>Load file</strong> để nạp file Excel sao kê — toàn bộ giao dịch sẽ được phân tích và lưu trực tiếp về database <strong>saoke</strong> trên Firestore.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAppendMode(false);
                      fileInputRef.current?.click();
                    }}
                    disabled={isParsingExcel || isCloudSyncing}
                    className="px-4 py-2.5 text-xs sm:text-sm font-semibold bg-[#E5C158] hover:bg-[#D8B243] text-slate-900 rounded-xl transition-colors inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Load file Excel</span>
                  </button>
                </div>
              </section>
            ) : (
              <>
            {/* Period Financial Matrix with Opening Balance, Total Income, Total Spending, Closing Balance */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-row items-center justify-between gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    Bảng tổng hợp
                  </h2>
                  
                </div>
                <button
                  onClick={() => setActiveSection('chitiet')}
                  className="text-xs font-semibold text-[#9B1B30] dark:text-[#f0657b] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Xem chi tiết ({filteredTransactions.length}) →
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-center border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4 text-center font-semibold">Kỳ sao kê</th>
                      <th className="py-3 px-4 text-center font-semibold">Số dư đầu kỳ</th>
                      <th className="py-3 px-4 text-center font-semibold">Tổng thu nhập tiền lương</th>
                      <th className="py-3 px-4 text-center font-semibold">Tổng thu</th>
                      <th className="py-3 px-4 text-center font-semibold">Lương</th>
                      <th className="py-3 px-4 text-center font-semibold">Thưởng</th>
                      <th className="py-3 px-4 text-center font-semibold">Phụ cấp, ăn ca, ngoài giờ</th>
                      <th className="py-3 px-4 text-center font-semibold">Tổng chi</th>
                      <th className="py-3 px-4 text-center font-semibold">Số dư cuối kỳ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs sm:text-sm">
                    {periodBreakdown.map((row) => (
                      <tr
                        key={row.key}
                        onClick={() => {
                          if (row.month) {
                            setSelectedMonth(selectedMonth === row.month ? 'ALL' : row.month);
                          } else {
                            setSelectedYear(selectedYear === row.year ? 'ALL' : row.year);
                          }
                          setActiveSection('chitiet');
                        }}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4 font-mono-tabular font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          {row.label}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatVND(row.openingBalance)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-bold text-[#1E6B38] dark:text-emerald-400 whitespace-nowrap">
                          {row.totalIncome > 0 ? `+${formatVND(row.totalIncome)}` : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-[#1E6B38] dark:text-emerald-400 whitespace-nowrap">
                          {row.totalIn > 0 ? `+${formatVND(row.totalIn)}` : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-[#1E6B38] dark:text-emerald-400 whitespace-nowrap">
                          {row.salary > 0 ? `+${formatVND(row.salary)}` : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-[#9A742B] dark:text-[#E5C158] whitespace-nowrap">
                          {row.bonus > 0 ? `+${formatVND(row.bonus)}` : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-[#9A742B] dark:text-[#E5C158] whitespace-nowrap">
                          {row.mealAndOt > 0 ? `+${formatVND(row.mealAndOt)}` : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                          {row.totalSpending > 0 ? `-${formatVND(row.totalSpending)}` : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          {formatVND(row.closingBalance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* #Tag Breakdown */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Thống kê theo #Tag
                  </h3>
                  <button
                    onClick={() => setActiveSection('tag')}
                    className="text-xs font-semibold text-[#9B1B30] dark:text-[#f0657b] hover:underline cursor-pointer"
                  >
                    Sửa #Tag →
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {categoryBreakdown.map((item) => {
                    const isPositive =
                      item.count === 0
                        ? !PINNED_OVERVIEW_TAGS.has(item.category)
                        : item.credit >= item.debit;
                    const primaryValue = isPositive ? item.credit : item.debit;
                    return (
                      <div
                        key={item.category}
                        onClick={() => {
                          setSelectedCategory(item.category);
                          setActiveSection('chitiet');
                        }}
                        className="bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/60 rounded-xl p-4 flex flex-col justify-between gap-3 cursor-pointer transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            {item.category}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular shrink-0">
                            {item.count} giao dịch
                          </div>
                        </div>
                        {item.credit > 0 && item.debit > 0 ? (
                          <div className="space-y-1.5 pt-1 border-t border-slate-200/60 dark:border-slate-700/40 text-xs font-mono-tabular">
                            <div className="flex items-center justify-between">
                              <span className="text-slate-500">Thu:</span>
                              <span className="font-bold text-[#1E6B38] dark:text-emerald-400">+{formatVND(item.credit)}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-slate-500">Chi:</span>
                              <span className="font-bold text-rose-600 dark:text-rose-400">-{formatVND(item.debit)}</span>
                            </div>
                            <div className="flex items-center justify-between pt-1 border-t border-slate-200/40 dark:border-slate-700/20">
                              <span className="text-slate-600 dark:text-slate-300 font-semibold">Chênh lệch:</span>
                              <span className={`font-bold ${item.credit >= item.debit ? 'text-[#1E6B38] dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                {item.credit >= item.debit ? '+' : '-'}{formatVND(Math.abs(item.credit - item.debit))}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-end justify-between gap-2 pt-1 border-t border-slate-200/60 dark:border-slate-700/40">
                            <span className="text-xs text-slate-400">Chi tiết</span>
                            <div
                              className={`text-sm font-bold font-mono-tabular ${
                                item.count === 0
                                  ? 'text-slate-400 dark:text-slate-500'
                                  : isPositive
                                  ? 'text-[#1E6B38] dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {item.count === 0
                                ? formatVND(0)
                                : `${isPositive ? '+' : '-'}${formatVND(primaryValue)}`}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>


            </section>
              </>
            )}
          </div>
        )}

        {/* SECTION 2: CHI TIẾT */}
        {activeSection === 'chitiet' && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  Chi tiết giao dịch sao kê ({filteredTransactions.length.toLocaleString('vi-VN')} dòng)
                </h2>
              </div>

              <div className="flex items-center justify-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-full sm:w-auto">
                <button
                  onClick={() => setDirectionFilter('ALL')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    directionFilter === 'ALL'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Tất cả
                </button>
                <button
                  onClick={() => setDirectionFilter('IN')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    directionFilter === 'IN'
                      ? 'bg-white dark:bg-slate-900 text-[#1E6B38] dark:text-emerald-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Tiền vào (+)
                </button>
                <button
                  onClick={() => setDirectionFilter('OUT')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    directionFilter === 'OUT'
                      ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Tiền ra (-)
                </button>
              </div>
            </div>

            {filteredTransactions.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {transactions.length === 0
                    ? 'Chưa có dữ liệu Excel nào trong hệ thống. Chọn "Load file" để nạp sao kê và lưu về database saoke trên Firestore.'
                    : 'Không tìm thấy giao dịch nào khớp với điều kiện lọc hiện tại.'}
                </p>
                {transactions.length === 0 ? (
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAppendMode(false);
                        fileInputRef.current?.click();
                      }}
                      disabled={isParsingExcel || isCloudSyncing}
                      className="px-4 py-2 text-xs font-semibold bg-[#9B1B30] text-white rounded-lg cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Load file Excel</span>
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setSelectedYear('ALL');
                      setSelectedMonth('ALL');
                      setSelectedCategory('ALL');
                      setDirectionFilter('ALL');
                      setSearchQuery('');
                    }}
                    className="px-4 py-2 text-xs font-semibold bg-[#9B1B30] text-white rounded-lg cursor-pointer"
                  >
                    Xóa toàn bộ bộ lọc
                  </button>
                )}
              </div>
            ) : (
              <>
                {selectedVisibleCount > 0 && (
                  <div className="px-6 py-3 bg-[#9B1B30]/10 dark:bg-rose-950/40 border-b border-[#C5A059]/40 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      Đã chọn <span className="font-mono-tabular font-bold text-[#9B1B30] dark:text-[#f0657b]">{selectedVisibleCount}</span> giao dịch
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={bulkCategoryInput}
                        onChange={(e) => setBulkCategoryInput(e.target.value as TransactionCategory)}
                        aria-label="Chọn #Tag chuyển hàng loạt"
                        className="text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-1.5 text-slate-900 dark:text-white focus:outline-none focus:border-[#9B1B30] cursor-pointer"
                      >
                        <option value="Chưa phân loại">Chưa phân loại</option>
                        {allCategories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleBulkCategoryChange(bulkCategoryInput)}
                        className="px-3.5 py-1.5 text-xs font-semibold bg-[#9B1B30] hover:bg-[#7D1526] text-white rounded-xl shadow-xs transition-colors cursor-pointer"
                      >
                        Chuyển sang tag đã chọn
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedTxIds(new Set())}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        Bỏ chọn
                      </button>
                    </div>
                  </div>
                )}

                {/* Mobile stacked view (< 768px) — zero horizontal overflow */}
                <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
                  <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={filteredTransactions.length > 0 && filteredTransactions.every((tx) => selectedTxIds.has(tx.id))}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedTxIds(new Set(filteredTransactions.map((t) => t.id)));
                          } else {
                            setSelectedTxIds(new Set());
                          }
                        }}
                        aria-label="Chọn tất cả giao dịch"
                        className="rounded border-slate-300 text-[#9B1B30] focus:ring-[#9B1B30] cursor-pointer"
                      />
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Chọn tất cả</span>
                    </div>
                    <div className="text-right flex flex-col gap-0.5">
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">Thu: </span>
                        <span className="font-mono-tabular font-bold text-[#1E6B38] dark:text-emerald-400">
                          {kpiMetrics.totalCredit > 0 ? `+${formatVND(kpiMetrics.totalCredit)}` : '0 ₫'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">Chi: </span>
                        <span className="font-mono-tabular font-bold text-rose-600 dark:text-rose-400">
                          {kpiMetrics.totalDebit > 0 ? `-${formatVND(kpiMetrics.totalDebit)}` : '0 ₫'}
                        </span>
                      </div>
                    </div>
                  </div>
                  {paginatedTransactions.map((tx, idx) => {
                    const realIdx = (currentPage - 1) * pageSize + idx + 1;
                    return (
                      <div key={tx.id} className="p-3.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-mono-tabular text-slate-600 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={selectedTxIds.has(tx.id)}
                            onChange={(e) => {
                              const next = new Set(selectedTxIds);
                              if (e.target.checked) next.add(tx.id);
                              else next.delete(tx.id);
                              setSelectedTxIds(next);
                            }}
                            aria-label={`Chọn giao dịch ${idx + 1}`}
                            className="rounded border-slate-300 text-[#9B1B30] focus:ring-[#9B1B30] cursor-pointer"
                          />
                          <span className="text-slate-400 dark:text-slate-500">#{realIdx}</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {tx.displayDate}
                          </span>
                          {tx.trTime && <span className="text-[11px] text-slate-400">{tx.trTime}</span>}
                        </div>
                        <select
                          value={isUnclassifiedCategory(tx.category) ? 'Chưa phân loại' : tx.category}
                          onChange={(e) =>
                            handleManualCategoryChange(
                              tx.id,
                              e.target.value as TransactionCategory
                            )
                          }
                          aria-label="Đổi phân loại #Tag"
                          className="max-w-[140px] truncate text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-slate-900 dark:text-white focus:outline-none focus:border-[#9B1B30] cursor-pointer"
                        >
                          <option value="Chưa phân loại">Chưa phân loại</option>
                          {allCategories.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="font-medium text-slate-900 dark:text-white break-words [overflow-wrap:anywhere]">
                        {tx.description}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 font-mono-tabular">
                        <div className="flex items-center gap-3">
                          {tx.debit > 0 && (
                            <span className="text-rose-600 dark:text-rose-400 font-semibold">
                              -{formatVND(tx.debit)}
                            </span>
                          )}
                          {tx.credit > 0 && (
                            <span className="text-[#1E6B38] dark:text-emerald-400 font-semibold">
                              +{formatVND(tx.credit)}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          <span>{formatVND(getEffectiveBeforeBalance(tx))}</span>
                          <span className="mx-1">→</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {formatVND(tx.balance)}
                          </span>
                        </div>
                      </div>
                    </div>
                    );
                  })}
                </div>

                {/* Desktop & Tablet compact fixed table (>= 768px) — zero horizontal overflow */}
                <div className="hidden md:block w-full overflow-x-hidden">
                  <table className="w-full table-fixed text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-[11px] lg:text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-2 align-top w-[36px] lg:w-[40px] text-center">
                          <input
                            type="checkbox"
                            checked={filteredTransactions.length > 0 && filteredTransactions.every((tx) => selectedTxIds.has(tx.id))}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedTxIds(new Set(filteredTransactions.map((t) => t.id)));
                              } else {
                                setSelectedTxIds(new Set());
                              }
                            }}
                            aria-label="Chọn tất cả giao dịch"
                            className="rounded border-slate-300 text-[#9B1B30] focus:ring-[#9B1B30] cursor-pointer"
                          />
                        </th>
                        <th className="py-2.5 px-2 align-top w-[38px] lg:w-[44px] text-center">TT</th>
                        <th className="py-2.5 px-1.5 lg:px-2 align-top w-[76px] lg:w-[86px] text-center">Ngày</th>
                        <th className="py-2.5 px-2 align-top text-center">Nội dung</th>
                        <th className="py-2.5 px-1.5 lg:px-2 align-top w-[104px] lg:w-[122px] xl:w-[132px] text-center">
                          #Tag
                        </th>
                        <th className="py-2.5 px-1.5 lg:px-2 text-center align-top w-[96px] lg:w-[118px] xl:w-[128px]">
                          <div>Tiền ra (-)</div>
                          <div className="mt-0.5 text-[10px] lg:text-[11px] font-mono-tabular font-bold text-rose-600 dark:text-rose-400">
                            {kpiMetrics.totalDebit > 0 ? `-${formatVND(kpiMetrics.totalDebit)}` : '0 ₫'}
                          </div>
                        </th>
                        <th className="py-2.5 px-1.5 lg:px-2 text-center align-top w-[96px] lg:w-[118px] xl:w-[128px]">
                          <div>Tiền vào (+)</div>
                          <div className="mt-0.5 text-[10px] lg:text-[11px] font-mono-tabular font-bold text-[#1E6B38] dark:text-emerald-400">
                            {kpiMetrics.totalCredit > 0 ? `+${formatVND(kpiMetrics.totalCredit)}` : '0 ₫'}
                          </div>
                        </th>
                        <th className="py-2.5 px-1.5 lg:px-2 text-center align-top w-[96px] lg:w-[118px] xl:w-[128px]">
                          Số dư đầu
                        </th>
                        <th className="py-2.5 px-1.5 lg:px-2 text-center align-top w-[96px] lg:w-[118px] xl:w-[128px]">
                          Số dư cuối
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                      {paginatedTransactions.map((tx, idx) => {
                        const realIdx = (currentPage - 1) * pageSize + idx + 1;
                        return (
                          <tr
                            key={tx.id}
                            className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                          >
                            <td className="py-2.5 px-2 text-center whitespace-nowrap">
                              <input
                                type="checkbox"
                                checked={selectedTxIds.has(tx.id)}
                                onChange={(e) => {
                                  const next = new Set(selectedTxIds);
                                  if (e.target.checked) next.add(tx.id);
                                  else next.delete(tx.id);
                                  setSelectedTxIds(next);
                                }}
                                aria-label={`Chọn giao dịch ${idx + 1}`}
                                className="rounded border-slate-300 text-[#9B1B30] focus:ring-[#9B1B30] cursor-pointer"
                              />
                            </td>
                            <td className="py-2.5 px-2 text-center font-mono-tabular text-slate-400 dark:text-slate-500 whitespace-nowrap">
                              {realIdx}
                            </td>
                            <td className="py-2.5 px-1.5 lg:px-2 font-mono-tabular whitespace-nowrap text-slate-800 dark:text-slate-200">
                              <div>{tx.displayDate}</div>
                              {tx.trTime && (
                                <div className="text-[10px] text-slate-400">{tx.trTime}</div>
                              )}
                            </td>
                            <td className="py-2.5 px-2 font-medium text-slate-900 dark:text-white break-words [overflow-wrap:anywhere]">
                              <div>{tx.description}</div>
                            </td>
                            <td className="py-2.5 px-1.5 lg:px-2">
                              <select
                                value={isUnclassifiedCategory(tx.category) ? 'Chưa phân loại' : tx.category}
                                onChange={(e) =>
                                  handleManualCategoryChange(
                                    tx.id,
                                    e.target.value as TransactionCategory
                                  )
                                }
                                aria-label="Đổi phân loại #Tag"
                                title={tx.category}
                                className="w-full max-w-full truncate text-[11px] lg:text-xs font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-1.5 lg:px-2 py-1 text-slate-900 dark:text-white focus:outline-none focus:border-[#9B1B30] cursor-pointer"
                              >
                                <option value="Chưa phân loại">Chưa phân loại</option>
                                {allCategories.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2.5 px-1.5 lg:px-2 text-right font-mono-tabular whitespace-nowrap text-[11px] xl:text-xs text-rose-600 dark:text-rose-400 font-medium">
                              {tx.debit > 0 ? `-${formatVND(tx.debit)}` : '—'}
                            </td>
                            <td className="py-2.5 px-1.5 lg:px-2 text-right font-mono-tabular whitespace-nowrap text-[11px] xl:text-xs text-[#1E6B38] dark:text-emerald-400 font-semibold">
                              {tx.credit > 0 ? `+${formatVND(tx.credit)}` : '—'}
                            </td>
                            <td className="py-2.5 px-1.5 lg:px-2 text-right font-mono-tabular whitespace-nowrap text-[11px] xl:text-xs text-slate-500 dark:text-slate-400">
                              {formatVND(getEffectiveBeforeBalance(tx))}
                            </td>
                            <td className="py-2.5 px-1.5 lg:px-2 text-right font-mono-tabular whitespace-nowrap text-[11px] xl:text-xs font-semibold text-slate-900 dark:text-white">
                              {formatVND(tx.balance)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm">
                    <div className="text-slate-500 dark:text-slate-400">
                      Hiển thị dòng <span className="font-semibold text-slate-700 dark:text-slate-200">{(currentPage - 1) * pageSize + 1}</span> đến <span className="font-semibold text-slate-700 dark:text-slate-200">{Math.min(currentPage * pageSize, filteredTransactions.length)}</span> trong tổng số <span className="font-semibold text-slate-700 dark:text-slate-200">{filteredTransactions.length.toLocaleString('vi-VN')}</span> giao dịch
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        className="px-3 py-1.5 font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 cursor-pointer transition-colors"
                      >
                        ← Trước
                      </button>
                      <span className="px-3 py-1.5 font-mono-tabular font-semibold text-slate-700 dark:text-slate-200">
                        Trang {currentPage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                        className="px-3 py-1.5 font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 cursor-pointer transition-colors"
                      >
                        Sau →
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        )}


        {/* SECTION 4: #TAG RULE ENGINE */}
        {activeSection === 'tag' && (
          <section className="space-y-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    Cấu hình từ khóa tự động gán #Tag
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleOpenAddTagModal}
                    className="px-4 py-2.5 text-xs sm:text-sm font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl hover:opacity-90 transition-opacity flex items-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Thêm #Tag</span>
                  </button>
                  <button
                    onClick={() => handleReclassifyAll()}
                    className="px-4 py-2.5 text-xs sm:text-sm font-semibold bg-[#9B1B30] text-white rounded-xl hover:bg-[#7D1526] transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Cập nhật #Tag</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {rules.map((rule) => (
                <div
                  key={rule.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      {editingRuleId === rule.id ? (
                        <div className="flex items-center gap-2 flex-1">
                          <input
                            type="text"
                            value={editingRuleNameInput}
                            onChange={(e) => setEditingRuleNameInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveRuleCategory(rule.id);
                              if (e.key === 'Escape') setEditingRuleId(null);
                            }}
                            autoFocus
                            className="flex-1 px-2.5 py-1 text-sm font-bold rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:border-[#9B1B30]"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveRuleCategory(rule.id)}
                            className="px-2.5 py-1 text-xs font-semibold bg-[#1E6B38] text-white rounded-lg hover:opacity-90 cursor-pointer whitespace-nowrap"
                          >
                            Lưu
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingRuleId(null)}
                            className="px-2 py-1 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900 dark:text-white">
                            #Tag: {rule.category}
                          </h3>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRuleId(rule.id);
                              setEditingRuleNameInput(rule.category);
                            }}
                            title="Sửa tên #Tag"
                            className="p-1 text-slate-400 hover:text-[#9B1B30] transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono-tabular text-slate-500">
                          {rule.direction === 'IN'
                            ? 'Tiền vào (+)'
                            : rule.direction === 'OUT'
                            ? 'Tiền ra (-)'
                            : 'Cả 2 chiều'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingRuleSettingsId === rule.id) {
                              setEditingRuleSettingsId(null);
                            } else {
                              setEditingRuleSettingsId(rule.id);
                              setEditingRuleDirectionInput(rule.direction);
                              setEditingRuleDescriptionInput(rule.description || '');
                            }
                          }}
                          title="Sửa ghi chú, tiền vào, tiền ra"
                          className="px-2 py-1 text-[11px] font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingRuleTarget(rule)}
                          title="Xóa tag này"
                          className="p-1 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {rule.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {rule.description}
                      </p>
                    )}

                    {editingRuleSettingsId === rule.id && (
                      <div className="mt-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              Ghi chú (có thể để trống)
                            </label>
                            {editingRuleDescriptionInput && (
                              <button
                                type="button"
                                onClick={() => setEditingRuleDescriptionInput('')}
                                className="text-[11px] font-medium text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                              >
                                Xóa ghi chú
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            maxLength={500}
                            value={editingRuleDescriptionInput}
                            onChange={(e) => setEditingRuleDescriptionInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveRuleSettings(rule.id);
                              if (e.key === 'Escape') setEditingRuleSettingsId(null);
                            }}
                            placeholder="Nhập ghi chú cho #Tag (để trống nếu không cần)..."
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-[#9B1B30]"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            Chiều dòng tiền áp dụng
                          </label>
                          <div className="grid grid-cols-3 gap-1.5">
                            {[
                              { value: 'IN' as const, label: 'Tiền vào (+)' },
                              { value: 'OUT' as const, label: 'Tiền ra (-)' },
                              { value: 'BOTH' as const, label: 'Cả 2 chiều' }
                            ].map((opt) => (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => setEditingRuleDirectionInput(opt.value)}
                                className={`px-2 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                                  editingRuleDirectionInput === opt.value
                                    ? 'bg-[#9B1B30] border-[#9B1B30] text-white'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingRuleSettingsId(null)}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                          >
                            Hủy
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveRuleSettings(rule.id)}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1E6B38] text-white hover:opacity-90 cursor-pointer"
                          >
                            Lưu thiết lập
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {rule.keywords.map((kw) => (
                        <button
                          key={kw}
                          onClick={() => handleRemoveKeyword(rule.id, kw)}
                          title="Bấm để xóa từ khóa này"
                          className="px-2.5 py-1 text-xs font-mono-tabular bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-600 text-slate-700 dark:text-slate-300 rounded-md transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>{kw}</span>
                          <span className="text-slate-400 hover:text-rose-600">×</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newKeywordByRule[rule.id] || ''}
                        onChange={(e) =>
                          setNewKeywordByRule((prev) => ({
                            ...prev,
                            [rule.id]: e.target.value
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleAddKeyword(rule.id);
                        }}
                        placeholder={`Thêm từ khóa cho "${rule.category}"...`}
                        className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:border-[#9B1B30]"
                      />
                      <button
                        onClick={() => handleAddKeyword(rule.id)}
                        className="px-3 py-2 text-xs font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-lg hover:opacity-90 transition-opacity flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* SECTION 5: FACE ID (iOS) & PASSKEY (PC) SECURITY CONFIGURATION */}
        {activeSection === 'security' && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#9B1B30] dark:text-[#f0657b]">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Bảo mật chuẩn WebAuthn / FIDO2</span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  Tùy chọn đăng nhập bằng Face ID trên iOS hoặc Passkey trên PC
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Bảo vệ dữ liệu sao kê cá nhân bằng xác thực sinh trắc học có sẵn trên thiết bị (Face ID / Touch ID trên iPhone, iPad, Mac hoặc Windows Hello / Passkey trên máy tính PC).
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsLocked(true)}
                  className="px-4 py-2.5 text-xs sm:text-sm font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Lock className="w-4 h-4" />
                  <span>Khóa màn hình ngay</span>
                </button>
              </div>
            </div>

            {authMessage && (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs sm:text-sm text-amber-800 dark:text-amber-300">
                {authMessage}
              </div>
            )}

            <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Sinh trắc học thiết bị
                  </span>
                  <span className="text-xs font-mono-tabular font-semibold text-[#1E6B38] dark:text-emerald-400">
                    {securityConfig.credentialId ? 'Đã liên kết thiết bị' : 'Chưa đăng ký khóa'}
                  </span>
                </div>

                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Đăng ký {deviceAuthLabel}
                </h3>

                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Passkey được gắn riêng theo từng tên miền (hiện tại: <code>{typeof window !== 'undefined' ? window.location.hostname : ''}</code>). Nếu bạn muốn mở khóa trên PC bằng <strong>iPhone / iPad</strong>, hãy bấm nút <strong>Đăng ký Passkey bằng iPhone / iPad (quét QR)</strong> để lưu Passkey vào ứng dụng Mật khẩu trên iPhone trước.
                </p>

                <div className="pt-2 space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <div>
                    · Thiết bị nhận diện: <strong className="text-slate-800 dark:text-slate-200">{deviceAuthLabel}</strong>
                  </div>
                  <div>
                    · Tên miền đã lưu khóa:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {securityConfig.registeredRpId || 'Chưa lưu Passkey trên tên miền này'}
                    </strong>
                  </div>
                  <div>
                    · Trạng thái phần cứng WebAuthn:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {biometricSupported ? 'Sẵn sàng trên thiết bị này' : 'Sử dụng qua Passkey / mật khẩu'}
                    </strong>
                  </div>
                  {securityConfig.updatedAt && (
                    <div>
                      · Cập nhật lần cuối:{' '}
                      <span className="font-mono-tabular">{securityConfig.updatedAt}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => handleRegisterFaceIdOrPasskey('platform')}
                  disabled={isAuthBusy}
                  className="px-4 py-3 text-xs sm:text-sm font-semibold bg-[#9B1B30] hover:bg-[#7D1526] text-white rounded-xl transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <Fingerprint className="w-4 h-4 shrink-0" />
                  <span>
                    {securityConfig.credentialId
                      ? `Thiết lập lại ${deviceAuthLabel}`
                      : `Kích hoạt ${deviceAuthLabel}`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRegisterFaceIdOrPasskey('any')}
                  disabled={isAuthBusy}
                  className="px-4 py-3 text-xs sm:text-sm font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
                >
                  <KeyRound className="w-4 h-4 shrink-0" />
                  <span>Đăng ký Passkey bằng iPhone / iPad (quét QR)</span>
                </button>

                {securityConfig.credentialId && (
                  <button
                    type="button"
                    onClick={handleUnlockWithFaceIdOrPasskey}
                    disabled={isAuthBusy}
                    className="px-4 py-3 text-xs sm:text-sm font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    Kiểm tra xác thực thử
                  </button>
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Mobile Bottom Tab Bar (3 tabs) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 items-center h-16 pb-safe">
        <button
          onClick={() => setActiveSection('tongquan')}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium cursor-pointer ${
            activeSection === 'tongquan'
              ? 'text-[#9B1B30] dark:text-[#f0657b] font-bold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Layers className="w-5 h-5" />
          <span className="mt-1">Tổng quan</span>
        </button>

        <button
          onClick={() => setActiveSection('chitiet')}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium cursor-pointer ${
            activeSection === 'chitiet'
              ? 'text-[#9B1B30] dark:text-[#f0657b] font-bold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Filter className="w-5 h-5" />
          <span className="mt-1">Chi tiết</span>
        </button>

        <button
          onClick={() => setActiveSection('tag')}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium cursor-pointer ${
            activeSection === 'tag'
              ? 'text-[#9B1B30] dark:text-[#f0657b] font-bold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <SlidersHorizontal className="w-5 h-5" />
          <span className="mt-1">#Tag</span>
        </button>
      </nav>

      {/* Modal: Thêm #Tag mới */}
      {addTagModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setAddTagModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#9B1B30] dark:text-[#f0657b]" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Thêm #Tag mới
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAddTagModalOpen(false)}
                aria-label="Đóng hộp thoại thêm tag"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomTag} className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Tên #Tag mới
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  placeholder="Ví dụ: Điện nước, Học phí, Y tế, Thuế TNCN..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#9B1B30]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Chiều dòng tiền áp dụng
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { value: 'OUT' as const, label: 'Tiền ra (-)' },
                    { value: 'IN' as const, label: 'Tiền vào (+)' },
                    { value: 'BOTH' as const, label: 'Cả 2 chiều' }
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setNewTagDirection(opt.value)}
                      className={`px-3 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                        newTagDirection === opt.value
                          ? 'bg-[#9B1B30] border-[#9B1B30] text-white'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Từ khóa nhận diện (ngăn cách bởi dấu phẩy)
                </label>
                <textarea
                  rows={3}
                  value={newTagKeywordsInput}
                  onChange={(e) => setNewTagKeywordsInput(e.target.value)}
                  placeholder="Ví dụ: dien luc, evn, tien dien, hoa don dien..."
                  className="w-full px-3.5 py-2.5 text-xs font-mono-tabular rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#9B1B30]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Mô tả ngắn (tùy chọn)
                </label>
                <input
                  type="text"
                  value={newTagDescription}
                  onChange={(e) => setNewTagDescription(e.target.value)}
                  placeholder="Ghi chú mục đích phân loại cho #Tag này..."
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#9B1B30]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setAddTagModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-[#9B1B30] hover:bg-[#7D1526] text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Lưu #Tag</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Xác nhận xóa #Tag */}
      {deletingRuleTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDeletingRuleTarget(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Xác nhận xóa #Tag
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeletingRuleTarget(null)}
                aria-label="Đóng hộp thoại xác nhận xóa tag"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                Bạn có chắc chắn muốn xóa #Tag{' '}
                <strong className="text-slate-900 dark:text-white">
                  &ldquo;{deletingRuleTarget.category}&rdquo;
                </strong>{' '}
                không? Các giao dịch đang gắn nhãn này (trừ các dòng đã chỉnh tay) sẽ được phân loại lại tự động.
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setDeletingRuleTarget(null)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteCustomTag(deletingRuleTarget.id)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-700 text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Xóa #Tag</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
