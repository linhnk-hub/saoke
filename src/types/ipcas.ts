export type DefaultTransactionCategory =
  | 'Lương'
  | 'Thưởng'
  | 'Thưởng & Phụ cấp'
  | 'Phụ cấp'
  | 'Phụ cấp, ăn ca, ngoài giờ'
  | 'Ăn ca'
  | 'Ngoài giờ'
  | 'Đoàn phí'
  | 'Ủng hộ'
  | 'Phí dịch vụ'
  | 'Lãi tiền gửi'
  | 'Lãi Trái phiếu'
  | 'Lãi thấu chi'
  | 'Chuyển khoản & Thanh toán'
  | 'Rút tiền mặt'
  | 'Khác';

export type TransactionCategory = DefaultTransactionCategory | (string & {});

export interface TagRule {
  id: string;
  category: TransactionCategory;
  keywords: string[];
  direction: 'IN' | 'OUT' | 'BOTH';
  priority: number;
  description: string;
  isCustom?: boolean;
}

export interface TagSuggestion {
  suggestedCategory: TransactionCategory;
  reason: string;
  extractedKeyword?: string;
}

export interface TransactionRecord {
  id: string;
  date: string; // YYYY-MM-DD
  displayDate: string; // DD/MM/YYYY
  year: number;
  month: number; // 1..12
  sheetName: string;
  trcd: string; // Mã GD IPCAS (X101, X201, W100, W200...)
  trcdnm: string; // Tên loại giao dịch IPCAS
  refNo: string; // tomgntno / ddtrseq
  description: string; // Nội dung diễn giải (rem)
  debit: number; // Phát sinh Nợ (Tiền ra, khi acctccyamt < 0)
  credit: number; // Phát sinh Có (Tiền vào, khi acctccyamt > 0)
  balance: number; // Số dư sau GD (aftrbal)
  beforeBalance: number; // Số dư trước GD (bftrbal)
  trTime?: string; // Giờ giao dịch (trtm)
  category: TransactionCategory;
  isUnclear: boolean; // Giao dịch có nội dung không rõ ràng, viết tắt hoặc chưa xác định
  unclearReason?: string;
  suggestion?: TagSuggestion;
  manualOverride?: boolean;
}

export interface SheetImportSummary {
  sheetName: string;
  yearDetected: number;
  rowCount: number;
  totalCredit: number;
  totalDebit: number;
  openingBalance: number;
  closingBalance: number;
  detectedColumns: {
    dateCol: string;
    descCol: string;
    debitCol: string;
    creditCol: string;
    balanceCol: string;
    refCol?: string;
  };
}

export interface StatementSummaryMetadata {
  currency: string;
  statementPeriod: string;
  lastUpdated: string;
}
