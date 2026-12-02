import {
  TagRule,
  TagSuggestion,
  TransactionCategory,
  TransactionRecord,
  StatementSummaryMetadata
} from '../types/ipcas';

export function normalizeVietnamese(str: string): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s/.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const INCOME_CATEGORIES: readonly string[] = [
  'Lương',
  'Thưởng & Phụ cấp',
  'Ăn ca',
  'Ngoài giờ'
];

export const DEFAULT_CATEGORIES: string[] = [
  'Lương',
  'Thưởng & Phụ cấp',
  'Ăn ca',
  'Ngoài giờ',
  'Đoàn phí',
  'Ủng hộ',
  'Phí dịch vụ',
  'Lãi tiền gửi',
  'Lãi thấu chi',
  'Chuyển khoản & Thanh toán',
  'Rút tiền mặt',
  'Khác'
];

export const DEFAULT_TAG_RULES: TagRule[] = [
  {
    id: 'rule-fee',
    category: 'Phí dịch vụ',
    keywords: [
      'fee for sms',
      'annual fee',
      'phi dich vu',
      'thu phi',
      'phi ql',
      'phi duy tri',
      'phi sms',
      'e-mobile',
      'emobile',
      'phi thuong nien',
      'vat phi',
      'service charge',
      'fee'
    ],
    direction: 'OUT',
    priority: 100,
    description: 'Nhận diện các khoản phí SMS (Fee for SMS), phí thường niên (Annual FEE), phí quản lý tài khoản'
  },
  {
    id: 'rule-overdraft-interest',
    category: 'Lãi thấu chi',
    keywords: [
      'lai thau chi',
      'w200',
      'thau chi'
    ],
    direction: 'OUT',
    priority: 98,
    description: 'Nhận diện các khoản thu lãi thấu chi cuối tháng (mã giao dịch W200 - Lãi thấu chi)'
  },
  {
    id: 'rule-meal',
    category: 'Ăn ca',
    keywords: [
      'chi an ca',
      'an ca',
      'tien an ca',
      'an trua'
    ],
    direction: 'IN',
    priority: 96,
    description: 'Nhận diện các khoản chi tiền ăn ca hàng tháng (ví dụ: Chi an ca Tháng 02 Năm 2011)'
  },
  {
    id: 'rule-union-fee',
    category: 'Đoàn phí',
    keywords: [
      'doan phi',
      'dong doan phi',
      'thu doan phi',
      'cong doan',
      'phi cong doan',
      'quy cong doan',
      'kpcd',
      'cdcs',
      'chi doan',
      'dang phi',
      'hoi phi'
    ],
    direction: 'OUT',
    priority: 95,
    description: 'Nhận diện các khoản đóng đoàn phí, công đoàn, đảng phí, hội phí định kỳ'
  },
  {
    id: 'rule-overtime',
    category: 'Ngoài giờ',
    keywords: [
      'ngoai gio',
      'lam them gio',
      'tang ca'
    ],
    direction: 'IN',
    priority: 94,
    description: 'Nhận diện các khoản thanh toán làm thêm ngoài giờ theo quý/tháng (ví dụ: Ngoai gio Quy II/2011)'
  },
  {
    id: 'rule-donation',
    category: 'Ủng hộ',
    keywords: [
      'ung ho',
      'quyen gop',
      'dong gop',
      'tu thien',
      'thien nguyen',
      'nhan dao',
      'cuu tro',
      'bao lu',
      'mien trung',
      'vi nguoi ngheo',
      'den on dap nghia',
      'mat tran to quoc',
      'mttq',
      'chu thap do',
      'khuyen hoc'
    ],
    direction: 'OUT',
    priority: 93,
    description: 'Nhận diện các khoản ủng hộ, quyên góp từ thiện, bão lụt, vì người nghèo, đền ơn đáp nghĩa'
  },
  {
    id: 'rule-bonus',
    category: 'Thưởng & Phụ cấp',
    keywords: [
      'thuong',
      'trang phuc',
      'happy new year',
      '30/04',
      '01/05',
      '2.9',
      '2/9',
      'khen thuong',
      'phu cap',
      'thang 13',
      'tet',
      'quyet toan',
      'phuc loi',
      'boi duong',
      'cong tac phi',
      'ho tro',
      'tro cap',
      'bonus'
    ],
    direction: 'IN',
    priority: 92,
    description: 'Nhận diện thưởng lễ (30/04 - 01/05, 2/9, Tết), trang phục, phụ cấp, khen thưởng'
  },
  {
    id: 'rule-salary',
    category: 'Lương',
    keywords: [
      'chi luong',
      'luong ky 1',
      'luong ky 2',
      'luong v1',
      'luong v2',
      'tra luong',
      'thanh toan luong',
      'tt luong',
      'tam ung luong',
      'luong thang',
      'salary',
      'payroll'
    ],
    direction: 'IN',
    priority: 90,
    description: 'Nhận diện chi lương kỳ 1, chi lương kỳ 2, lương V2'
  },
  {
    id: 'rule-interest',
    category: 'Lãi tiền gửi',
    keywords: [
      'lai tien gui',
      'w100',
      'tra lai',
      'lai kkh',
      'lai khong ky han',
      'nhap lai',
      'interest'
    ],
    direction: 'IN',
    priority: 85,
    description: 'Nhận diện lãi tiền gửi không kỳ hạn định kỳ cuối tháng (mã giao dịch W100)'
  },
  {
    id: 'rule-atm',
    category: 'Rút tiền mặt',
    keywords: [
      'rut tien mat',
      'atm',
      'cdm',
      'cash withdrawal',
      'rut tm',
      'linh tien mat'
    ],
    direction: 'OUT',
    priority: 80,
    description: 'Giao dịch rút tiền mặt'
  },
  {
    id: 'rule-transfer',
    category: 'Chuyển khoản & Thanh toán',
    keywords: [
      'tra tien vay',
      'chuyen khoan',
      'chuyen tien',
      'thanh toan',
      'ibft',
      'napas'
    ],
    direction: 'BOTH',
    priority: 60,
    description: 'Các giao dịch chuyển khoản cá nhân, trả tiền vay và thanh toán khác'
  }
];

