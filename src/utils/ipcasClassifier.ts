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

export const INCOME_CATEGORIES: readonly string[] = [];

export const DEFAULT_CATEGORIES: string[] = [];

export const DEFAULT_TAG_RULES: TagRule[] = [];

export function mergeDefaultTagRules(savedRules: TagRule[]): TagRule[] {
  if (!Array.isArray(savedRules)) {
    return [];
  }
  return savedRules;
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
    triggers: ['lai tien gui', 'tien lai', 'lai tk', 'lai thang'],
    synonyms: ['lai tien gui', 'tra lai', 'nhap lai', 'lai nhap von', 'lai tai khoan', 'lai so du', 'interest']
  },
  {
    triggers: ['lai trai phieu', 'trai phieu', 'bond'],
    synonyms: ['trai phieu', 'lai trai phieu', 'lai tp', 'coupon', 'tra lai tp', 'thanh toan lai tp', 'thanh toan lai trai phieu', 'bond']
  },
  {
    triggers: ['lai thau chi', 'thau chi'],
    synonyms: ['thau chi', 'lai thau chi', 'overdraft', 'thu lai vay', 'thu lai tc', 'lai no qua han']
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
  const compactNorm = norm.replace(/[\s/.-]+/g, '');
  const sortedRules = [...rules].sort((a, b) => b.priority - a.priority);

  let matchedCategory: TransactionCategory | null = null;

  for (const rule of sortedRules) {
    if (rule.direction === 'IN' && credit <= 0) continue;
    if (rule.direction === 'OUT' && debit <= 0) continue;

    // First check explicit keywords defined on the rule
    for (const kw of rule.keywords) {
      const normKw = normalizeVietnamese(kw);
      if (normKw && norm.includes(normKw)) {
        matchedCategory = rule.category;
        break;
      }
    }
    if (matchedCategory) break;

    // Also analyze remark against semantic concepts derived from the user's tag title
    const conceptTokens = buildAiTagConceptTokens(rule.category, rule);
    for (const token of conceptTokens) {
      if (token.length < 2) continue;
      if (token.length <= 3) {
        const regex = new RegExp(`(?:^|\\s)${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|\\s)`);
        if (regex.test(norm)) {
          matchedCategory = rule.category;
          break;
        }
        continue;
      }
      const compactToken = token.replace(/[\s/.-]+/g, '');
      if (norm.includes(token) || (compactToken.length >= 5 && compactNorm.includes(compactToken))) {
        matchedCategory = rule.category;
        break;
      }
    }
    if (matchedCategory) break;
  }

  if (!matchedCategory) {
    return {
      category: 'Chưa phân loại',
      isUnclear: !rawRem || rawRem.trim() === ''
    };
  }

  return {
    category: matchedCategory,
    isUnclear: false
  };
}

export const ATTACHED_IPCAS_RAW_CSV = '';

export const DEFAULT_STATEMENT_METADATA: StatementSummaryMetadata = {
  currency: 'VND',
  statementPeriod: 'Chưa có dữ liệu sao kê. Vui lòng đăng nhập và bấm "Load file" để nạp file Excel.',
  lastUpdated: ''
};

export function parseAttachedIpcasDataset(_rules: TagRule[] = DEFAULT_TAG_RULES): TransactionRecord[] {
  return [];
}

export function normalizeTrTime(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d{5,6}$/.test(s)) {
    const p = s.padStart(6, '0');
    return `${p.slice(0, 2)}:${p.slice(2, 4)}:${p.slice(4, 6)}`;
  }
  const colonMatch = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (colonMatch) {
    return `${colonMatch[1].padStart(2, '0')}:${colonMatch[2]}:${(colonMatch[3] || '00').padStart(2, '0')}`;
  }
  return s;
}

export function getEffectiveBeforeBalance(tx: TransactionRecord): number {
  const computed = tx.balance - tx.credit + tx.debit;
  if (tx.beforeBalance !== 0) {
    if (Math.abs(tx.beforeBalance + tx.credit - tx.debit - tx.balance) <= 1) {
      return tx.beforeBalance;
    }
    if (tx.balance !== 0) {
      return computed;
    }
    return tx.beforeBalance;
  }
  if (tx.balance !== 0 || tx.credit !== 0 || tx.debit !== 0) {
    return computed;
  }
  return 0;
}

/**
 * Sorts transactions in true chronological order across dates, and within each date
 * reconstructs the exact ledger balance chain (after[i] === before[i+1]) anchored
 * to the previous day's closing balance, breaking any remaining ties by trTime.
 */
