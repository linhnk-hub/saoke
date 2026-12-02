import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Filter,
  Fingerprint,
  KeyRound,
  Layers,
  Lock,
  Moon,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Wallet,
  X
} from 'lucide-react';
import {
  SheetImportSummary,
  StatementSummaryMetadata,
  TagRule,
  TransactionCategory,
  TransactionRecord
} from './types/ipcas';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_STATEMENT_METADATA,
  DEFAULT_TAG_RULES,
  evaluateAiTagMatch,
  evaluateTransactionClassification,
  INCOME_CATEGORIES,
  mergeDefaultTagRules,
  normalizeVietnamese,
  parseAttachedIpcasDataset,
  suggestAiKeywordsForNewTag
} from './utils/ipcasClassifier';
import { parseIpcasExcelFiles } from './utils/excelParser';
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

const STORAGE_KEY_TX = 'saoke_ipcas_transactions_v3';
const STORAGE_KEY_RULES = 'saoke_ipcas_rules_v3';
const STORAGE_KEY_META = 'saoke_ipcas_meta_v3';

const PINNED_OVERVIEW_TAGS = new Set<string>(['Đoàn phí', 'Ủng hộ']);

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
      if (saved) return mergeDefaultTagRules(JSON.parse(saved));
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
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage error
    }
    return parseAttachedIpcasDataset(DEFAULT_TAG_RULES);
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

  const [sheetSummaries, setSheetSummaries] = useState<SheetImportSummary[]>([]);

  // Navigation & Filters
  const [activeSection, setActiveSection] = useState<
    'overview' | 'ledger' | 'rules' | 'security'
  >('overview');
  const [selectedYear, setSelectedYear] = useState<number | 'ALL'>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<number | 'ALL'>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<
    TransactionCategory | 'ALL' | 'TOTAL_INCOME'
  >('ALL');
  const [aiTagFilter, setAiTagFilter] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [directionFilter, setDirectionFilter] = useState<'ALL' | 'IN' | 'OUT'>('ALL');

  // Upload & Notification status
  const [isParsingExcel, setIsParsingExcel] = useState<boolean>(false);
  const [appendMode, setAppendMode] = useState<boolean>(false);
  const [loadMenuOpen, setLoadMenuOpen] = useState<boolean>(false);
  const [lockMenuOpen, setLockMenuOpen] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadMenuRef = useRef<HTMLDivElement | null>(null);
  const lockMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!loadMenuOpen && !lockMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (loadMenuRef.current && !loadMenuRef.current.contains(event.target as Node)) {
        setLoadMenuOpen(false);
      }
      if (lockMenuRef.current && !lockMenuRef.current.contains(event.target as Node)) {
        setLockMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLoadMenuOpen(false);
        setLockMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [loadMenuOpen, lockMenuOpen]);

  // Rule Editor & Add Custom Tag State
  const [newKeywordByRule, setNewKeywordByRule] = useState<Record<string, string>>({});
  const [addTagModalOpen, setAddTagModalOpen] = useState<boolean>(false);
  const [newTagName, setNewTagName] = useState<string>('');
  const [newTagDirection, setNewTagDirection] = useState<'IN' | 'OUT' | 'BOTH'>('OUT');
  const [newTagKeywordsInput, setNewTagKeywordsInput] = useState<string>('');
  const [newTagDescription, setNewTagDescription] = useState<string>('');
  const [newTagAiHintCount, setNewTagAiHintCount] = useState<number | null>(null);

  // Authentication State (WebAuthn + fixed PBKDF2-SHA256 master password verifier)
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

  const handleUnlockWithFaceIdOrPasskey = async () => {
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
          'Không thể xác thực sinh trắc học. Vui lòng thử lại hoặc nhập mật khẩu bên dưới.'
      );
    }
  };

  const handleUnlockWithPin = async (e: React.FormEvent) => {
    e.preventDefault();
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
    try {
      localStorage.setItem(STORAGE_KEY_TX, JSON.stringify(transactions));
      localStorage.setItem(STORAGE_KEY_META, JSON.stringify(metadata));
    } catch {
      // ignore quota error
    }
  }, [transactions, metadata]);

  const handleReclassifyAll = (updatedRules: TagRule[] = rules) => {
    setTransactions((prev) =>
      prev.map((tx) => {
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
      })
    );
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
        setSelectedYear('ALL');
        setSelectedMonth('ALL');
        setSelectedCategory('ALL');
        setAiTagFilter(false);
        setStatusMessage(
          `Đã nạp thành công ${result.transactions.length.toLocaleString('vi-VN')} giao dịch từ ${result.sheetSummaries.length} sheet (${result.metadata.statementPeriod}).`
        );
      }
    } catch (err) {
      setStatusMessage(
        `Lỗi khi đọc file sao kê: ${err instanceof Error ? err.message : 'Định dạng không hợp lệ'}`
      );
    } finally {
      setIsParsingExcel(false);
    }
  };

  const handleResetToAttachedFile = () => {
    const initialData = parseAttachedIpcasDataset(rules);
    setTransactions(initialData);
    setMetadata(DEFAULT_STATEMENT_METADATA);
    setSheetSummaries([]);
    localStorage.removeItem(STORAGE_KEY_TX);
    setSelectedYear('ALL');
    setSelectedMonth('ALL');
    setSelectedCategory('ALL');
    setAiTagFilter(false);
    setStatusMessage('Đã đặt lại dữ liệu từ file sao kê năm 2011 đính kèm.');
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const handleManualCategoryChange = (txId: string, newCat: TransactionCategory) => {
    setTransactions((prev) =>
      prev.map((tx) =>
        tx.id === txId
          ? {
              ...tx,
              category: newCat,
              isUnclear: false,
              manualOverride: true
            }
          : tx
      )
    );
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
    const list: string[] = [...DEFAULT_CATEGORIES];
    const seen = new Set(list.map((c) => normalizeVietnamese(c)));
    rules.forEach((r) => {
      const norm = normalizeVietnamese(r.category);
      if (norm && !seen.has(norm)) {
        seen.add(norm);
        list.push(r.category);
      }
    });
    transactions.forEach((t) => {
      const norm = normalizeVietnamese(t.category);
      if (norm && !seen.has(norm)) {
        seen.add(norm);
        list.push(t.category);
      }
    });
    return list;
  }, [rules, transactions]);

  const handleOpenAddTagModal = () => {
    setNewTagName('');
    setNewTagDirection('OUT');
    setNewTagKeywordsInput('');
    setNewTagDescription('');
    setNewTagAiHintCount(null);
    setAddTagModalOpen(true);
  };

  const handleRunAiKeywordSuggestion = (nameVal: string = newTagName, dirVal: 'IN' | 'OUT' | 'BOTH' = newTagDirection) => {
    const trimmed = nameVal.trim();
    if (!trimmed) return;
    const suggestion = suggestAiKeywordsForNewTag(trimmed, dirVal, transactions);
    if (suggestion.suggestedKeywords.length > 0) {
      setNewTagKeywordsInput(suggestion.suggestedKeywords.join(', '));
    }
    setNewTagAiHintCount(suggestion.matchedTransactionsCount);
  };

  const handleCreateCustomTag = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = newTagName.trim();
    if (!cleanedName) return;

    const existing = rules.find(
      (r) => normalizeVietnamese(r.category) === normalizeVietnamese(cleanedName)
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
        description:
          newTagDescription.trim() ||
          `Nhận diện các giao dịch thuộc nhóm "${cleanedName}"`,
        isCustom: true
      };
      updatedRules = [newRule, ...rules];
    }

    setRules(updatedRules);
    handleReclassifyAll(updatedRules);
    setSelectedCategory(existing ? existing.category : cleanedName);
    setAiTagFilter(true);
    setAddTagModalOpen(false);
    setStatusMessage(`Đã thêm #Tag "${cleanedName}" và bật bộ lọc AI phù hợp theo tag.`);
    setTimeout(() => setStatusMessage(null), 4500);
  };

  const handleDeleteCustomTag = (ruleId: string) => {
    const target = rules.find((r) => r.id === ruleId);
    if (!target || !target.isCustom) return;
    const updated = rules.filter((r) => r.id !== ruleId);
    setRules(updated);
    if (selectedCategory === target.category) {
      setSelectedCategory('ALL');
    }
    handleReclassifyAll(updated);
  };

  const handleRemoveKeyword = (ruleId: string, kwToRemove: string) => {
    const updated = rules.map((r) => {
      if (r.id !== ruleId) return r;
      return { ...r, keywords: r.keywords.filter((k) => k !== kwToRemove) };
    });
    setRules(updated);
    handleReclassifyAll(updated);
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

  const aiMatchMap = useMemo(() => {
    const map = new Map<string, { isDirectCategory: boolean; reason?: string; suggestedTag?: string }>();
    if (!aiTagFilter) return map;

    if (selectedCategory !== 'ALL') {
      transactions.forEach((t) => {
        const res = evaluateAiTagMatch(t, selectedCategory, rules);
        if (res.matched) {
          map.set(t.id, {
            isDirectCategory: res.isDirectCategory,
            reason: res.reason,
            suggestedTag: selectedCategory
          });
        }
      });
    } else {
      const candidateRules = rules.filter(
        (r) => r.category !== 'Khác' && r.category !== 'Chuyển khoản & Thanh toán'
      );
      transactions.forEach((t) => {
        for (const r of candidateRules) {
          const res = evaluateAiTagMatch(t, r.category, rules);
          if (res.matched) {
            map.set(t.id, {
              isDirectCategory: res.isDirectCategory,
              reason: res.isDirectCategory ? undefined : res.reason,
              suggestedTag: r.category
            });
            break;
          }
        }
      });
    }
    return map;
  }, [aiTagFilter, selectedCategory, transactions, rules]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return transactions.filter((t) => {
      if (selectedYear !== 'ALL' && t.year !== selectedYear) return false;
      if (selectedMonth !== 'ALL' && t.month !== selectedMonth) return false;
      if (aiTagFilter) {
        if (!aiMatchMap.has(t.id)) return false;
      } else if (selectedCategory === 'TOTAL_INCOME') {
        if (!INCOME_CATEGORIES.includes(t.category)) return false;
      } else if (selectedCategory !== 'ALL' && t.category !== selectedCategory) {
        return false;
      }
      if (directionFilter === 'IN' && t.credit <= 0) return false;
      if (directionFilter === 'OUT' && t.debit <= 0) return false;
      if (q) {
        const hay = `${t.description} ${t.displayDate} ${t.refNo} ${t.trcd} ${t.trcdnm} ${t.category} ${t.sheetName} ${t.credit} ${t.debit}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, selectedYear, selectedMonth, selectedCategory, aiTagFilter, aiMatchMap, directionFilter, searchQuery]);

  const aiExtraMatchedIds = useMemo(() => {
    if (!aiTagFilter || selectedCategory === 'ALL' || selectedCategory === 'TOTAL_INCOME') {
      return [] as string[];
    }
    return filteredTransactions
      .filter((t) => {
        const info = aiMatchMap.get(t.id);
        return info && !info.isDirectCategory;
      })
      .map((t) => t.id);
  }, [aiTagFilter, selectedCategory, filteredTransactions, aiMatchMap]);

  const handleApplyAiTagMatches = () => {
    if (selectedCategory === 'ALL' || selectedCategory === 'TOTAL_INCOME' || aiExtraMatchedIds.length === 0) {
      return;
    }
    const idSet = new Set(aiExtraMatchedIds);
    setTransactions((prev) =>
      prev.map((tx) =>
        idSet.has(tx.id)
          ? {
              ...tx,
              category: selectedCategory,
              isUnclear: false,
              manualOverride: true
            }
          : tx
      )
    );
    setStatusMessage(`Đã áp dụng gán #Tag "${selectedCategory}" cho ${aiExtraMatchedIds.length} giao dịch do AI đề xuất.`);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  // Compute KPIs including: Tổng thu nhập (lương, phụ cấp, ăn ca, ngoài giờ), Tổng chi tiêu, Số dư đầu năm, Số dư cuối năm
  const kpiMetrics = useMemo(() => {
    // Sort chronologically for accurate opening & closing balances
    const chrono = [...filteredTransactions].sort((a, b) =>
      a.date > b.date ? 1 : a.date < b.date ? -1 : 0
    );

    let totalCredit = 0;
    let totalDebit = 0;
    let salaryTotal = 0;
    let salaryCount = 0;
    let bonusTotal = 0;
    let bonusCount = 0;
    let mealTotal = 0;
    let mealCount = 0;
    let overtimeTotal = 0;
    let overtimeCount = 0;
    let feeTotal = 0;
    let feeCount = 0;
    let overdraftInterestTotal = 0;
    let interestTotal = 0;

    chrono.forEach((t) => {
      totalCredit += t.credit;
      totalDebit += t.debit;
      if (t.category === 'Lương') {
        salaryTotal += t.credit;
        salaryCount++;
      } else if (t.category === 'Thưởng & Phụ cấp') {
        bonusTotal += t.credit;
        bonusCount++;
      } else if (t.category === 'Ăn ca') {
        mealTotal += t.credit;
        mealCount++;
      } else if (t.category === 'Ngoài giờ') {
        overtimeTotal += t.credit;
        overtimeCount++;
      } else if (t.category === 'Phí dịch vụ') {
        feeTotal += t.debit;
        feeCount++;
      } else if (t.category === 'Lãi thấu chi') {
        overdraftInterestTotal += t.debit;
        feeCount++;
      } else if (t.category === 'Lãi tiền gửi') {
        interestTotal += t.credit;
      }
    });

    // Tổng thu nhập = Lương + Thưởng & Phụ cấp + Ăn ca + Ngoài giờ
    const totalIncome = salaryTotal + bonusTotal + mealTotal + overtimeTotal;
    const totalIncomeCount = salaryCount + bonusCount + mealCount + overtimeCount;

    // Số dư đầu năm / đầu kỳ & Số dư cuối năm / cuối kỳ
    const openingBalance = chrono.length > 0 ? chrono[0].beforeBalance : 0;
    const openingDate = chrono.length > 0 ? chrono[0].displayDate : '—';
    const closingBalance = chrono.length > 0 ? chrono[chrono.length - 1].balance : 0;
    const closingDate = chrono.length > 0 ? chrono[chrono.length - 1].displayDate : '—';

    // Tổng chi tiêu:
    // Trong sao kê IPCAS, một số giao dịch rút tiền ATM/quầy có thể không nằm trong danh sách lọc hoặc nằm ở dòng ghi nợ trực tiếp.
    // Khi xem toàn kỳ (selectedCategory === 'ALL'), Tổng chi tiêu thực tế từ tài khoản = max(Tổng ghi nợ trực tiếp, Số dư đầu + Tổng tiền vào - Số dư cuối).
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
      totalDebit,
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
      mealTotal,
      mealCount,
      overtimeTotal,
      overtimeCount,
      feeTotal,
      feeCount,
      overdraftInterestTotal,
      interestTotal
    };
  }, [filteredTransactions, selectedCategory, searchQuery, directionFilter]);

  const periodBreakdown = useMemo(() => {
    const isSingleYear = availableYears.length === 1 || selectedYear !== 'ALL';
    const chronoAll = [...transactions].sort((a, b) =>
      a.date > b.date ? 1 : a.date < b.date ? -1 : 0
    );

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
        openingBalance: t.beforeBalance,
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

      if (t.category === 'Lương') {
        existing.salary += t.credit;
        existing.totalIncome += t.credit;
      }
      if (t.category === 'Thưởng & Phụ cấp') {
        existing.bonus += t.credit;
        existing.totalIncome += t.credit;
      }
      if (t.category === 'Ăn ca' || t.category === 'Ngoài giờ') {
        existing.mealAndOt += t.credit;
        existing.totalIncome += t.credit;
      }
      if (t.category === 'Phí dịch vụ' || t.category === 'Lãi thấu chi') {
        existing.feeAndOverdraft += t.debit;
      }
      if (t.category === 'Lãi tiền gửi') {
        existing.interest += t.credit;
      }

      existing.totalSpending = Math.max(
        existing.totalOut,
        existing.openingBalance + existing.totalIn - existing.closingBalance
      );

      map.set(key, existing);
    });

    return Array.from(map.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [transactions, availableYears, selectedYear]);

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

    const customCategories = new Set(rules.filter((r) => r.isCustom).map((r) => r.category));
    return Array.from(map.values()).filter(
      (x) => x.count > 0 || PINNED_OVERVIEW_TAGS.has(x.category) || customCategories.has(x.category)
    );
  }, [filteredTransactions, allCategories, rules]);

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
        <a
          href="#overview"
          onClick={(e) => {
            e.preventDefault();
            setActiveSection('overview');
          }}
          className="text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          SAO KÊ
        </a>

        {/* Zone 2: 3 concise single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-white/90">
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              setActiveSection('overview');
            }}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 ${
              activeSection === 'overview'
                ? 'underline decoration-[#C5A059] decoration-2 underline-offset-8 text-white font-semibold'
                : ''
            }`}
          >
            Tổng quan
          </a>
          <a
            href="#ledger"
            onClick={(e) => {
              e.preventDefault();
              setActiveSection('ledger');
            }}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 ${
              activeSection === 'ledger'
                ? 'underline decoration-[#C5A059] decoration-2 underline-offset-8 text-white font-semibold'
                : ''
            }`}
          >
            Chi tiết
          </a>
          <a
            href="#rules"
            onClick={(e) => {
              e.preventDefault();
              setActiveSection('rules');
            }}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 ${
              activeSection === 'rules'
                ? 'underline decoration-[#C5A059] decoration-2 underline-offset-8 text-white font-semibold'
                : ''
            }`}
          >
            #Tag
          </a>
        </nav>

        {/* Zone 3: Load file dropdown + Lock menu + Theme toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <div ref={loadMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setLoadMenuOpen((prev) => !prev)}
              disabled={isParsingExcel}
              aria-expanded={loadMenuOpen}
              aria-haspopup="menu"
              className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-900 bg-[#E5C158] hover:bg-[#D8B243] rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 min-h-[38px] cursor-pointer shadow-xs"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>{isParsingExcel ? 'Đang đọc file...' : 'Load file'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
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
                    <div className="text-xs sm:text-sm font-semibold">Load file</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Nạp mới file Excel (.xlsx) hoặc CSV
                    </div>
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
                    <div className="text-xs sm:text-sm font-semibold">Load nối thêm năm</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Ghép thêm file sao kê của năm khác
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>

          <div ref={lockMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setLockMenuOpen((prev) => !prev)}
              aria-expanded={lockMenuOpen}
              aria-haspopup="menu"
              title="Khóa màn hình & đăng ký Face ID / Passkey"
              aria-label="Khóa màn hình"
              className="p-2 text-white/90 hover:text-white bg-white/10 hover:bg-white/20 rounded-xl transition-colors min-h-[38px] min-w-[38px] flex items-center justify-center cursor-pointer"
            >
              <Lock className="w-4 h-4" />
            </button>

            {lockMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-60 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1.5 z-50 text-slate-800 dark:text-slate-100"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setLockMenuOpen(false);
                    setIsLocked(true);
                  }}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-2.5 cursor-pointer text-xs sm:text-sm font-semibold"
                >
                  <Lock className="w-4 h-4 text-[#9B1B30] dark:text-[#f0657b] shrink-0" />
                  <span>Khóa màn hình ngay</span>
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setLockMenuOpen(false);
                    setActiveSection('security');
                  }}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-2.5 cursor-pointer text-xs sm:text-sm font-medium"
                >
                  <Fingerprint className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>Đăng ký Face ID / Passkey</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setDarkMode(!darkMode)}
            aria-label="Chuyển đổi giao diện sáng / tối"
            title="Chuyển đổi giao diện sáng / tối"
            className="p-2 text-white/90 hover:text-white bg-white/10 hover:bg-white/20 rounded-xl transition-colors min-h-[38px] min-w-[38px] flex items-center justify-center cursor-pointer"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* LOCK SCREEN OVERLAY */}
      {isLocked && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-7 shadow-2xl space-y-4 text-center">
            {authMessage && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 text-left">
                {authMessage}
              </div>
            )}

            <form onSubmit={handleUnlockWithPin} className="space-y-3">
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  autoComplete="current-password"
                  value={unlockPinInput}
                  onChange={(e) => setUnlockPinInput(e.target.value)}
                  placeholder="Nhập mật khẩu..."
                  className="flex-1 px-3.5 py-2.5 text-center font-mono-tabular text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:border-[#9B1B30]"
                />
                <button
                  type="submit"
                  disabled={isAuthBusy}
                  className="px-4 py-2.5 text-xs sm:text-sm font-semibold bg-[#9B1B30] hover:bg-[#7D1526] text-white rounded-xl transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  {isAuthBusy ? 'Đang kiểm tra...' : 'Mở khóa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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


        {/* PRIMARY 4-COLUMN KPI ROW: Tổng thu nhập, Tổng chi tiêu, Số dư đầu năm, Số dư cuối năm */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* KPI 1: Tổng thu nhập (lương, phụ cấp, ăn ca, ngoài giờ) */}
          <div
            onClick={() => {
              setSelectedCategory(selectedCategory === 'TOTAL_INCOME' ? 'ALL' : 'TOTAL_INCOME');
              setActiveSection('ledger');
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between hover:border-[#9B1B30] transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Tổng thu nhập (lương, phụ cấp, ăn ca, ngoài giờ)
              </span>
              <ArrowDownRight className="w-4 h-4 text-[#1E6B38] shrink-0" />
            </div>
            <div className="text-xl sm:text-2xl font-bold font-mono-tabular text-[#1E6B38] dark:text-emerald-400">
              +{formatVND(kpiMetrics.totalIncome)}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono-tabular">{kpiMetrics.totalIncomeCount} khoản thu nhập</span>
              <span aria-hidden="true">·</span>
              <span>Lãi TG: +{formatVND(kpiMetrics.interestTotal)}</span>
            </div>
          </div>

          {/* KPI 2: Tổng chi tiêu */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Tổng chi tiêu (rút tiền, phí, chuyển khoản ra)
              </span>
              <ArrowUpRight className="w-4 h-4 text-rose-600 shrink-0" />
            </div>
            <div className="text-xl sm:text-2xl font-bold font-mono-tabular text-rose-600 dark:text-rose-400">
              -{formatVND(kpiMetrics.totalSpending)}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span>Phí DV: -{formatVND(kpiMetrics.feeTotal)}</span>
              <span aria-hidden="true">·</span>
              <span>Lãi TC: -{formatVND(kpiMetrics.overdraftInterestTotal)}</span>
            </div>
          </div>

          {/* KPI 3: Số dư đầu năm */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Số dư đầu năm
              </span>
              <Wallet className="w-4 h-4 text-slate-400 shrink-0" />
            </div>
            <div className="text-xl sm:text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white">
              {formatVND(kpiMetrics.openingBalance)}
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span>Số dư trước GD đầu kỳ ({kpiMetrics.openingDate})</span>
            </div>
          </div>

          {/* KPI 4: Số dư cuối năm */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Số dư cuối năm
              </span>
              <Wallet className="w-4 h-4 text-[#9B1B30] dark:text-[#f0657b] shrink-0" />
            </div>
            <div className="text-xl sm:text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white">
              {formatVND(kpiMetrics.closingBalance)}
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span>Số dư sau GD cuối kỳ ({kpiMetrics.closingDate})</span>
            </div>
          </div>
        </section>

        {/* SECONDARY 4-COLUMN BREAKDOWN ROW: Lương, Thưởng & phụ cấp, Ăn ca & ngoài giờ, Phí dịch vụ */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div
            onClick={() => {
              setSelectedCategory(selectedCategory === 'Lương' ? 'ALL' : 'Lương');
              setActiveSection('ledger');
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 hover:border-[#9B1B30] transition-colors cursor-pointer"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Lương (kỳ 1, kỳ 2, V2)
            </div>
            <div className="text-base sm:text-lg font-bold font-mono-tabular text-[#1E6B38] dark:text-emerald-400 mt-1">
              +{formatVND(kpiMetrics.salaryTotal)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
              {kpiMetrics.salaryCount} giao dịch
            </div>
          </div>

          <div
            onClick={() => {
              setSelectedCategory(
                selectedCategory === 'Thưởng & Phụ cấp' ? 'ALL' : 'Thưởng & Phụ cấp'
              );
              setActiveSection('ledger');
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 hover:border-[#9B1B30] transition-colors cursor-pointer"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Thưởng & phụ cấp (BSL, lễ, tết)
            </div>
            <div className="text-base sm:text-lg font-bold font-mono-tabular text-[#9A742B] dark:text-[#E5C158] mt-1">
              +{formatVND(kpiMetrics.bonusTotal)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
              {kpiMetrics.bonusCount} giao dịch
            </div>
          </div>

          <div
            onClick={() => {
              setSelectedCategory(selectedCategory === 'Ăn ca' ? 'Ngoài giờ' : 'Ăn ca');
              setActiveSection('ledger');
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 hover:border-[#9B1B30] transition-colors cursor-pointer"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Ăn ca & ngoài giờ
            </div>
            <div className="text-base sm:text-lg font-bold font-mono-tabular text-[#9A742B] dark:text-[#E5C158] mt-1">
              +{formatVND(kpiMetrics.mealTotal + kpiMetrics.overtimeTotal)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
              Ăn ca: +{formatVND(kpiMetrics.mealTotal)} · NG: +{formatVND(kpiMetrics.overtimeTotal)}
            </div>
          </div>

          <div
            onClick={() => {
              setSelectedCategory(selectedCategory === 'Phí dịch vụ' ? 'ALL' : 'Phí dịch vụ');
              setActiveSection('ledger');
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 hover:border-[#9B1B30] transition-colors cursor-pointer"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Phí dịch vụ & lãi thấu chi
            </div>
            <div className="text-base sm:text-lg font-bold font-mono-tabular text-rose-600 dark:text-rose-400 mt-1">
              -{formatVND(kpiMetrics.feeTotal + kpiMetrics.overdraftInterestTotal)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
              {kpiMetrics.feeCount} giao dịch
            </div>
          </div>
        </section>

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

          {/* Search Input + AI Filter + Add Tag above #Tag Filter */}
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm nội dung (rem), số tiền, #Tag..."
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 focus:outline-none focus:border-[#9B1B30]"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setAiTagFilter((prev) => !prev)}
                  className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl border transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    aiTagFilter
                      ? 'bg-[#9B1B30] text-white border-[#9B1B30]'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#9B1B30]'
                  }`}
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>{aiTagFilter ? 'Đang bật Bộ lọc AI' : 'Bộ lọc AI'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenAddTagModal}
                  className="px-3.5 py-2 text-xs sm:text-sm font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl hover:opacity-90 transition-opacity flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Thêm tag mới</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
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
                Tất cả ({transactions.length})
              </button>

              <button
                onClick={() => setSelectedCategory('TOTAL_INCOME')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === 'TOTAL_INCOME'
                    ? 'bg-[#1E6B38] text-white'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-[#1E6B38] dark:text-emerald-400 hover:bg-emerald-100'
                }`}
              >
                Tổng thu nhập
              </button>

              {allCategories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {aiTagFilter && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-xs">
                <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
                  <Sparkles className="w-4 h-4 text-[#9B1B30] dark:text-[#E5C158] shrink-0" />
                  <span>
                    {selectedCategory === 'ALL'
                      ? `Bộ lọc AI đang nhận diện ${filteredTransactions.length} giao dịch khớp ngữ nghĩa với các #Tag đã cấu hình.`
                      : selectedCategory === 'TOTAL_INCOME'
                      ? `Bộ lọc AI đang lọc ${filteredTransactions.length} giao dịch thuộc nhóm Tổng thu nhập.`
                      : `Bộ lọc AI tìm thấy ${filteredTransactions.length} giao dịch phù hợp với #Tag "${selectedCategory}"${
                          aiExtraMatchedIds.length > 0
                            ? ` (gồm ${aiExtraMatchedIds.length} giao dịch gợi ý mới)`
                            : ''
                        }.`}
                  </span>
                </div>
                {aiExtraMatchedIds.length > 0 &&
                  selectedCategory !== 'ALL' &&
                  selectedCategory !== 'TOTAL_INCOME' && (
                    <button
                      type="button"
                      onClick={handleApplyAiTagMatches}
                      className="px-3 py-1.5 text-xs font-semibold bg-[#9B1B30] hover:bg-[#7D1526] text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Gán #{selectedCategory} cho {aiExtraMatchedIds.length} dòng gợi ý
                    </button>
                  )}
              </div>
            )}
          </div>
        </section>

        {/* SECTION 1: OVERVIEW (Tổng quan) */}
        {activeSection === 'overview' && (
          <div className="space-y-6">

            {/* Period Financial Matrix with Opening Balance, Total Income, Total Spending, Closing Balance */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    Bảng tổng hợp thu nhập, chi tiêu và số dư theo kỳ
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tổng thu nhập bao gồm Lương + Thưởng & phụ cấp + Ăn ca + Ngoài giờ. Bấm vào một dòng để xem chi tiết
                  </p>
                </div>
                <button
                  onClick={() => setActiveSection('ledger')}
                  className="text-xs font-semibold text-[#9B1B30] dark:text-[#f0657b] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Xem chi tiết ({filteredTransactions.length}) →
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4">Kỳ sao kê</th>
                      <th className="py-3 px-4 text-right">Số dư đầu kỳ</th>
                      <th className="py-3 px-4 text-right">Tổng thu nhập</th>
                      <th className="py-3 px-4 text-right">Lương</th>
                      <th className="py-3 px-4 text-right">Thưởng & phụ cấp</th>
                      <th className="py-3 px-4 text-right">Ăn ca & ngoài giờ</th>
                      <th className="py-3 px-4 text-right">Tổng chi tiêu</th>
                      <th className="py-3 px-4 text-right">Số dư cuối kỳ</th>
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
                          setActiveSection('ledger');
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

            {/* Two-Column Split: #Tag Breakdown & Transactions Preview */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Thống kê theo nhóm #Tag
                    </h3>
                    <button
                      onClick={() => setActiveSection('rules')}
                      className="text-xs font-semibold text-[#9B1B30] dark:text-[#f0657b] hover:underline cursor-pointer"
                    >
                      Chỉnh sửa #Tag →
                    </button>
                  </div>

                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {/* Tổng thu nhập summary row */}
                    <div
                      onClick={() => {
                        setSelectedCategory('TOTAL_INCOME');
                        setActiveSection('ledger');
                      }}
                      className="py-3.5 flex items-center justify-between gap-4 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30 px-2 rounded-lg cursor-pointer transition-colors"
                    >
                      <div>
                        <div className="text-sm font-bold text-[#1E6B38] dark:text-emerald-400">
                          Tổng thu nhập
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono-tabular">{kpiMetrics.totalIncomeCount} giao dịch</span>
                          <span aria-hidden="true"> · </span>
                          <span>Lương + Thưởng + Ăn ca + Ngoài giờ</span>
                        </div>
                      </div>
                      <div className="text-right font-mono-tabular">
                        <div className="text-sm font-bold text-[#1E6B38] dark:text-emerald-400">
                          +{formatVND(kpiMetrics.totalIncome)}
                        </div>
                      </div>
                    </div>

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
                            setActiveSection('ledger');
                          }}
                          className="py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 rounded-lg cursor-pointer transition-colors"
                        >
                          <div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-white">
                              {item.category}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-mono-tabular">{item.count} giao dịch</span>
                              <span aria-hidden="true"> · </span>
                              <span>Bấm để lọc</span>
                            </div>
                          </div>
                          <div className="text-right font-mono-tabular">
                            <div
                              className={`text-sm font-bold ${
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
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                  <span>Phân tích trực tiếp từ trường rem, trcd, trcdnm</span>
                  <button
                    onClick={() => handleReclassifyAll()}
                    className="font-semibold text-slate-800 dark:text-slate-200 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Quét lại #Tag</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Danh sách giao dịch đã phân tích ({filteredTransactions.length})
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Dữ liệu thực tế từ file sao kê của bạn
                      </p>
                    </div>
                    <button
                      onClick={() => setActiveSection('ledger')}
                      className="text-xs font-semibold text-[#9B1B30] dark:text-[#f0657b] hover:underline cursor-pointer"
                    >
                      Mở bảng chi tiết →
                    </button>
                  </div>

                  <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[520px] overflow-y-auto pr-1">
                    {filteredTransactions.map((tx) => {
                      const isCredit = tx.credit > 0;
                      return (
                        <div
                          key={tx.id}
                          className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="space-y-1 pr-2">
                            <div className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                              {tx.description}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-mono-tabular">{tx.displayDate}</span>
                              {tx.trTime && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono-tabular">{tx.trTime}</span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-[#9B1B30] dark:text-[#f0657b]">
                                {tx.category}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">{tx.trcd}</span>
                            </div>
                          </div>

                          <div className="sm:text-right shrink-0">
                            <div
                              className={`text-sm font-bold font-mono-tabular ${
                                isCredit
                                  ? 'text-[#1E6B38] dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {isCredit ? `+${formatVND(tx.credit)}` : `-${formatVND(tx.debit)}`}
                            </div>
                            <div className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                              Số dư: {formatVND(tx.balance)}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SECTION 2: CHI TIẾT */}
        {activeSection === 'ledger' && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  Chi tiết giao dịch sao kê ({filteredTransactions.length.toLocaleString('vi-VN')} dòng)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Các cột chuẩn: Ngày (trdt), Diễn giải (rem), Phân loại #Tag, Tiền ra (-), Tiền vào (+), Số dư trước (bftrbal) & sau giao dịch (aftrbal)
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start">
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
                  Không tìm thấy giao dịch nào khớp với điều kiện lọc hiện tại.
                </p>
                <button
                  onClick={() => {
                    setSelectedYear('ALL');
                    setSelectedMonth('ALL');
                    setSelectedCategory('ALL');
                    setAiTagFilter(false);
                    setDirectionFilter('ALL');
                    setSearchQuery('');
                  }}
                  className="px-4 py-2 text-xs font-semibold bg-[#9B1B30] text-white rounded-lg cursor-pointer"
                >
                  Xóa toàn bộ bộ lọc
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4 align-top">Ngày (trdt)</th>
                      <th className="py-3 px-4 align-top">Diễn giải (rem)</th>
                      <th className="py-3 px-4 align-top">Phân loại #Tag</th>
                      <th className="py-3 px-4 text-right align-top">
                        <div>Tiền ra (-)</div>
                        <div className="mt-0.5 text-[11px] font-mono-tabular font-bold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                          {kpiMetrics.totalDebit > 0 ? `-${formatVND(kpiMetrics.totalDebit)}` : '0 ₫'}
                        </div>
                      </th>
                      <th className="py-3 px-4 text-right align-top">
                        <div>Tiền vào (+)</div>
                        <div className="mt-0.5 text-[11px] font-mono-tabular font-bold text-[#1E6B38] dark:text-emerald-400 whitespace-nowrap">
                          {kpiMetrics.totalCredit > 0 ? `+${formatVND(kpiMetrics.totalCredit)}` : '0 ₫'}
                        </div>
                      </th>
                      <th className="py-3 px-4 text-right align-top">Số dư trước (bftrbal)</th>
                      <th className="py-3 px-4 text-right align-top">Số dư sau (aftrbal)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs sm:text-sm">
                    {filteredTransactions.slice(0, 600).map((tx) => {
                      const aiInfo = aiMatchMap.get(tx.id);
                      return (
                        <tr
                          key={tx.id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          <td className="py-3 px-4 font-mono-tabular whitespace-nowrap text-slate-800 dark:text-slate-200">
                            <div>{tx.displayDate}</div>
                            {tx.trTime && (
                              <div className="text-[11px] text-slate-400">{tx.trTime}</div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900 dark:text-white max-w-md">
                            <div>{tx.description}</div>
                            {aiInfo && !aiInfo.isDirectCategory && aiInfo.reason && (
                              <div className="mt-1 text-[11px] font-medium text-[#9B1B30] dark:text-[#E5C158] flex items-center gap-1">
                                <Sparkles className="w-3 h-3 shrink-0" />
                                <span>{aiInfo.reason}</span>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <select
                              value={tx.category}
                              onChange={(e) =>
                                handleManualCategoryChange(
                                  tx.id,
                                  e.target.value as TransactionCategory
                                )
                              }
                              aria-label="Đổi phân loại #Tag"
                              className="text-xs font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-900 dark:text-white focus:outline-none focus:border-[#9B1B30] cursor-pointer"
                            >
                              {allCategories.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 px-4 text-right font-mono-tabular whitespace-nowrap text-rose-600 dark:text-rose-400 font-medium">
                            {tx.debit > 0 ? `-${formatVND(tx.debit)}` : '—'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-tabular whitespace-nowrap text-[#1E6B38] dark:text-emerald-400 font-semibold">
                            {tx.credit > 0 ? `+${formatVND(tx.credit)}` : '—'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-tabular whitespace-nowrap text-slate-500 dark:text-slate-400">
                            {formatVND(tx.beforeBalance)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-tabular whitespace-nowrap font-semibold text-slate-900 dark:text-white">
                            {formatVND(tx.balance)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}


        {/* SECTION 4: #TAG RULE ENGINE */}
        {activeSection === 'rules' && (
          <section className="space-y-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  Cấu hình từ khóa tự động gán #Tag
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Hệ thống tự động quét cột <code>rem</code>, <code>trcd</code> và <code>trcdnm</code> để phân loại chính xác từng dòng sao kê.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenAddTagModal}
                  className="px-4 py-2.5 text-xs sm:text-sm font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl hover:opacity-90 transition-opacity flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Thêm tag mới</span>
                </button>
                <button
                  onClick={() => handleReclassifyAll()}
                  className="px-4 py-2.5 text-xs sm:text-sm font-semibold bg-[#9B1B30] text-white rounded-xl hover:bg-[#7D1526] transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Áp dụng & phân loại lại toàn bộ</span>
                </button>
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
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        #Tag: {rule.category}
                      </h3>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono-tabular text-slate-500">
                          {rule.direction === 'IN'
                            ? 'Tiền vào (+)'
                            : rule.direction === 'OUT'
                            ? 'Tiền ra (-)'
                            : 'Cả 2 chiều'}{' '}
                          · Ưu tiên {rule.priority}
                        </span>
                        {rule.isCustom && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomTag(rule.id)}
                            title="Xóa tag tự tạo này"
                            className="p-1 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {rule.description}
                    </p>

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
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(rule.category);
                        setAiTagFilter(true);
                        setActiveSection('ledger');
                      }}
                      className="w-full px-3 py-2 text-xs font-semibold text-[#9B1B30] dark:text-[#E5C158] bg-rose-50/70 dark:bg-slate-800 hover:bg-rose-100/70 dark:hover:bg-slate-700 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>Lọc AI các giao dịch phù hợp với #{rule.category}</span>
                    </button>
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
                  Bảo vệ dữ liệu sao kê cá nhân bằng xác thực sinh trắc học có sẵn trên thiết bị (Face ID / Touch ID trên iPhone, iPad, Mac hoặc Windows Hello / Passkey trên máy tính PC). Cấu hình này cũng được nhúng kèm khi bạn tải file HTML offline.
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

      {/* Mobile Bottom Tab Bar (4 tabs) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 items-center h-16 pb-safe">
        <button
          onClick={() => setActiveSection('overview')}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium cursor-pointer ${
            activeSection === 'overview'
              ? 'text-[#9B1B30] dark:text-[#f0657b] font-bold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Layers className="w-5 h-5" />
          <span className="mt-1">Tổng quan</span>
        </button>

        <button
          onClick={() => setActiveSection('ledger')}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium cursor-pointer ${
            activeSection === 'ledger'
              ? 'text-[#9B1B30] dark:text-[#f0657b] font-bold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Filter className="w-5 h-5" />
          <span className="mt-1">Chi tiết</span>
        </button>

        <button
          onClick={() => setActiveSection('rules')}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium cursor-pointer ${
            activeSection === 'rules'
              ? 'text-[#9B1B30] dark:text-[#f0657b] font-bold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <SlidersHorizontal className="w-5 h-5" />
          <span className="mt-1">#Tag</span>
        </button>

        <button
          onClick={() => setActiveSection('security')}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium cursor-pointer ${
            activeSection === 'security'
              ? 'text-[#9B1B30] dark:text-[#f0657b] font-bold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Fingerprint className="w-5 h-5" />
          <span className="mt-1">Bảo mật</span>
        </button>
      </nav>

      {/* Modal: Thêm tag mới + AI gợi ý từ khóa */}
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
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Từ khóa nhận diện (ngăn cách bởi dấu phẩy)
                  </label>
                  <button
                    type="button"
                    disabled={!newTagName.trim()}
                    onClick={() => handleRunAiKeywordSuggestion()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-rose-50 dark:bg-slate-800 text-[#9B1B30] dark:text-[#E5C158] border border-rose-200 dark:border-slate-700 hover:bg-rose-100 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>AI gợi ý từ khóa từ sao kê</span>
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={newTagKeywordsInput}
                  onChange={(e) => setNewTagKeywordsInput(e.target.value)}
                  placeholder="Ví dụ: dien luc, evn, tien dien, hoa don dien..."
                  className="w-full px-3.5 py-2.5 text-xs font-mono-tabular rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#9B1B30]"
                />
                {newTagAiHintCount !== null && (
                  <p className="text-[11px] font-medium text-[#1E6B38] dark:text-emerald-400">
                    AI đã quét dữ liệu sao kê hiện tại và tìm thấy {newTagAiHintCount.toLocaleString('vi-VN')} giao dịch có thể khớp với bộ từ khóa này.
                  </p>
                )}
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
                  <span>Lưu #Tag & lọc AI</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