export function mergeDefaultTagRules(savedRules: TagRule[]): TagRule[] {
  if (!Array.isArray(savedRules) || savedRules.length === 0) {
    return DEFAULT_TAG_RULES;
  }
  const existingIds = new Set(savedRules.map((r) => r.id));
  const existingCategories = new Set(savedRules.map((r) => normalizeVietnamese(r.category)));
  const missingDefaults = DEFAULT_TAG_RULES.filter(
    (def) => !existingIds.has(def.id) && !existingCategories.has(normalizeVietnamese(def.category))
  );
  return missingDefaults.length > 0 ? [...savedRules, ...missingDefaults] : savedRules;
}

const AI_SEMANTIC_CONCEPTS: Array<{
  triggers: string[];
  synonyms: string[];
}> = [
  {
    triggers: ['doan phi', 'cong doan', 'dang phi', 'hoi phi'],
    synonyms: ['doan phi', 'cong doan', 'cdcs', 'kpcd', 'chi doan', 'doan vien', 'dang phi', 'hoi phi', 'phi cd', 'dp thang', 'dp quy']
  },
  {
    triggers: ['ung ho', 'tu thien', 'quyen gop', 'thien nguyen'],
    synonyms: ['ung ho', 'quyen gop', 'dong gop', 'tu thien', 'thien nguyen', 'nhan dao', 'cuu tro', 'bao lu', 'mien trung', 'vi nguoi ngheo', 'den on dap nghia', 'mttq', 'mat tran to quoc', 'chu thap do', 'khuyen hoc', 'hoan canh kho khan', 'tai tro']
  },
  {
    triggers: ['dien', 'nuoc', 'internet', 'vien thong', 'hoa don'],
    synonyms: ['evn', 'tien dien', 'dien luc', 'cap nuoc', 'tien nuoc', 'sawaco', 'vnpt', 'fpt', 'viettel', 'mobifone', 'vinaphone', 'internet', 'wifi', 'cuoc dt', 'dien thoai']
  },
  {
    triggers: ['hoc phi', 'giao duc', 'truong hoc', 'hoc tap'],
    synonyms: ['hoc phi', 'ban tru', 'sach vo', 'dong phuc', 'truong', 'hoc them', 'anh van', 'khuyen hoc', 'hoc bong']
  },
  {
    triggers: ['y te', 'suc khoe', 'benh vien', 'kham benh'],
    synonyms: ['benh vien', 'phong kham', 'nha thuoc', 'y te', 'kham benh', 'xet nghiem', 'medlatec', 'pharmacity', 'long chau', 'bhyt', 'vien phi']
  },
  {
    triggers: ['bao hiem', 'bhxh', 'bhyt'],
    synonyms: ['bao hiem', 'bhxh', 'bhyt', 'bhtn', 'prudential', 'manulife', 'baoviet', 'dai ich', 'aia']
  },
  {
    triggers: ['thue', 'tncn', 'kho bac'],
    synonyms: ['thue', 'tncn', 'thu nhap ca nhan', 'kho bac', 'nop thue', 'quyet toan thue', 'pit']
  },
  {
    triggers: ['luong', 'thu nhap', 'bsl'],
    synonyms: ['luong', 'chi luong', 'truy linh', 'tam ung', 'bsl', 'salary', 'payroll', 'luong ky 1', 'luong ky 2', 'luong v2']
  },
  {
    triggers: ['thuong', 'phu cap', 'phuc loi'],
    synonyms: ['thuong', 'phu cap', 'phuc loi', 'trang phuc', 'bsl', 'happy new year', 'tet', '30/04', '01/05', '2/9', '2.9', 'khen thuong', 'boi duong', 'cong tac phi', 'tro cap', 'ho tro']
  },
  {
    triggers: ['an ca', 'an trua', 'com'],
    synonyms: ['an ca', 'an trua', 'tien an', 'chi an ca', 'phuc loi an']
  },
  {
    triggers: ['ngoai gio', 'tang ca', 'lam them'],
    synonyms: ['ngoai gio', 'tang ca', 'lam them gio', 'overtime', 'truc le']
  },
  {
    triggers: ['phi dich vu', 'phi ngan hang', 'sms'],
    synonyms: ['fee', 'sms', 'annual fee', 'phi ql', 'phi duy tri', 'emobile', 'e-mobile', 'vat phi', 'service charge']
  },
  {
    triggers: ['rut tien', 'atm', 'tien mat'],
    synonyms: ['atm', 'cdm', 'rut tien', 'rut tm', 'linh tien mat', 'cash']
  }
];

function buildAiTagConceptTokens(category: string, rule?: TagRule): string[] {
  const normCat = normalizeVietnamese(category);
  const tokens = new Set<string>();
  if (normCat) tokens.add(normCat);

  const catWords = normCat.split(/\s+/).filter((w) => w.length >= 2);
  if (catWords.length >= 2) {
    // Acronym (e.g. "doan phi" -> "dp", "ung ho" -> "uh")
    const acronym = catWords.map((w) => w[0]).join('');
    if (acronym.length >= 2) tokens.add(acronym);
  }

  for (const kw of rule?.keywords || []) {
    const n = normalizeVietnamese(kw);
    if (n) tokens.add(n);
  }

  for (const concept of AI_SEMANTIC_CONCEPTS) {
    const hit = concept.triggers.some(
      (t) => normCat.includes(t) || t.includes(normCat) || (rule?.keywords || []).some((k) => normalizeVietnamese(k).includes(t))
    );
    if (hit) {
      concept.synonyms.forEach((s) => tokens.add(s));
    }
  }

  return Array.from(tokens);
}

export interface AiTagMatchResult {
  matched: boolean;
  score: number;
  isDirectCategory: boolean;
  reason?: string;
}

/**
 * Client-side AI semantic & pattern filter for a given #Tag (including custom user-added tags).
 * Works 100% offline/static without external API dependencies.
 */
