import * as XLSX from 'xlsx';
import {
  SheetImportSummary,
  StatementSummaryMetadata,
  TagRule,
  TransactionRecord
} from '../types/ipcas';
import {
  DEFAULT_STATEMENT_METADATA,
  evaluateTransactionClassification,
  getEffectiveBeforeBalance,
  normalizeTrTime,
  normalizeVietnamese,
  sortTransactionsChronologically
} from './ipcasClassifier';

export interface ParsedExcelResult {
  transactions: TransactionRecord[];
  sheetSummaries: SheetImportSummary[];
  metadata: StatementSummaryMetadata;
}

export function parseSignedNumber(raw: unknown): number {
  if (raw === null || raw === undefined || raw === '') return 0;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;

  let str = String(raw).trim();
  if (!str || str === '-' || str === '--') return 0;

  const isNegative = str.startsWith('-') || (str.startsWith('(') && str.endsWith(')'));
  str = str.replace(/[()]/g, '').replace(/[^\d.,]/g, '');
  if (!str) return 0;

  const dots = (str.match(/\./g) || []).length;
  const commas = (str.match(/,/g) || []).length;

  if (dots > 1 && commas === 0) {
    str = str.replace(/\./g, '');
  } else if (commas > 1 && dots === 0) {
    str = str.replace(/,/g, '');
  } else if (dots >= 1 && commas >= 1) {
    const lastDot = str.lastIndexOf('.');
    const lastComma = str.lastIndexOf(',');
    if (lastDot > lastComma) {
      str = str.replace(/,/g, '');
    } else {
      str = str.replace(/\./g, '').replace(',', '.');
    }
  } else if (dots === 1 && commas === 0) {
    const parts = str.split('.');
    if (parts[1] && parts[1].length === 3) {
      str = str.replace('.', '');
    }
  } else if (commas === 1 && dots === 0) {
    const parts = str.split(',');
    if (parts[1] && parts[1].length === 3) {
      str = str.replace(',', '');
    } else {
      str = str.replace(',', '.');
    }
  }

  const parsed = parseFloat(str);
  if (!Number.isFinite(parsed)) return 0;
  return isNegative ? -Math.abs(parsed) : Math.abs(parsed);
}

export function parseIpcasDate(
  raw: unknown,
  fallbackYear: number
): { isoDate: string; displayDate: string; year: number; month: number } | null {
  if (raw === null || raw === undefined || raw === '') return null;

  if (typeof raw === 'number' && raw > 35000 && raw < 60000) {
    const utcDays = Math.floor(raw - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!isNaN(d.getTime())) {
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      const day = d.getUTCDate();
      const mm = String(m).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      return {
        isoDate: `${y}-${mm}-${dd}`,
        displayDate: `${dd}/${mm}/${y}`,
        year: y,
        month: m
      };
    }
  }

  if (raw instanceof Date && !isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = raw.getMonth() + 1;
    const day = raw.getDate();
    const mm = String(m).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    return {
      isoDate: `${y}-${mm}-${dd}`,
      displayDate: `${dd}/${mm}/${y}`,
      year: y,
      month: m
    };
  }

  const str = String(raw).trim();
  if (!str) return null;

  const dmyMatch = str.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (dmyMatch) {
    let d = parseInt(dmyMatch[1], 10);
    let m = parseInt(dmyMatch[2], 10);
    let y = parseInt(dmyMatch[3], 10);
    if (y < 100) y += 2000;
    if (m > 12 && d <= 12) {
      const tmp = d;
      d = m;
      m = tmp;
    }
    if (y >= 1995 && y <= 2035 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const mm = String(m).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      return {
        isoDate: `${y}-${mm}-${dd}`,
        displayDate: `${dd}/${mm}/${y}`,
        year: y,
        month: m
      };
    }
  }

  const ymdMatch = str.match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})/);
  if (ymdMatch) {
    const y = parseInt(ymdMatch[1], 10);
    const m = parseInt(ymdMatch[2], 10);
    const d = parseInt(ymdMatch[3], 10);
    if (y >= 1995 && y <= 2035 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const mm = String(m).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      return {
        isoDate: `${y}-${mm}-${dd}`,
        displayDate: `${dd}/${mm}/${y}`,
        year: y,
        month: m
      };
    }
  }

  const compactMatch = str.match(/^(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/);
  if (compactMatch) {
    const y = parseInt(compactMatch[1], 10);
    const m = parseInt(compactMatch[2], 10);
    const d = parseInt(compactMatch[3], 10);
    const mm = String(m).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    return {
      isoDate: `${y}-${mm}-${dd}`,
      displayDate: `${dd}/${mm}/${y}`,
      year: y,
      month: m
    };
  }

  const dmOnly = str.match(/^(\d{1,2})[/.-](\d{1,2})$/);
  if (dmOnly && fallbackYear >= 2000 && fallbackYear <= 2035) {
    const d = parseInt(dmOnly[1], 10);
    const m = parseInt(dmOnly[2], 10);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const mm = String(m).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      return {
        isoDate: `${fallbackYear}-${mm}-${dd}`,
        displayDate: `${dd}/${mm}/${fallbackYear}`,
        year: fallbackYear,
        month: m
      };
    }
  }

  return null;
}

