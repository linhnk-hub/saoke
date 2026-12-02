import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Download,
  Filter,
  Fingerprint,
  HelpCircle,
  KeyRound,
  Layers,
  Lock,
  Moon,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Unlock,
  Upload,
  Wallet
} from 'lucide-react';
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
  parseAttachedIpcasDataset
} from './utils/ipcasClassifier';
import { parseIpcasExcelFiles } from './utils/excelParser';
import { openStandaloneHtmlInNewTab } from './utils/offlineHtmlExporter';
import {
  detectDeviceAuthLabel,
  isPlatformAuthenticatorSupported,
  loadSecurityConfig,
  registerPasskeyOrFaceId,
  saveSecurityConfig,
  SecurityAuthConfig,
  verifyPasskeyOrFaceId
} from './utils/webauthnAuth';

const STORAGE_KEY_TX = 'saoke_ipcas_transactions_v3';
const STORAGE_KEY_RULES = 'saoke_ipcas_rules_v3';
const STORAGE_KEY_META = 'saoke_ipcas_meta_v3';

const ALL_CATEGORIES: TransactionCategory[] = [
  'Lương',
  'Thưởng & Phụ cấp',
  'Ăn ca',
  'Ngoài giờ',
  'Phí dịch vụ',
  'Lãi tiền gửi',
  'Lãi thấu chi',
  'Chuyển khoản & Thanh toán',
  'Rút tiền mặt',
  'Khác'
];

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
      if (saved) return JSON.parse(saved);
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
    'overview' | 'ledger' | 'unclear' | 'rules' | 'security'
  >('overview');
  const [selectedYear, setSelectedYear] = useState<number | 'ALL'>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<number | 'ALL'>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<
    TransactionCategory | 'ALL' | 'UNCLEAR'
  >('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [directionFilter, setDirectionFilter] = useState<'ALL' | 'IN' | 'OUT'>('ALL');

  // Upload & Notification status
  const [isParsingExcel, setIsParsingExcel] = useState<boolean>(false);
  const [appendMode, setAppendMode] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Rule Editor State
  const [newKeywordByRule, setNewKeywordByRule] = useState<Record<string, string>>({});

  // Face ID (iOS) & Passkey (PC) Authentication State
  const [securityConfig, setSecurityConfig] = useState<SecurityAuthConfig>(() =>
    loadSecurityConfig()
  );
  const [isLocked, setIsLocked] = useState<boolean>(() => {
    const cfg = loadSecurityConfig();
    return Boolean(cfg.enabled);
  });
  const [pinDraft, setPinDraft] = useState<string>(() => loadSecurityConfig().pinFallback || '');
  const [unlockPinInput, setUnlockPinInput] = useState<string>('');
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [isAuthBusy, setIsAuthBusy] = useState<boolean>(false);
  const [biometricSupported, setBiometricSupported] = useState<boolean>(true);
  const deviceAuthLabel = useMemo(() => detectDeviceAuthLabel(), []);

  useEffect(() => {
    isPlatformAuthenticatorSupported().then((supported) => {
      setBiometricSupported(supported);
    });
  }, []);

  const updateSecurityConfig = (next: SecurityAuthConfig) => {
    setSecurityConfig(next);
    saveSecurityConfig(next);
  };

  const handleRegisterFaceIdOrPasskey = async () => {
    setIsAuthBusy(true);
    setAuthMessage(null);
    const res = await registerPasskeyOrFaceId();
    setIsAuthBusy(false);

    if (res.success && res.credentialId) {
      const nextCfg: SecurityAuthConfig = {
        ...securityConfig,
        enabled: true,
        credentialId: res.credentialId,
        pinFallback: pinDraft.trim() || securityConfig.pinFallback,
        registeredDeviceLabel: res.deviceLabel,
        updatedAt: new Date().toLocaleString('vi-VN')
      };
      updateSecurityConfig(nextCfg);
      setStatusMessage(`Đã kích hoạt đăng nhập bằng ${res.deviceLabel} thành công.`);
      setTimeout(() => setStatusMessage(null), 4000);
    } else {
      setAuthMessage(
        res.error ||
          'Trình duyệt hiện tại chặn hộp thoại Passkey trong khung nhúng. Bạn có thể lưu mã PIN dự phòng hoặc mở ứng dụng ở tab độc lập để đăng ký Face ID / Passkey.'
      );
    }
  };

  const handleUnlockWithFaceIdOrPasskey = async () => {
    setIsAuthBusy(true);
    setAuthMessage(null);
    const res = await verifyPasskeyOrFaceId(securityConfig.credentialId);
    setIsAuthBusy(false);

    if (res.success) {
      setIsLocked(false);
      setUnlockPinInput('');
      setAuthMessage(null);
    } else {
      setAuthMessage(
        res.error ||
          'Không thể xác thực Face ID / Passkey. Vui lòng thử lại hoặc nhập mã PIN dự phòng bên dưới.'
      );
    }
  };

  const handleUnlockWithPin = (e: React.FormEvent) => {
    e.preventDefault();
    const expectedPin = (securityConfig.pinFallback || '').trim();
    if (expectedPin && unlockPinInput.trim() === expectedPin) {
      setIsLocked(false);
      setUnlockPinInput('');
      setAuthMessage(null);
    } else {
      setAuthMessage('Mã PIN không chính xác. Vui lòng kiểm tra lại.');
    }
  };

  const handleSavePinConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pinDraft.trim();
    if (!cleaned) {
      setAuthMessage('Vui lòng nhập mã PIN dự phòng (4 - 6 chữ số) trước khi lưu.');
      return;
    }
    const nextCfg: SecurityAuthConfig = {
      ...securityConfig,
      enabled: true,
      pinFallback: cleaned,
      registeredDeviceLabel: securityConfig.registeredDeviceLabel || deviceAuthLabel,
      updatedAt: new Date().toLocaleString('vi-VN')
    };
    updateSecurityConfig(nextCfg);
    setAuthMessage(null);
    setStatusMessage('Đã bật bảo mật khóa sao kê (hỗ trợ Face ID / Passkey & mã PIN dự phòng).');
    setTimeout(() => setStatusMessage(null), 4000);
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

  const handleAcceptSuggestion = (tx: TransactionRecord, addToRuleKeyword: boolean = false) => {
    const targetCategory = tx.suggestion?.suggestedCategory || tx.category;
    const kw = tx.suggestion?.extractedKeyword?.trim().toLowerCase();

    if (addToRuleKeyword && kw) {
      const updatedRules = rules.map((r) => {
        if (r.category !== targetCategory) return r;
        if (r.keywords.includes(kw)) return r;
        return { ...r, keywords: [...r.keywords, kw] };
      });
      setRules(updatedRules);
    }

    setTransactions((prev) =>
      prev.map((item) => {
        if (
          item.id === tx.id ||
          (addToRuleKeyword && kw && item.description.toLowerCase().includes(kw))
        ) {
          return {
            ...item,
            category: targetCategory,
            isUnclear: false,
            manualOverride: true
          };
        }
        return item;
      })
    );

    setStatusMessage(
      addToRuleKeyword && kw
        ? `Đã gán #Tag "${targetCategory}" và thêm từ khóa "${kw}" vào bộ quy tắc tự động.`
        : `Đã xác nhận gán #Tag "${targetCategory}" cho giao dịch.`
    );
    setTimeout(() => setStatusMessage(null), 3500);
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

  const unclearTransactions = useMemo(() => {
    return transactions.filter((t) => t.isUnclear);
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return transactions.filter((t) => {
      if (selectedYear !== 'ALL' && t.year !== selectedYear) return false;
      if (selectedMonth !== 'ALL' && t.month !== selectedMonth) return false;
      if (selectedCategory === 'UNCLEAR') {
        if (!t.isUnclear) return false;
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
  }, [transactions, selectedYear, selectedMonth, selectedCategory, directionFilter, searchQuery]);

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

    ALL_CATEGORIES.forEach((c) => {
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

    return Array.from(map.values()).filter((x) => x.count > 0);
  }, [filteredTransactions]);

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

      {/* TOP BAR CONTRACT: Strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-8 px-4 sm:px-8 py-3.5 bg-[#9B1B30] text-white border-b-2 border-[#C5A059] shadow-sm">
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

        {/* Zone 2: 5 concise single-line text navigation links */}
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
            href="#unclear"
            onClick={(e) => {
              e.preventDefault();
              setActiveSection('unclear');
            }}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 ${
              activeSection === 'unclear'
                ? 'underline decoration-[#C5A059] decoration-2 underline-offset-8 text-white font-semibold'
                : ''
            }`}
          >
            Nội dung chưa rõ ({unclearTransactions.length})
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
          <a
            href="#security"
            onClick={(e) => {
              e.preventDefault();
              setActiveSection('security');
            }}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 ${
              activeSection === 'security'
                ? 'underline decoration-[#C5A059] decoration-2 underline-offset-8 text-white font-semibold'
                : ''
            }`}
          >
            Face ID / Passkey
          </a>
        </nav>
      </header>

      {/* FACE ID (iOS) / PASSKEY (PC) LOCK SCREEN OVERLAY */}
      {isLocked && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6 text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#9B1B30]/10 dark:bg-[#9B1B30]/20 text-[#9B1B30] dark:text-[#f0657b] flex items-center justify-center">
              <Fingerprint className="w-8 h-8" />
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#9B1B30] dark:text-[#f0657b]">
                SAO KÊ · Bảo mật sinh trắc học
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                Đăng nhập để xem dữ liệu sao kê
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Xác thực bằng <strong>Face ID / Touch ID</strong> trên iOS hoặc{' '}
                <strong>Passkey / Windows Hello</strong> trên PC để mở khóa.
              </p>
            </div>

            {authMessage && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 text-left">
                {authMessage}
              </div>
            )}

            <div className="space-y-3">
              <button
                type="button"
                onClick={handleUnlockWithFaceIdOrPasskey}
                disabled={isAuthBusy}
                className="w-full py-3.5 px-4 rounded-xl bg-[#9B1B30] hover:bg-[#7D1526] text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
              >
                <Fingerprint className="w-5 h-5 shrink-0" />
                <span>
                  {isAuthBusy
                    ? 'Đang chờ xác thực thiết bị...'
                    : `Mở khóa bằng ${securityConfig.registeredDeviceLabel || deviceAuthLabel}`}
                </span>
              </button>

              {securityConfig.pinFallback && (
                <form
                  onSubmit={handleUnlockWithPin}
                  className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
                >
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                    Hoặc nhập mã PIN dự phòng để mở khóa:
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      inputMode="numeric"
                      value={unlockPinInput}
                      onChange={(e) => setUnlockPinInput(e.target.value)}
                      placeholder="Nhập mã PIN..."
                      className="flex-1 px-3.5 py-2.5 text-center font-mono-tabular text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:border-[#9B1B30]"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2.5 text-xs sm:text-sm font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                    >
                      Mở khóa
                    </button>
                  </div>
                </form>
              )}
            </div>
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

        {/* Toolbar & Period Info */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span>Kỳ dữ liệu: {metadata.statementPeriod}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                  {transactions.length.toLocaleString('vi-VN')} giao dịch ({availableYears.length} năm)
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Cần rà soát:{' '}
                  <button
                    onClick={() => setActiveSection('unclear')}
                    className="font-semibold text-amber-700 dark:text-amber-400 underline cursor-pointer"
                  >
                    {unclearTransactions.length} giao dịch nội dung chưa rõ
                  </button>
                </span>
              </div>
              {availableYears.length === 1 && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Bấm nút <strong>"Load file"</strong> bên phải và chọn file Excel <code>.xlsx</code> gốc trên máy để đọc toàn bộ 15 sheet từ năm 2011 đến 2025.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                onClick={() => {
                  setAppendMode(false);
                  fileInputRef.current?.click();
                }}
                disabled={isParsingExcel}
                className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#9B1B30] hover:bg-[#7D1526] rounded-xl transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
              >
                <Upload className="w-4 h-4 shrink-0" />
                <span>{isParsingExcel ? 'Đang đọc file...' : 'Load file'}</span>
              </button>

              <button
                onClick={() => {
                  setAppendMode(true);
                  fileInputRef.current?.click();
                }}
                disabled={isParsingExcel}
                title="Chọn thêm các file CSV hoặc Excel của các năm khác để nối tiếp vào dữ liệu hiện tại"
                className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Load nối thêm năm</span>
              </button>

              <button
                onClick={() =>
                  openStandaloneHtmlInNewTab(transactions, metadata, rules, securityConfig)
                }
                title="Mở bản đóng gói 1 file HTML đầy đủ tính năng để xem online trên điện thoại, máy tính bảng"
                className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0 text-[#1E6B38] dark:text-emerald-400" />
                <span>Xem HTML di động online</span>
              </button>

              <button
                onClick={() => {
                  if (securityConfig.enabled || securityConfig.credentialId || securityConfig.pinFallback) {
                    setIsLocked(true);
                  } else {
                    setActiveSection('security');
                  }
                }}
                title="Khóa màn hình bằng Face ID (iOS) / Passkey (PC) hoặc cài đặt bảo mật"
                className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
              >
                <Lock className="w-4 h-4 shrink-0 text-[#9B1B30] dark:text-[#f0657b]" />
                <span>
                  {securityConfig.enabled ? 'Khóa Face ID / Passkey' : 'Cài Face ID / Passkey'}
                </span>
              </button>

              <button
                onClick={() => setDarkMode(!darkMode)}
                aria-label="Chuyển đổi giao diện sáng / tối"
                className="p-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </section>

        {/* PRIMARY 4-COLUMN KPI ROW: Tổng thu nhập, Tổng chi tiêu, Số dư đầu năm, Số dư cuối năm */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* KPI 1: Tổng thu nhập (lương, phụ cấp, ăn ca, ngoài giờ) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between">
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

        {/* Interactive Year / Month & #Tag Filter Bar */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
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

            {availableMonths.length > 1 && (
              <>
                <span className="text-slate-300 dark:text-slate-700 mx-1">|</span>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                  Tháng:
                </span>
                <button
                  onClick={() => setSelectedMonth('ALL')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedMonth === 'ALL'
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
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
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    T{String(m).padStart(2, '0')}
                  </button>
                ))}
              </>
            )}
          </div>

          {/* Category / #Tag Filter & Search Input */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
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
                onClick={() => {
                  setSelectedCategory(selectedCategory === 'UNCLEAR' ? 'ALL' : 'UNCLEAR');
                  if (activeSection !== 'unclear' && activeSection !== 'ledger') {
                    setActiveSection('unclear');
                  }
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  selectedCategory === 'UNCLEAR' || activeSection === 'unclear'
                    ? 'bg-amber-600 text-white'
                    : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 hover:bg-amber-100'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Nội dung không rõ / chưa xác định ({unclearTransactions.length})</span>
              </button>

              {ALL_CATEGORIES.map((cat) => (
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

            <div className="relative min-w-[260px] sm:min-w-[320px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm nội dung (rem), số tiền, mã giao dịch..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 focus:outline-none focus:border-[#9B1B30]"
              />
            </div>
          </div>
        </section>

        {/* SECTION 1: OVERVIEW (Tổng quan) */}
        {activeSection === 'overview' && (
          <div className="space-y-6">
            {unclearTransactions.length > 0 && (
              <section className="bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800/80 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      Phát hiện {unclearTransactions.length} giao dịch có nội dung viết tắt hoặc chưa rõ ràng
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Ví dụ: <code>BSL c/v 1184</code>, <code>BSL THEO CV 252/NHNO-HCNS</code>, <code>TRUY LINH V2:DG800000</code> hoặc chỉ ghi tên người chuyển. Hệ thống đã chuẩn bị sẵn đề xuất #Tag cho từng dòng.
                  </p>
                </div>
                <button
                  onClick={() => setActiveSection('unclear')}
                  className="px-4 py-2.5 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Xem & duyệt đề xuất #Tag ({unclearTransactions.length})
                </button>
              </section>
            )}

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
                    {categoryBreakdown.map((item) => {
                      const isPositive = item.credit >= item.debit;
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
                                isPositive
                                  ? 'text-[#1E6B38] dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {isPositive ? '+' : '-'}
                              {formatVND(primaryValue)}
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
                              {tx.isUnclear && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-amber-700 dark:text-amber-400 font-semibold">
                                    Cần rà soát #Tag
                                  </span>
                                </>
                              )}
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
                  Các cột chuẩn: Ngày (trdt), Mã giao dịch (trcd), Diễn giải (rem), Số tiền (acctccyamt), Số dư trước (bftrbal) & sau giao dịch (aftrbal)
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
                      <th className="py-3 px-4">Ngày (trdt)</th>
                      <th className="py-3 px-4">Mã giao dịch (trcd)</th>
                      <th className="py-3 px-4">Diễn giải (rem)</th>
                      <th className="py-3 px-4">Phân loại #Tag</th>
                      <th className="py-3 px-4 text-right">Tiền ra (-)</th>
                      <th className="py-3 px-4 text-right">Tiền vào (+)</th>
                      <th className="py-3 px-4 text-right">Số dư trước (bftrbal)</th>
                      <th className="py-3 px-4 text-right">Số dư sau (aftrbal)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs sm:text-sm">
                    {filteredTransactions.slice(0, 600).map((tx) => (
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
                        <td className="py-3 px-4 whitespace-nowrap text-xs text-slate-600 dark:text-slate-400">
                          <div className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                            {tx.trcd}
                          </div>
                          <div className="text-[11px] text-slate-500">{tx.trcdnm}</div>
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-white max-w-md">
                          <div>{tx.description}</div>
                          {tx.isUnclear && tx.suggestion && (
                            <div className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                              Đề xuất: <strong>{tx.suggestion.suggestedCategory}</strong> ({tx.suggestion.reason})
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
                            {ALL_CATEGORIES.map((cat) => (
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
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* SECTION 3: UNCLEAR / UNIDENTIFIED TRANSACTIONS & TAG SUGGESTIONS */}
        {activeSection === 'unclear' && (
          <section className="space-y-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  Giao dịch có nội dung không rõ ràng & đề xuất phân loại #Tag ({unclearTransactions.length})
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Danh sách các giao dịch dùng mã viết tắt nội bộ (ví dụ: <code>BSL c/v</code>, <code>TRUY LINH V2</code>), chỉ ghi họ tên người chuyển hoặc chưa khớp từ khóa. Bạn có thể bấm chấp nhận đề xuất hoặc lưu thành quy tắc tự động.
                </p>
              </div>
              {unclearTransactions.length > 0 && (
                <button
                  onClick={() => {
                    unclearTransactions.forEach((tx) => {
                      if (tx.suggestion) {
                        handleManualCategoryChange(tx.id, tx.suggestion.suggestedCategory);
                      }
                    });
                    setStatusMessage('Đã áp dụng toàn bộ đề xuất #Tag cho các giao dịch chưa rõ.');
                    setTimeout(() => setStatusMessage(null), 4000);
                  }}
                  className="px-4 py-2.5 text-xs sm:text-sm font-semibold bg-[#9B1B30] text-white rounded-xl hover:bg-[#7D1526] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Chấp nhận tất cả đề xuất ({unclearTransactions.length})
                </button>
              )}
            </div>

            {unclearTransactions.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center space-y-2">
                <div className="text-base font-bold text-slate-900 dark:text-white">
                  Tất cả giao dịch đã được phân loại #Tag rõ ràng
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Không còn giao dịch nào có nội dung mơ hồ hoặc chưa xác định.
                </p>
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-200 dark:divide-slate-800">
                {unclearTransactions.map((tx) => {
                  const isCredit = tx.credit > 0;
                  return (
                    <div
                      key={tx.id}
                      className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 max-w-3xl">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                            {tx.displayDate}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">{tx.trcd}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-mono-tabular font-bold ${
                              isCredit
                                ? 'text-[#1E6B38] dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {isCredit ? `+${formatVND(tx.credit)}` : `-${formatVND(tx.debit)}`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>#Tag hiện tại: {tx.category}</span>
                        </div>

                        <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                          {tx.description}
                        </div>

                        {tx.unclearReason && (
                          <div className="text-xs text-amber-700 dark:text-amber-400">
                            Lý do cần rà soát: {tx.unclearReason}
                          </div>
                        )}

                        {tx.suggestion && (
                          <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 pt-0.5">
                            Đề xuất phân loại:{' '}
                            <strong className="text-[#9B1B30] dark:text-[#f0657b]">
                              {tx.suggestion.suggestedCategory}
                            </strong>{' '}
                            — <span>{tx.suggestion.reason}</span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {tx.suggestion && (
                          <>
                            <button
                              onClick={() => handleAcceptSuggestion(tx, false)}
                              className="px-3.5 py-2 text-xs font-semibold bg-[#9B1B30] hover:bg-[#7D1526] text-white rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Gán "{tx.suggestion.suggestedCategory}"
                            </button>
                            {tx.suggestion.extractedKeyword && (
                              <button
                                onClick={() => handleAcceptSuggestion(tx, true)}
                                className="px-3.5 py-2 text-xs font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                              >
                                Gán & lưu từ khóa "{tx.suggestion.extractedKeyword}"
                              </button>
                            )}
                          </>
                        )}

                        <select
                          value={tx.category}
                          onChange={(e) =>
                            handleManualCategoryChange(
                              tx.id,
                              e.target.value as TransactionCategory
                            )
                          }
                          aria-label="Chọn #Tag khác"
                          className="text-xs font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white cursor-pointer"
                        >
                          {ALL_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              Chọn: {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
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
              <button
                onClick={() => handleReclassifyAll()}
                className="px-4 py-2.5 text-xs sm:text-sm font-semibold bg-[#9B1B30] text-white rounded-xl hover:bg-[#7D1526] transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Áp dụng & phân loại lại toàn bộ</span>
              </button>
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
                      <span className="text-xs font-mono-tabular text-slate-500">
                        {rule.direction === 'IN'
                          ? 'Tiền vào (+)'
                          : rule.direction === 'OUT'
                          ? 'Tiền ra (-)'
                          : 'Cả 2 chiều'}{' '}
                        · Ưu tiên {rule.priority}
                      </span>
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

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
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

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left Column: WebAuthn Face ID / Passkey Setup */}
              <div className="lg:col-span-7 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Phương thức 1 · Sinh trắc học thiết bị
                    </span>
                    <span className="text-xs font-mono-tabular font-semibold text-[#1E6B38] dark:text-emerald-400">
                      {securityConfig.credentialId ? 'Đã liên kết thiết bị' : 'Chưa đăng ký khóa'}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Đăng ký {deviceAuthLabel}
                  </h3>

                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Khi bấm nút đăng ký bên dưới, trình duyệt trên <strong>iPhone / iPad</strong> sẽ kích hoạt <strong>Face ID / Touch ID</strong>, hoặc trên <strong>PC / Laptop</strong> sẽ kích hoạt <strong>Windows Hello / Passkey</strong> để tạo khóa bảo mật lưu trực tiếp trong phần cứng thiết bị.
                  </p>

                  <div className="pt-2 space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <div>
                      · Thiết bị nhận diện: <strong className="text-slate-800 dark:text-slate-200">{deviceAuthLabel}</strong>
                    </div>
                    <div>
                      · Trạng thái phần cứng WebAuthn:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {biometricSupported ? 'Sẵn sàng trên thiết bị này' : 'Sử dụng qua Passkey / PIN'}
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
                    onClick={handleRegisterFaceIdOrPasskey}
                    disabled={isAuthBusy}
                    className="px-5 py-3 text-xs sm:text-sm font-semibold bg-[#9B1B30] hover:bg-[#7D1526] text-white rounded-xl transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <Fingerprint className="w-4 h-4 shrink-0" />
                    <span>
                      {securityConfig.credentialId
                        ? `Thiết lập lại ${deviceAuthLabel}`
                        : `Kích hoạt ${deviceAuthLabel}`}
                    </span>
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

              {/* Right Column: Backup PIN & Auto-lock Toggle */}
              <div className="lg:col-span-5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 flex flex-col justify-between space-y-5">
                <form onSubmit={handleSavePinConfig} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Phương thức 2 · Mã PIN dự phòng offline
                    </span>
                    <KeyRound className="w-4 h-4 text-[#9A742B]" />
                  </div>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Mã PIN mở khóa nhanh & hỗ trợ file HTML offline
                  </h3>

                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Khi mở file HTML offline trực tiếp từ ứng dụng Tệp (Files) trên iPhone theo giao thức <code>file://</code>, bạn có thể dùng Face ID hoặc nhập mã PIN dự phòng này để mở khóa.
                  </p>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Mã PIN bảo mật (4 - 6 số):
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={8}
                        value={pinDraft}
                        onChange={(e) => setPinDraft(e.target.value)}
                        placeholder="Ví dụ: 2025"
                        className="flex-1 px-3.5 py-2.5 text-sm font-mono-tabular rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:border-[#9B1B30]"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2.5 text-xs sm:text-sm font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                      >
                        Lưu & bật khóa
                      </button>
                    </div>
                  </div>
                </form>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                  <div className="text-xs">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      Yêu cầu đăng nhập khi mở ứng dụng
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {securityConfig.enabled
                        ? 'Đang bật tự động khóa khi mở trang'
                        : 'Đang tắt tự động khóa'}
                    </div>
                  </div>

                  {securityConfig.enabled ? (
                    <button
                      type="button"
                      onClick={() => {
                        updateSecurityConfig({
                          ...securityConfig,
                          enabled: false
                        });
                        setStatusMessage('Đã tắt yêu cầu đăng nhập tự động khi mở sao kê.');
                        setTimeout(() => setStatusMessage(null), 3500);
                      }}
                      className="px-3.5 py-2 text-xs font-semibold text-rose-600 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Tắt khóa</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        updateSecurityConfig({
                          ...securityConfig,
                          enabled: true,
                          pinFallback: pinDraft.trim() || securityConfig.pinFallback || '2025'
                        });
                        setStatusMessage('Đã bật yêu cầu đăng nhập Face ID / Passkey khi mở sao kê.');
                        setTimeout(() => setStatusMessage(null), 3500);
                      }}
                      className="px-3.5 py-2 text-xs font-semibold text-[#1E6B38] bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Bật khóa tự động</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center h-16 pb-safe">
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
          onClick={() => setActiveSection('unclear')}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium cursor-pointer ${
            activeSection === 'unclear'
              ? 'text-[#9B1B30] dark:text-[#f0657b] font-bold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <HelpCircle className="w-5 h-5" />
          <span className="mt-1">Chưa rõ ({unclearTransactions.length})</span>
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
    </div>
  );
}