export function evaluateAiTagMatch(
  tx: TransactionRecord,
  targetCategory: string,
  allRules: TagRule[]
): AiTagMatchResult {
  if (targetCategory === 'ALL') {
    return { matched: true, score: 1, isDirectCategory: true };
  }

  if (targetCategory === 'TOTAL_INCOME') {
    const isInc = INCOME_CATEGORIES.includes(tx.category);
    if (isInc) {
      return { matched: true, score: 1, isDirectCategory: true, reason: `Thuộc nhóm thu nhập (${tx.category})` };
    }
    if (tx.credit > 0) {
      const norm = normalizeVietnamese(`${tx.description} ${tx.trcdnm}`);
      if (['luong', 'truy linh', 'bsl', 'thuong', 'phu cap', 'an ca', 'ngoai gio', 'tang ca', 'boi duong', 'trang phuc'].some((k) => norm.includes(k))) {
        return { matched: true, score: 0.85, isDirectCategory: false, reason: 'AI nhận diện khoản tiền vào có dấu hiệu thu nhập' };
      }
    }
    return { matched: false, score: 0, isDirectCategory: false };
  }

  if (tx.category === targetCategory) {
    return { matched: true, score: 1, isDirectCategory: true, reason: `Đã gắn #Tag "${targetCategory}"` };
  }

  const rule = allRules.find((r) => normalizeVietnamese(r.category) === normalizeVietnamese(targetCategory));
  if (rule) {
    if (rule.direction === 'IN' && tx.credit <= 0) return { matched: false, score: 0, isDirectCategory: false };
    if (rule.direction === 'OUT' && tx.debit <= 0) return { matched: false, score: 0, isDirectCategory: false };
  }

  const normText = normalizeVietnamese(`${tx.description} ${tx.trcd} ${tx.trcdnm}`);
  const compactText = normText.replace(/[\s/.-]+/g, '');
  const conceptTokens = buildAiTagConceptTokens(targetCategory, rule);

  for (const token of conceptTokens) {
    if (token.length < 2) continue;
    if (token.length <= 3) {
      // Short codes/acronyms must match on word boundaries to avoid false positives
      const regex = new RegExp(`(?:^|\\s)${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|\\s)`);
      if (regex.test(normText)) {
        return {
          matched: true,
          score: 0.78,
          isDirectCategory: false,
          reason: `AI nhận diện mã viết tắt "${token}" phù hợp với #Tag "${targetCategory}"`
        };
      }
      continue;
    }

    const compactToken = token.replace(/[\s/.-]+/g, '');
    if (normText.includes(token) || (compactToken.length >= 5 && compactText.includes(compactToken))) {
      return {
        matched: true,
        score: 0.9,
        isDirectCategory: false,
        reason: `AI phát hiện ngữ nghĩa "${token}" phù hợp với #Tag "${targetCategory}"`
      };
    }
  }

  // Fuzzy multi-word overlap for custom user tag names
  const meaningfulWords = normalizeVietnamese(targetCategory)
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !['tien', 'khoan', 'cac', 'khac'].includes(w));
  if (meaningfulWords.length >= 2 && meaningfulWords.every((w) => normText.includes(w))) {
    return {
      matched: true,
      score: 0.8,
      isDirectCategory: false,
      reason: `AI khớp đầy đủ từ khóa "${meaningfulWords.join(' + ')}" của #Tag "${targetCategory}"`
    };
  }

  return { matched: false, score: 0, isDirectCategory: false };
}

/**
 * Scans loaded statement transactions & semantic knowledge base to suggest keywords when adding a new #Tag.
 */