export function sortTransactionsChronologically(
  txs: TransactionRecord[]
): TransactionRecord[] {
  if (txs.length <= 1) return [...txs];

  const byDate = new Map<string, Array<{ tx: TransactionRecord; origIdx: number }>>();
  txs.forEach((tx, origIdx) => {
    const key = tx.date || '';
    const arr = byDate.get(key);
    if (arr) arr.push({ tx, origIdx });
    else byDate.set(key, [{ tx, origIdx }]);
  });

  const sortedDates = Array.from(byDate.keys()).sort((a, b) => (a > b ? 1 : a < b ? -1 : 0));
  const result: TransactionRecord[] = [];
  let prevClosingBalance: number | null = null;

  type EnrichedDayTx = {
    tx: TransactionRecord;
    origIdx: number;
    before: number;
    time: string;
  };

  const findBalanceChain = (
    items: EnrichedDayTx[],
    anchorStartBalance: number | null,
    nextDayBefores: Set<number> | null
  ): EnrichedDayTx[] | null => {
    const n = items.length;
    if (n <= 1) return items;
    if (n > 28) return null;

    const afterVals = new Set(items.map((it) => Math.round(it.tx.balance)));
    const baseSorted = [...items].sort((a, b) => {
      if (a.time && b.time && a.time !== b.time) return a.time > b.time ? 1 : -1;
      return a.origIdx - b.origIdx;
    });

    const candidateStarts = baseSorted.filter((it) =>
      anchorStartBalance !== null
        ? Math.abs(it.before - anchorStartBalance) <= 1
        : !afterVals.has(Math.round(it.before))
    );

    const startOrder =
      candidateStarts.length > 0
        ? [
            ...candidateStarts,
            ...baseSorted.filter((it) => !candidateStarts.includes(it))
          ]
        : baseSorted;

    // Prefer candidates matching anchorStartBalance first when anchor is available
    const tryStartPool =
      anchorStartBalance !== null && candidateStarts.length > 0 ? candidateStarts : startOrder;

    let steps = 0;
    const MAX_STEPS = 600;
    const used = new Array<boolean>(n).fill(false);
    const path: EnrichedDayTx[] = [];
    let bestPartialOrFull: EnrichedDayTx[] | null = null;

    const dfs = (lastAfter: number): boolean => {
      if (++steps > MAX_STEPS) return false;
      if (path.length === n) {
        if (nextDayBefores && nextDayBefores.size > 0) {
          const endBal = Math.round(path[n - 1].tx.balance);
          if (
            nextDayBefores.has(endBal) ||
            nextDayBefores.has(endBal - 1) ||
            nextDayBefores.has(endBal + 1)
          ) {
            bestPartialOrFull = [...path];
            return true;
          }
          if (!bestPartialOrFull) bestPartialOrFull = [...path];
          return false;
        }
        bestPartialOrFull = [...path];
        return true;
      }

      for (let i = 0; i < baseSorted.length; i++) {
        if (used[i]) continue;
        if (Math.abs(baseSorted[i].before - lastAfter) <= 1) {
          used[i] = true;
          path.push(baseSorted[i]);
          if (dfs(baseSorted[i].tx.balance)) return true;
          path.pop();
          used[i] = false;
        }
      }
      return false;
    };

    for (const startItem of tryStartPool) {
      const startIdx = baseSorted.indexOf(startItem);
      if (startIdx === -1) continue;
      used.fill(false);
      path.length = 0;
      used[startIdx] = true;
      path.push(startItem);
      if (dfs(startItem.tx.balance)) return bestPartialOrFull;
      if (bestPartialOrFull && anchorStartBalance !== null) return bestPartialOrFull;
    }

    return bestPartialOrFull;
  };

  for (let dIdx = 0; dIdx < sortedDates.length; dIdx++) {
    const dateKey = sortedDates[dIdx];
    const group = byDate.get(dateKey)!;
    if (group.length === 1) {
      result.push(group[0].tx);
      prevClosingBalance = group[0].tx.balance;
      continue;
    }

    const enriched: EnrichedDayTx[] = group.map(({ tx, origIdx }) => ({
      tx,
      origIdx,
      before: getEffectiveBeforeBalance(tx),
      time: normalizeTrTime(tx.trTime)
    }));

    const hasBalances = enriched.some(
      (it) => it.tx.balance !== 0 || it.tx.beforeBalance !== 0
    );

    let nextDayBefores: Set<number> | null = null;
    if (dIdx + 1 < sortedDates.length) {
      const nextGroup = byDate.get(sortedDates[dIdx + 1])!;
      nextDayBefores = new Set(
        nextGroup.map(({ tx }) => Math.round(getEffectiveBeforeBalance(tx)))
      );
    }

    const chained: EnrichedDayTx[] | null = hasBalances
      ? findBalanceChain(enriched, prevClosingBalance, nextDayBefores)
      : null;

    const ordered: EnrichedDayTx[] =
      chained ||
      [...enriched].sort((a, b) => {
        if (a.time && b.time && a.time !== b.time) return a.time > b.time ? 1 : -1;
        return a.origIdx - b.origIdx;
      });

    ordered.forEach((it) => result.push(it.tx));
    prevClosingBalance = ordered[ordered.length - 1].tx.balance;
  }

  return result;
}