/**
 * Parses one or multiple uploaded Excel (.xlsx / .xls) or CSV files containing 1 or multiple sheets (2011 -> 2025).
 */
export async function parseIpcasExcelFiles(
  files: FileList | File[],
  rules: TagRule[],
  existingTransactions: TransactionRecord[] = [],
  existingSummaries: SheetImportSummary[] = [],
  appendMode: boolean = false
): Promise<ParsedExcelResult> {
  const allTransactions: TransactionRecord[] = appendMode ? [...existingTransactions] : [];
  const sheetSummaries: SheetImportSummary[] = appendMode ? [...existingSummaries] : [];

  const fileArray = Array.from(files);

  for (const file of fileArray) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });

    workbook.SheetNames.forEach((rawSheetName, sheetIdx) => {
      const worksheet = workbook.Sheets[rawSheetName];
      if (!worksheet) return;

      const sheetName =
        fileArray.length > 1 && rawSheetName === 'Sheet1'
          ? file.name.replace(/\.[^.]+$/, '')
          : rawSheetName;

      const rows: unknown[][] = XLSX.utils.sheet_to_json(worksheet, {
        header: 1,
        defval: '',
        blankrows: false
      });

      if (!rows || rows.length < 2) return;

      const yearMatch = sheetName.match(/(20\d{2})/) || file.name.match(/(20\d{2})/);
      const sheetYearHint = yearMatch ? parseInt(yearMatch[1], 10) : new Date().getFullYear();

      let headerRowIndex = -1;
      let dateCol = -1;
      let trcdCol = -1;
      let trcdnmCol = -1;
      let descCol = -1;
      let acctAmtCol = -1;
      let trAmtCol = -1;
      let debitCol = -1;
      let creditCol = -1;
      let balanceCol = -1;
      let beforeBalCol = -1;
      let refCol = -1;
      let trtmCol = -1;

      for (let r = 0; r < Math.min(25, rows.length); r++) {
        const row = rows[r];
        if (!Array.isArray(row)) continue;

        const lowerCells = row.map((c) => String(c || '').trim().toLowerCase());

        if (lowerCells.includes('trdt') && (lowerCells.includes('acctccyamt') || lowerCells.includes('trccyamt'))) {
          headerRowIndex = r;
          dateCol = lowerCells.indexOf('trdt');
          trcdCol = lowerCells.indexOf('trcd');
          trcdnmCol = lowerCells.indexOf('trcdnm');
          descCol = lowerCells.indexOf('rem');
          acctAmtCol = lowerCells.indexOf('acctccyamt');
          trAmtCol = lowerCells.indexOf('trccyamt');
          balanceCol = lowerCells.indexOf('aftrbal');
          beforeBalCol = lowerCells.indexOf('bftrbal');
          refCol =
            lowerCells.indexOf('tomgntno') !== -1
              ? lowerCells.indexOf('tomgntno')
              : lowerCells.indexOf('ddtrseq');
          trtmCol = lowerCells.indexOf('trtm');
          break;
        }

        let candidateDate = -1;
        let candidateDesc = -1;
        let candidateDebit = -1;
        let candidateCredit = -1;
        let candidateBalance = -1;
        let candidateBeforeBalance = -1;
        let candidateRef = -1;
        let candidateSingleAmount = -1;
        let candidateTrtm = -1;

        row.forEach((cell, cIdx) => {
          const cellNorm = normalizeVietnamese(String(cell || ''));
          if (!cellNorm) return;

          if (
            candidateDate === -1 &&
            (cellNorm === 'trdt' ||
              cellNorm === 'valdt' ||
              cellNorm.includes('ngay') ||
              cellNorm.includes('date'))
          ) {
            candidateDate = cIdx;
          } else if (
            candidateTrtm === -1 &&
            (cellNorm === 'trtm' || cellNorm === 'gio' || cellNorm.includes('gio gd'))
          ) {
            candidateTrtm = cIdx;
          } else if (
            candidateDesc === -1 &&
            (cellNorm === 'rem' ||
              cellNorm.includes('noi dung') ||
              cellNorm.includes('dien giai') ||
              cellNorm.includes('mo ta') ||
              cellNorm.includes('remark') ||
              cellNorm.includes('description'))
          ) {
            candidateDesc = cIdx;
          } else if (
            candidateSingleAmount === -1 &&
            (cellNorm === 'acctccyamt' || cellNorm.includes('so tien') || cellNorm.includes('amount'))
          ) {
            candidateSingleAmount = cIdx;
          } else if (
            candidateDebit === -1 &&
            (cellNorm.includes('ps no') ||
              cellNorm.includes('phat sinh no') ||
              cellNorm === 'no' ||
              cellNorm.includes('ghi no') ||
              cellNorm.includes('debit') ||
              cellNorm.includes('tien ra'))
          ) {
            candidateDebit = cIdx;
          } else if (
            candidateCredit === -1 &&
            (cellNorm.includes('ps co') ||
              cellNorm.includes('phat sinh co') ||
              cellNorm === 'co' ||
              cellNorm.includes('ghi co') ||
              cellNorm.includes('credit') ||
              cellNorm.includes('tien vao'))
          ) {
            candidateCredit = cIdx;
          } else if (
            candidateBeforeBalance === -1 &&
            (cellNorm === 'bftrbal' ||
              cellNorm.includes('du dau') ||
              cellNorm.includes('du truoc'))
          ) {
            candidateBeforeBalance = cIdx;
          } else if (
            candidateBalance === -1 &&
            (cellNorm === 'aftrbal' ||
              cellNorm.includes('so du') ||
              cellNorm.includes('du cuoi') ||
              cellNorm.includes('balance'))
          ) {
            candidateBalance = cIdx;
          } else if (
            candidateRef === -1 &&
            (cellNorm === 'tomgntno' ||
              cellNorm.includes('chung tu') ||
              cellNorm.includes('so ct') ||
              cellNorm.includes('ma gd') ||
              cellNorm.includes('ref'))
          ) {
            candidateRef = cIdx;
          }
        });

        const matchedCols =
          (candidateDate !== -1 ? 1 : 0) +
          (candidateDesc !== -1 ? 1 : 0) +
          (candidateDebit !== -1 || candidateCredit !== -1 || candidateSingleAmount !== -1 ? 1 : 0);

        if (matchedCols >= 2) {
          headerRowIndex = r;
          dateCol = candidateDate;
          descCol = candidateDesc;
          debitCol = candidateDebit;
          creditCol = candidateCredit;
          acctAmtCol = candidateSingleAmount;
          balanceCol = candidateBalance;
          beforeBalCol = candidateBeforeBalance;
          refCol = candidateRef;
          trtmCol = candidateTrtm;
          break;
        }
      }

      if (dateCol === -1 && descCol === -1) return;

      const headerNames =
        headerRowIndex >= 0 && Array.isArray(rows[headerRowIndex])
          ? rows[headerRowIndex].map((h) => String(h || '').trim())
          : [];

      let sheetRowsCount = 0;
      let sheetCredit = 0;
      let sheetDebit = 0;
      let firstBalance = 0;
      let lastBalance = 0;
      let detectedYear = sheetYearHint;

      for (let r = Math.max(0, headerRowIndex + 1); r < rows.length; r++) {
        const row = rows[r];
        if (!Array.isArray(row)) continue;

        const rawDate = dateCol !== -1 ? row[dateCol] : row[0];
        const parsedDate = parseIpcasDate(rawDate, sheetYearHint);
        if (!parsedDate) continue;

        const trcd = trcdCol !== -1 ? String(row[trcdCol] || '').trim() : '';
        const trcdnm = trcdnmCol !== -1 ? String(row[trcdnmCol] || '').trim() : '';
        const rawRem = descCol !== -1 ? String(row[descCol] || '').trim() : '';
        const normDesc = normalizeVietnamese(rawRem);

        if (
          normDesc.startsWith('tong cong') ||
          normDesc.startsWith('cong phat sinh') ||
          normDesc === 'so du dau ky' ||
          normDesc === 'so du cuoi ky'
        ) {
          continue;
        }

        let debit = 0;
        let credit = 0;

        if (acctAmtCol !== -1) {
          const signedVal = parseSignedNumber(row[acctAmtCol]);
          if (signedVal < 0) {
            debit = Math.abs(signedVal);
          } else if (signedVal > 0) {
            credit = signedVal;
          } else if (trAmtCol !== -1) {
            const absVal = Math.abs(parseSignedNumber(row[trAmtCol]));
            if (trcd.startsWith('X2') || trcd.startsWith('W2')) {
              debit = absVal;
            } else {
              credit = absVal;
            }
          }
        } else {
          debit = debitCol !== -1 ? Math.abs(parseSignedNumber(row[debitCol])) : 0;
          credit = creditCol !== -1 ? Math.abs(parseSignedNumber(row[creditCol])) : 0;
        }

        if (debit === 0 && credit === 0) continue;

        const balance = balanceCol !== -1 ? parseSignedNumber(row[balanceCol]) : 0;
        const rawBeforeBalance = beforeBalCol !== -1 ? parseSignedNumber(row[beforeBalCol]) : 0;
        const computedBeforeBalance = balance - credit + debit;
        const beforeBalance =
          beforeBalCol !== -1 &&
          (rawBeforeBalance !== 0 ||
            Math.abs(rawBeforeBalance + credit - debit - balance) <= 1)
            ? rawBeforeBalance
            : balance !== 0 || credit !== 0 || debit !== 0
            ? computedBeforeBalance
            : 0;
        const refNo =
          refCol !== -1 && row[refCol]
            ? String(row[refCol]).trim()
            : `${trcd || 'GD'}-${parsedDate.year}${String(parsedDate.month).padStart(2, '0')}-${r}`;

        const trtmRaw = trtmCol !== -1 ? String(row[trtmCol] || '').trim() : '';
        const trTime = normalizeTrTime(trtmRaw);

        const description =
          rawRem || (trcdnm ? `${trcdnm} (${trcd})` : `Giao dịch ngày ${parsedDate.displayDate}`);

        const evalResult = evaluateTransactionClassification(
          rawRem,
          description,
          trcd,
          trcdnm,
          debit,
          credit,
          rules
        );

        detectedYear = parsedDate.year;
        sheetRowsCount++;
        sheetCredit += credit;
        sheetDebit += debit;
        if (sheetRowsCount === 1) {
          firstBalance = beforeBalance !== 0 ? beforeBalance : balance - credit + debit;
        }
        lastBalance = balance;

        const safeSheetSlug =
          normalizeVietnamese(sheetName)
            .replace(/[^a-zA-Z0-9_-]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 32) || 'sheet';
        const txId = `ipcas-${safeSheetSlug}-${r}-${parsedDate.isoDate}-${allTransactions.length}`.slice(
          0,
          128
        );

        allTransactions.push({
          id: txId,
          date: parsedDate.isoDate,
          displayDate: parsedDate.displayDate,
          year: parsedDate.year,
          month: parsedDate.month,
          sheetName,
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

      if (sheetRowsCount > 0) {
        const sheetStartIdx = allTransactions.length - sheetRowsCount;
        const sheetChrono = sortTransactionsChronologically(
          allTransactions.slice(sheetStartIdx)
        );
        firstBalance =
          sheetChrono.length > 0 ? getEffectiveBeforeBalance(sheetChrono[0]) : firstBalance;
        lastBalance =
          sheetChrono.length > 0 ? sheetChrono[sheetChrono.length - 1].balance : lastBalance;

        sheetSummaries.push({
          sheetName,
          yearDetected: detectedYear,
          rowCount: sheetRowsCount,
          totalCredit: sheetCredit,
          totalDebit: sheetDebit,
          openingBalance: firstBalance,
          closingBalance: lastBalance,
          detectedColumns: {
            dateCol: headerNames[dateCol] || 'trdt',
            descCol: headerNames[descCol] || 'rem',
            debitCol:
              acctAmtCol !== -1 ? headerNames[acctAmtCol] || 'acctccyamt (-)' : headerNames[debitCol] || 'Nợ',
            creditCol:
              acctAmtCol !== -1 ? headerNames[acctAmtCol] || 'acctccyamt (+)' : headerNames[creditCol] || 'Có',
            balanceCol: balanceCol !== -1 ? headerNames[balanceCol] || 'aftrbal' : '—',
            refCol: refCol !== -1 ? headerNames[refCol] || 'tomgntno' : undefined
          }
        });
      }
    });
  }

  const sortedTransactions = sortTransactionsChronologically(allTransactions);
  const years = Array.from(new Set(sortedTransactions.map((t) => t.year))).sort((a, b) => a - b);
  const periodStr =
    years.length > 1
      ? `Năm ${years[0]} — ${years[years.length - 1]} (${years.length} năm · ${sheetSummaries.length} sheet)`
      : years.length === 1
      ? `Năm ${years[0]} (${sortedTransactions.length} giao dịch)`
      : DEFAULT_STATEMENT_METADATA.statementPeriod;

  return {
    transactions: sortedTransactions,
    sheetSummaries,
    metadata: {
      currency: 'VND',
      statementPeriod: periodStr,
      lastUpdated: new Date().toLocaleDateString('vi-VN')
    }
  };
}