export function suggestAiKeywordsForNewTag(
  tagName: string,
  direction: 'IN' | 'OUT' | 'BOTH',
  transactions: TransactionRecord[]
): {
  suggestedKeywords: string[];
  matchedTransactionsCount: number;
} {
  const normCat = normalizeVietnamese(tagName);
  if (!normCat) return { suggestedKeywords: [], matchedTransactionsCount: 0 };

  const candidates = new Set<string>();
  candidates.add(normCat);

  const words = normCat.split(/\s+/).filter((w) => w.length >= 2);
  if (words.length >= 2) {
    const acronym = words.map((w) => w[0]).join('');
    if (acronym.length >= 2) candidates.add(acronym);
  }

  for (const concept of AI_SEMANTIC_CONCEPTS) {
    if (concept.triggers.some((t) => normCat.includes(t) || t.includes(normCat))) {
      concept.synonyms.forEach((s) => candidates.add(s));
    }
  }

  // Scan actual statement transactions to see which phrases exist in user's data
  const matchingTxs = transactions.filter((tx) => {
    if (direction === 'IN' && tx.credit <= 0) return false;
    if (direction === 'OUT' && tx.debit <= 0) return false;
    const norm = normalizeVietnamese(`${tx.description} ${tx.trcdnm}`);
    return Array.from(candidates).some((kw) => kw.length >= 3 && norm.includes(kw));
  });

  // Extract additional recurring 2-word stems from matching transactions
  const phraseFreq = new Map<string, number>();
  for (const tx of matchingTxs.slice(0, 120)) {
    const norm = normalizeVietnamese(tx.description);
    const parts = norm.split(/\s+/).filter((p) => p.length >= 2);
    for (let i = 0; i < parts.length - 1; i++) {
      const bigram = `${parts[i]} ${parts[i + 1]}`;
      if (bigram.includes(normCat) || words.some((w) => bigram.includes(w))) {
        phraseFreq.set(bigram, (phraseFreq.get(bigram) || 0) + 1);
      }
    }
  }

  Array.from(phraseFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .forEach(([phrase]) => candidates.add(phrase));

  const finalKeywords = Array.from(candidates).slice(0, 14);
  return {
    suggestedKeywords: finalKeywords,
    matchedTransactionsCount: matchingTxs.length
  };
}

/**
 * Classifies a transaction and detects if its description (`rem`) is ambiguous, abbreviated, or unclear,
 * returning an intelligent TagSuggestion for review.
 */
export function evaluateTransactionClassification(
  rawRem: string,
  description: string,
  trcd: string,
  trcdnm: string,
  debit: number,
  credit: number,
  rules: TagRule[]
): {
  category: TransactionCategory;
  isUnclear: boolean;
  unclearReason?: string;
  suggestion?: TagSuggestion;
} {
  const combinedText = `${description} ${trcd} ${trcdnm}`;
  const norm = normalizeVietnamese(combinedText);
  const normRem = normalizeVietnamese(rawRem);
  const sortedRules = [...rules].sort((a, b) => b.priority - a.priority);

  let matchedCategory: TransactionCategory | null = null;

  for (const rule of sortedRules) {
    if (rule.direction === 'IN' && credit <= 0) continue;
    if (rule.direction === 'OUT' && debit <= 0) continue;

    for (const kw of rule.keywords) {
      const normKw = normalizeVietnamese(kw);
      if (normKw && norm.includes(normKw)) {
        matchedCategory = rule.category;
        break;
      }
    }
    if (matchedCategory) break;
  }

  if (!matchedCategory) {
    if (trcd.toUpperCase() === 'W100') matchedCategory = 'Lãi tiền gửi';
    else if (trcd.toUpperCase() === 'W200') matchedCategory = 'Lãi thấu chi';
  }

  // Detect ambiguous / abbreviated / unclear narratives in IPCAS
  // 1. Abbreviated internal codes like "BSL c/v 1184", "BSL THEO CV 252/NHNO-HCNS", "TRUY LINH V2:DG800000"
  if (normRem.includes('bsl') && !normRem.includes('happy new year')) {
    return {
      category: matchedCategory || 'Khác',
      isUnclear: true,
      unclearReason: 'Nội dung dùng từ viết tắt nội bộ "BSL / CV" chưa rõ là Lương hay Thưởng',
      suggestion: {
        suggestedCategory: 'Thưởng & Phụ cấp',
        reason: 'Cụm từ "BSL" (Bổ sung lương theo công văn HCNS) từ TK nội bộ #4702201001882 → Đề xuất gán Tag "Thưởng & Phụ cấp" hoặc "Lương"',
        extractedKeyword: 'bsl'
      }
    };
  }

  if (normRem.includes('truy linh')) {
    return {
      category: matchedCategory || 'Lương',
      isUnclear: true,
      unclearReason: 'Nội dung ghi mã viết tắt "TRUY LINH V2:DG800000"',
      suggestion: {
        suggestedCategory: 'Lương',
        reason: 'Khoản truy lĩnh lương V2 theo đơn giá (TRUY LINH V2) → Đề xuất xác nhận Tag "Lương"',
        extractedKeyword: 'truy linh'
      }
    };
  }

  // 2. Empty `rem` field in IPCAS
  if (!rawRem || rawRem.trim() === '') {
    if (trcd.toUpperCase() === 'W100') {
      return {
        category: 'Lãi tiền gửi',
        isUnclear: false
      };
    }
    if (trcd.toUpperCase() === 'W200') {
      return {
        category: 'Lãi thấu chi',
        isUnclear: false
      };
    }
    return {
      category: matchedCategory || 'Khác',
      isUnclear: true,
      unclearReason: 'Trường diễn giải (rem) bị bỏ trống trong dữ liệu IPCAS',
      suggestion: {
        suggestedCategory: credit > 0 ? 'Chuyển khoản & Thanh toán' : 'Rút tiền mặt',
        reason: `Dựa trên mã giao dịch ${trcd} (${trcdnm}) và số tiền ${credit > 0 ? 'vào (+)' : 'ra (-)'}`
      }
    };
  }

  // 3. No rule matched -> analyze pattern to suggest tag
  if (!matchedCategory) {
    // Check if it's only a person's name (e.g., "Lê Mai Uyên Phương")
    const words = rawRem.trim().split(/\s+/);
    const hasNumbers = /\d/.test(rawRem);
    if (!hasNumbers && words.length >= 2 && words.length <= 5) {
      return {
        category: 'Chuyển khoản & Thanh toán',
        isUnclear: true,
        unclearReason: 'Nội dung chỉ ghi tên người, không ghi mục đích giao dịch',
        suggestion: {
          suggestedCategory: 'Chuyển khoản & Thanh toán',
          reason: `Giao dịch chỉ hiển thị tên cá nhân ("${rawRem}") không kèm nội dung → Đề xuất gán Tag "Chuyển khoản & Thanh toán"`,
          extractedKeyword: rawRem.toLowerCase()
        }
      };
    }

    // Check if it transfers from internal payroll account #4702201001882
    if (normRem.includes('4702201001882') || normRem.includes('c/c transfer from')) {
      const afterColon = rawRem.split(':').pop()?.trim() || rawRem;
      return {
        category: 'Khác',
        isUnclear: true,
        unclearReason: 'Chuyển khoản từ TK đơn vị nhưng nội dung viết tắt chưa có trong bộ quy tắc',
        suggestion: {
          suggestedCategory: credit >= 2000000 ? 'Thưởng & Phụ cấp' : 'Lương',
          reason: `Chuyển khoản nội bộ từ TK đơn vị (#4702201001882) với nội dung "${afterColon}" → Đề xuất gán "Thưởng & Phụ cấp"`,
          extractedKeyword: afterColon.toLowerCase().slice(0, 20)
        }
      };
    }

    // Check if small debit -> likely fee
    if (debit > 0 && debit <= 50000) {
      return {
        category: 'Khác',
        isUnclear: true,
        unclearReason: 'Khoản trừ tiền nhỏ chưa rõ danh mục phí',
        suggestion: {
          suggestedCategory: 'Phí dịch vụ',
          reason: `Khoản ghi nợ nhỏ (${debit.toLocaleString('vi-VN')} ₫) → Đề xuất gán Tag "Phí dịch vụ"`
        }
      };
    }

    return {
      category: 'Khác',
      isUnclear: true,
      unclearReason: 'Nội dung giao dịch chưa khớp với bất kỳ từ khóa #Tag nào',
      suggestion: {
        suggestedCategory: credit > 0 ? 'Chuyển khoản & Thanh toán' : 'Rút tiền mặt',
        reason: `Chưa khớp từ khóa tự động → Đề xuất phân loại vào "${
          credit > 0 ? 'Chuyển khoản & Thanh toán' : 'Rút tiền mặt'
        }"`
      }
    };
  }

  // 4. Even if matched "Chuyển khoản & Thanh toán", check if description is vague like "LE VAN THANG TRA TIEN VAY"
  if (matchedCategory === 'Chuyển khoản & Thanh toán' && normRem.includes('tra tien vay')) {
    return {
      category: 'Chuyển khoản & Thanh toán',
      isUnclear: true,
      unclearReason: 'Giao dịch cá nhân trả tiền vay, cần xác nhận nhóm Tag',
      suggestion: {
        suggestedCategory: 'Chuyển khoản & Thanh toán',
        reason: 'Nội dung "TRA TIEN VAY" từ cá nhân → Đề xuất giữ ở "Chuyển khoản & Thanh toán" hoặc chuyển sang "Khác"',
        extractedKeyword: 'tra tien vay'
      }
    };
  }

  return {
    category: matchedCategory,
    isUnclear: false
  };
}

/**
 * Exact raw CSV content from the user's attached IPCAS file (/public/assets/aistudio/saoke_ipcas_793d6ca1).
 */
export const ATTACHED_IPCAS_RAW_CSV = `thrref,trdt,trcd,trcdnm,fndtpcd,ccycd,acctccycd,trccyamt,acctccyamt,rem,ddtrseq,trno,idxactno,cnclflg,cncltrflg,valdt,aftrbal,bftrbal,chkno,subunit,tomgntno,aplyexrt,dacno,husrid,hbrcd,tobuscd,tountbscd,totrcd,buscd,untbscd,dpint,trsubtp,trtm,cntrmmtrm,mmdpamt,instlmntcnt,name_1,name_8,name_7,name_6,toacctno,name_2,name_3,name_4,name_5,savdmdtp
,18/02/2011,X201,Rút tiền (tiền gửi KKH),C.C.A,VND,VND,5000,-5000,Fee for SMS (20110201-20110228),1,1,4702207000576,0,0,18/02/2011,45000,50000,,0,4702207000576,1,13707,1000SMS02,1000,DP,DA,C204,DP,DA,0,222,031219,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,18/02/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,550000,550000,Chi an ca Tháng 02 Năm 2011,2,1,4702207000576,0,0,18/02/2011,595000,45000,,0,4702PAR110200814,1,53,4702GA,4702,GA,PR,PR01,DP,DA,0,202,163746,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,18/02/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,1863963,1863963,Chi luong ky 1 Tháng 02 Năm 2011,3,1,4702207000576,0,0,18/02/2011,2458963,595000,,0,4702PAR110200869,1,107,4702GA,4702,GA,PR,PR01,DP,DA,0,202,164023,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,28/02/2011,W100,Lãi tiền gửi,C.C.A,VND,VND,500,500,,1,1,4702207000576,0,0,28/02/2011,359463,358963,,0,,1,0,4702DP,4702,,,,DP,DA,500,261,011307,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,15/03/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,1000000,1000000,C/C Transfer From: #4702201001882 : BSL c/v 1184 ngay14/03/11,1,1,4702207000576,0,0,15/03/2011,1059463,59463,,0,4702201001882,1,173,4702DP,4702,DP,DA,C202,DP,DA,0,202,175256,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,19/03/2011,X201,Rút tiền (tiền gửi KKH),C.C.A,VND,VND,5000,-5000,Fee for SMS (20110301-20110331),1,1,4702207000576,0,0,19/03/2011,1054463,1059463,,0,4702207000576,1,21935,1000SMS02,1000,DP,DA,C204,DP,DA,0,222,044716,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,29/03/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,550000,550000,Chi an ca Tháng 03 Năm 2011,1,1,4702207000576,0,0,29/03/2011,604463,54463,,0,4702PAR110301486,1,52,4702GA,4702,GA,PR,PR01,DP,DA,0,202,091808,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,29/03/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,1863963,1863963,Chi luong ky 1 Tháng 03 Năm 2011,2,1,4702207000576,0,0,29/03/2011,2468426,604463,,0,4702PAR110301540,1,105,4702GA,4702,GA,PR,PR01,DP,DA,0,202,093736,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,31/03/2011,W100,Lãi tiền gửi,C.C.A,VND,VND,1700,1700,,2,1,4702207000576,0,0,31/03/2011,1970126,1968426,,0,,1,0,4702DP,4702,,,,DP,DA,1700,261,024627,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,21/04/2011,X201,Rút tiền (tiền gửi KKH),C.C.A,VND,VND,5000,-5000,Fee for SMS (20110401-20110430),1,1,4702207000576,0,0,21/04/2011,415126,420126,,0,4702207000576,1,1589,1000SMS02,1000,DP,DA,C204,DP,DA,0,222,014555,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,26/04/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,2000000,2000000,C/C Transfer From: #4702201001882 : THUONG 30/04 - 01/05- TLN,1,1,4702207000576,0,0,26/04/2011,2115126,115126,,0,4702201001882,1,149,4702DP,4702,DP,DA,C202,DP,DA,0,202,104423,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,26/04/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,495000,495000,Chi an ca Tháng 04 Năm 2011,2,1,4702207000576,0,0,26/04/2011,2610126,2115126,,0,4702PAR110402021,1,48,4702GA,4702,GA,PR,PR01,DP,DA,0,202,172228,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,26/04/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,2662803,2662803,Chi luong ky 1 Tháng 04 Năm 2011,3,1,4702207000576,0,0,26/04/2011,5272929,2610126,,0,4702PAR110402073,1,99,4702GA,4702,GA,PR,PR01,DP,DA,0,202,172505,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,29/04/2011,W100,Lãi tiền gửi,C.C.A,VND,VND,3700,3700,,4,1,4702207000576,0,0,29/04/2011,4076629,4072929,,0,,1,0,4702DP,4702,,,,DP,DA,3700,261,013633,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,17/05/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,5000000,5000000,C/C Transfer From: #4702201001882 : trang phuc 2011,1,1,4702207000576,0,0,17/05/2011,5136889,136889,,0,4702201001882,1,112,4702DP,4702,DP,DA,C202,DP,DA,0,202,093422,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,17/05/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,2192400,2192400,C/C Transfer From: #4702201001882 : Luong V2  T4/2011,3,1,4702207000576,0,0,17/05/2011,7328739,5136339,,0,4702201001882,1,114,4702DP,4702,DP,DA,C202,DP,DA,0,202,102501,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,19/05/2011,X201,Rút tiền (tiền gửi KKH),C.C.A,VND,VND,5000,-5000,Fee for SMS (20110501-20110531),1,1,4702207000576,0,0,19/05/2011,4823739,4828739,,0,4702207000576,1,4671,1000SMS02,1000,DP,DA,C204,DP,DA,0,222,033150,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,27/05/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,2642913,2642913,Chi luong ky 1 Tháng 05 Năm 2011,2,1,4702207000576,0,0,27/05/2011,5866652,3223739,,0,4702PAR110503097,1,49,4702GA,4702,GA,PR,PR01,DP,DA,0,202,140855,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,27/05/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,589000,589000,Chi an ca Tháng 05 Năm 2011,3,1,4702207000576,0,0,27/05/2011,6455652,5866652,,0,4702PAR110503146,1,98,4702GA,4702,GA,PR,PR01,DP,DA,0,202,141403,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,31/05/2011,W100,Lãi tiền gửi,C.C.A,VND,VND,7300,7300,,2,1,4702207000576,0,0,31/05/2011,5462952,5455652,,0,,1,0,4702DP,4702,,,,DP,DA,7300,261,004111,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,08/06/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,2192400,2192400,Chi luong ky 2 Tháng 05 Năm 2011,1,1,4702207000576,0,0,08/06/2011,5175352,2982952,,0,4702PAR110603378,1,49,4702GA,4702,GA,PR,PR01,DP,DA,0,202,104714,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,10/06/2011,X201,Rút tiền (tiền gửi KKH),C.C.A,VND,VND,150000,-150000,Annual FEE,1,1,4702207000576,0,0,10/06/2011,3745521,3895521,,0,9001683003,1,3,4702CD,1000,GL,IB,C001,DP,DA,0,222,014831,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,21/06/2011,X201,Rút tiền (tiền gửi KKH),C.C.A,VND,VND,5000,-5000,Fee for SMS (20110601-20110630),1,1,4702207000576,0,0,21/06/2011,3239971,3244971,,0,4702207000576,1,11888,1000SMS02,1000,DP,DA,C204,DP,DA,0,222,033043,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,28/06/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,591818,591818,Chi an ca Tháng 06 Năm 2011,1,1,4702207000576,0,0,28/06/2011,3731789,3139971,,0,4702PAR110603737,1,48,4702GA,4702,GA,PR,PR01,DP,DA,0,202,101012,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,28/06/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,2642913,2642913,Chi luong ky 1 Tháng 06 Năm 2011,2,1,4702207000576,0,0,28/06/2011,6374702,3731789,,0,4702PAR110603787,1,97,4702GA,4702,GA,PR,PR01,DP,DA,0,202,101413,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,30/06/2011,W100,Lãi tiền gửi,C.C.A,VND,VND,9400,9400,,2,1,4702207000576,0,0,30/06/2011,5884102,5874702,,0,,1,0,4702DP,4702,,,,DP,DA,9400,261,012800,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,15/07/2011,X201,Rút tiền (tiền gửi KKH),C.C.A,VND,VND,5000,-5000,Fee for SMS (20110701-20110731),1,1,4702207000576,0,0,15/07/2011,3624786,3629786,,0,4702207000576,1,20065,1000SMS02,1000,DP,DA,C204,DP,DA,0,222,022601,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,15/07/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,3304000,3304000,C/C Transfer From: #4702201001882 : Ngoai gio Quy II/2011,4,1,4702207000576,0,0,15/07/2011,6398786,3094786,,0,4702201001882,1,185,4702DP,4702,DP,DA,C202,DP,DA,0,202,174758,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,18/07/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,1000000,1000000,C/C Transfer From: #4702201001882 : BSL THEO CV 252/NHNO-HCNS,2,1,4702207000576,0,0,18/07/2011,7118786,6118786,,0,4702201001882,1,201,4702DP,4702,DP,DA,C202,DP,DA,0,202,153815,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,18/07/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,2192400,2192400,Chi luong ky 2 Tháng 06 Năm 2011,4,1,4702207000576,0,0,18/07/2011,9061186,6868786,,0,4702PAR110704168,1,49,4702GA,4702,GA,PR,PR01,DP,DA,0,202,172001,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,27/07/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,590476,590476,Chi an ca Tháng 07 Năm 2011,2,1,4702207000576,0,0,27/07/2011,7128362,6537886,,0,4702PAR110704399,1,47,4702GA,4702,GA,PR,PR01,DP,DA,0,202,155635,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,27/07/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,2642913,2642913,Chi luong ky 1 Tháng 07 Năm 2011,3,1,4702207000576,0,0,27/07/2011,9771275,7128362,,0,4702PAR110704448,1,95,4702GA,4702,GA,PR,PR01,DP,DA,0,202,160123,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,30/07/2011,W100,Lãi tiền gửi,C.C.A,VND,VND,15300,15300,,1,1,4702207000576,0,0,30/07/2011,5686575,5671275,,0,,1,0,4702DP,4702,,,,DP,DA,15300,261,015725,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,03/08/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,2610000,2610000,Chi luong ky 2 Tháng 07 Năm 2011,1,1,4702207000576,0,0,03/08/2011,7456575,4846575,,0,4702PAR110804622,1,48,4702GA,4702,GA,PR,PR01,DP,DA,0,202,105054,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,09/08/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,190000,190000,LE VAN THANG TRA TIEN VAY,1,1,4702207000576,0,0,09/08/2011,8578359,8388359,,0,4702207000530,1,7,CARLMUPH,4702,DP,DA,W200,DP,DA,0,202,090127,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,13/08/2011,X201,Rút tiền (tiền gửi KKH),C.C.A,VND,VND,5000,-5000,Fee for SMS (20110801-20110831),1,1,4702207000576,0,0,13/08/2011,7173359,7178359,,0,4702207000576,1,30109,1000SMS02,1000,DP,DA,C204,DP,DA,0,222,053108,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,18/08/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,4740800,4740800,C/C Transfer From: #4702201001882 : THUONG 2.9.2011,3,1,4702207000576,0,0,18/08/2011,10814159,6073359,,0,4702201001882,1,400,4702DP,4702,DP,DA,C202,DP,DA,0,202,172640,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,26/08/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,593043,593043,Chi an ca Tháng 08 Năm 2011,4,1,4702207000576,0,0,26/08/2011,9107202,8514159,,0,4702PAR110805142,1,47,4702GA,4702,GA,PR,PR01,DP,DA,0,202,170125,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,26/08/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,2642913,2642913,Chi luong ky 1 Tháng 08 Năm 2011,5,1,4702207000576,0,0,26/08/2011,11750115,9107202,,0,4702PAR110805192,1,96,4702GA,4702,GA,PR,PR01,DP,DA,0,202,170520,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,31/08/2011,W100,Lãi tiền gửi,C.C.A,VND,VND,23400,23400,,2,1,4702207000576,0,0,31/08/2011,10203515,10180115,,0,,1,0,4702DP,4702,,,,DP,DA,23400,261,013054,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,01/09/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,2610000,2610000,Chi luong ky 2 Tháng 08 Năm 2011,1,1,4702207000576,0,0,01/09/2011,12813515,10203515,,0,4702PAR110905334,1,48,4702GA,4702,GA,PR,PR01,DP,DA,0,202,104508,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,16/09/2011,X201,Rút tiền (tiền gửi KKH),C.C.A,VND,VND,5000,-5000,Fee for SMS (20110901-20110930),1,1,4702207000576,0,0,16/09/2011,11255844,11260844,,0,4702207000576,1,17143,1000SMS02,1000,DP,DA,C204,DP,DA,0,222,041555,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,27/09/2011,X101,Rút tiền (tiền gửi KKH),C.C.A,VND,VND,2642913,2642913,Chi luong ky 1 Tháng 09 Năm 2011,3,1,4702207000576,0,0,27/09/2011,5808757,3165844,,0,4702PAR110905809,1,97,4702GA,4702,GA,PR,PR01,DP,DA,0,202,160613,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,27/09/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,620000,620000,Chi an ca Tháng 09 Năm 2011,4,1,4702207000576,0,0,27/09/2011,6428757,5808757,,0,4702PAR110905810,1,98,4702GA,4702,GA,PR,PR01,DP,DA,0,202,160614,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,30/09/2011,W100,Lãi tiền gửi,C.C.A,VND,VND,24300,24300,,3,1,4702207000576,0,0,30/09/2011,4613057,4588757,,0,,1,0,4702DP,4702,,,,DP,DA,24300,261,040608,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,06/10/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,2610000,2610000,Chi luong ky 2 Tháng 09 Năm 2011,3,1,4702207000576,0,0,06/10/2011,5883057,3273057,,0,4702PAR111006050,1,48,4702GA,4702,GA,PR,PR01,DP,DA,0,202,164855,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,07/10/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,100000,100000,Lê Mai Uyên Phương,1,1,4702207000576,0,0,07/10/2011,5733057,5633057,,0,4702207000191,1,14,CARNNLAN,4702,DP,DA,W200,DP,DA,0,202,134239,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,13/10/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,3466000,3466000,C/C Transfer From: #4702201001882 : NGOAI GIO Q3/2011,3,1,4702207000576,0,0,13/10/2011,6679057,3213057,,0,4702201001882,1,96,4702DP,4702,DP,DA,C202,DP,DA,0,202,093351,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,14/10/2011,X201,Rút tiền (tiền gửi KKH),C.C.A,VND,VND,5000,-5000,Fee for SMS (20111001 - 20111031),1,1,4702207000576,0,0,14/10/2011,3674057,3679057,,0,4702207000576,1,6221,1000SMS02,1000,DP,DA,C204,DP,DA,0,222,012126,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,27/10/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,620000,620000,Chi an ca Tháng 10 Năm 2011,3,1,4702207000576,0,0,27/10/2011,-762493,-1382493,,0,4702PAR111006366,1,71,4702GA,4702,GA,PR,PR01,DP,DA,0,202,155533,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,27/10/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,4000113,4000113,Chi luong ky 1 Tháng 10 Năm 2011,4,1,4702207000576,0,0,27/10/2011,3237620,-762493,,0,4702PAR111006415,1,120,4702GA,4702,GA,PR,PR01,DP,DA,0,202,155932,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,31/10/2011,W100,Lãi tiền gửi,C.C.A,VND,VND,6300,6300,,3,1,4702207000576,0,0,31/10/2011,-1596080,-1602380,,0,,1,0,4702DP,4702,,,,DP,DA,6300,261,005626,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,31/10/2011,W200,Lãi thấu chi,C.C.A,VND,VND,5400,-5400,,4,1,4702207000576,0,0,31/10/2011,-1601480,-1596080,,0,,1,0,4702DP,4702,,,,DP,DA,0,262,005627,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,02/11/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,3480000,3480000,Chi luong ky 2 Tháng 10 Năm 2011,2,1,4702207000576,0,0,02/11/2011,758520,-2721480,,0,4702PAR111106554,1,83,4702GA,4702,GA,PR,PR01,DP,DA,0,202,162458,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,03/11/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,4802400,4802400,C/C Transfer From: #4702201001882 : TRUY LINH V2:DG800000,1,1,4702207000576,0,0,03/11/2011,5560920,758520,,0,4702201001882,1,61,4702DP,4702,DP,DA,C202,DP,DA,0,202,104106,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,17/11/2011,X201,Rút tiền (tiền gửi KKH),C.C.A,VND,VND,5000,-5000,Fee for SMS (20111101 - 20111130),1,1,4702207000576,0,0,17/11/2011,3665370,3670370,,0,4702207000576,1,24318,1000SMS02,1000,DP,DA,C204,DP,DA,0,222,043104,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,25/11/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,620000,620000,Chi an ca Tháng 11 Năm 2011,3,1,4702207000576,0,0,25/11/2011,3395370,2775370,,0,4702PAR111106928,1,75,4702GA,4702,GA,PR,PR01,DP,DA,0,202,161532,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,25/11/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,4000113,4000113,Chi luong ky 1 Tháng 11 Năm 2011,4,1,4702207000576,0,0,25/11/2011,7395483,3395370,,0,4702PAR111106978,1,125,4702GA,4702,GA,PR,PR01,DP,DA,0,202,161800,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,30/11/2011,W100,Lãi tiền gửi,C.C.A,VND,VND,11800,11800,,3,1,4702207000576,0,0,30/11/2011,5607283,5595483,,0,,1,0,4702DP,4702,,,,DP,DA,11800,261,012200,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,30/11/2011,W200,Lãi thấu chi,C.C.A,VND,VND,1300,-1300,,4,1,4702207000576,0,0,30/11/2011,5605983,5607283,,0,,1,0,4702DP,4702,,,,DP,DA,0,262,012200,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,02/12/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,3480000,3480000,Chi luong ky 2 Tháng 11 Năm 2011,2,1,4702207000576,0,0,02/12/2011,8337854,4857854,,0,4702PAR111207126,1,64,4702GA,4702,GA,PR,PR01,DP,DA,0,202,101122,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,14/12/2011,X201,Rút tiền (tiền gửi KKH),C.C.A,VND,VND,5000,-5000,Fee for SMS (20111201 - 20111231),1,1,4702207000576,0,0,14/12/2011,3012854,3017854,,0,4702207000576,1,17724,1000SMS02,1000,DP,DA,C204,DP,DA,0,222,035016,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,20/12/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,7008100,7008100,C/C Transfer From: #4702201001882 : BSL TDL-HAPPY NEW YEAR,3,1,4702207000576,0,0,20/12/2011,7020954,12854,,0,4702201001882,1,151,4702DP,4702,DP,DA,C202,DP,DA,0,202,172736,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,26/12/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,620000,620000,Chi an ca Tháng 12 Năm 2011,3,1,4702207000576,0,0,26/12/2011,-838637,-1458637,,0,4702PAR111207583,1,57,CARLMUPH,4702,GA,PR,PR01,DP,DA,0,202,104802,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,26/12/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,4000113,4000113,Chi luong ky 1 Tháng 12 Năm 2011,4,1,4702207000576,0,0,26/12/2011,3161476,-838637,,0,4702PAR111207632,1,106,CARLMUPH,4702,GA,PR,PR01,DP,DA,0,202,105001,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,30/12/2011,X101,Tiền gửi không kỳ hạn,C.C.A,VND,VND,4523000,4523000,C/C Transfer From: #4702201001882 : NGOAI GIO Q4/11,2,1,4702201001882,0,0,30/12/2011,7074476,2551476,,0,4702201001882,1,88,4702DP,4702,DP,DA,C202,DP,DA,0,202,092336,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,31/12/2011,W100,Lãi tiền gửi,C.C.A,VND,VND,6400,6400,,8,1,4702207000576,0,0,31/12/2011,1330876,1324476,,0,,1,0,4702DP,4702,,,,DP,DA,6400,261,115439,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,
,31/12/2011,W200,Lãi thấu chi,C.C.A,VND,VND,900,-900,,9,1,4702207000576,0,0,31/12/2011,1329976,1330876,,0,,1,0,4702DP,4702,,,,DP,DA,0,262,115439,,,0,,,,,,201,162756545,Nguyễn Khánh Linh,,`;

export const DEFAULT_STATEMENT_METADATA: StatementSummaryMetadata = {
  currency: 'VND',
  statementPeriod: '18/02/2011 — 31/12/2011 (1 Sheet CSV đính kèm · Bấm "Load file" để nạp file .xlsx 15 sheet 2011–2025)',
  lastUpdated: '02/12/2026'
};

export function parseAttachedIpcasDataset(rules: TagRule[] = DEFAULT_TAG_RULES): TransactionRecord[] {
  const lines = ATTACHED_IPCAS_RAW_CSV.trim().split(/\r?\n/);
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const colIdx = (name: string) => headers.indexOf(name);

  const idxTrdt = colIdx('trdt');
  const idxTrcd = colIdx('trcd');
  const idxTrcdnm = colIdx('trcdnm');
  const idxAcctAmt = colIdx('acctccyamt');
  const idxTrAmt = colIdx('trccyamt');
  const idxRem = colIdx('rem');
  const idxAftrBal = colIdx('aftrbal');
  const idxBftrBal = colIdx('bftrbal');
  const idxTomgntno = colIdx('tomgntno');
  const idxDdtrseq = colIdx('ddtrseq');
  const idxTrtm = colIdx('trtm');

  const records: TransactionRecord[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const cols = line.split(',');

    const rawDate = cols[idxTrdt]?.trim() || '';
    const dmy = rawDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!dmy) continue;

    const dd = dmy[1].padStart(2, '0');
    const mm = dmy[2].padStart(2, '0');
    const year = parseInt(dmy[3], 10);
    const month = parseInt(dmy[2], 10);
    const isoDate = `${year}-${mm}-${dd}`;
    const displayDate = `${dd}/${mm}/${year}`;

    const trcd = (cols[idxTrcd] || '').trim();
    const trcdnm = (cols[idxTrcdnm] || '').trim();
    const rem = (cols[idxRem] || '').trim();

    const signedAmt = parseFloat(cols[idxAcctAmt] || '0');
    const absAmt = parseFloat(cols[idxTrAmt] || '0');

    let debit = 0;
    let credit = 0;
    if (signedAmt < 0) {
      debit = Math.abs(signedAmt);
    } else if (signedAmt > 0) {
      credit = signedAmt;
    } else if (absAmt > 0) {
      if (trcd.startsWith('X2') || trcd.startsWith('W2')) {
        debit = absAmt;
      } else {
        credit = absAmt;
      }
    }

    const balance = parseFloat(cols[idxAftrBal] || '0');
    const beforeBalance = parseFloat(cols[idxBftrBal] || '0');
    const tomgntno = (cols[idxTomgntno] || '').trim();
    const ddtrseq = (cols[idxDdtrseq] || '').trim();
    const trtmRaw = (cols[idxTrtm] || '').trim();
    const trTime =
      trtmRaw.length === 6
        ? `${trtmRaw.slice(0, 2)}:${trtmRaw.slice(2, 4)}:${trtmRaw.slice(4, 6)}`
        : trtmRaw;

    const description = rem ? rem : `${trcdnm} (${trcd})`;
    const refNo = tomgntno || (ddtrseq ? `SEQ-${ddtrseq}` : `${trcd}-${i}`);

    const evalResult = evaluateTransactionClassification(
      rem,
      description,
      trcd,
      trcdnm,
      debit,
      credit,
      rules
    );

    records.push({
      id: `ipcas-2011-${i}-${isoDate}`,
      date: isoDate,
      displayDate,
      year,
      month,
      sheetName: String(year),
      trcd,
      trcdnm,
      refNo,
      description,
      debit,
      credit,
      balance,
      beforeBalance,
      trTime,
      category: evalResult.category,
      isUnclear: evalResult.isUnclear,
      unclearReason: evalResult.unclearReason,
      suggestion: evalResult.suggestion
    });
  }

  return records;
}
