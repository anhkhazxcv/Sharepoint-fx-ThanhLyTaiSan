/**
 * Đọc file sao kê ngân hàng (Excel) theo TÊN cột, không theo vị trí:
 * ngân hàng thêm/bớt/đổi thứ tự cột thì vẫn đọc đúng; thiếu cột bắt buộc thì báo rõ.
 */

export interface IBankTransaction {
  /** Số bút toán: khóa duy nhất của giao dịch. */
  txnNo: string;
  details: string;
  credit: number;
  /** Thời điểm giao dịch; undefined nếu không đọc được. */
  date?: Date;
  dateText: string;
}

export type TBankStatementField = 'details' | 'txnNo' | 'credit' | 'debit' | 'requestDate' | 'date';

export interface IBankStatementParseResult {
  accountNumber: string;
  transactions: IBankTransaction[];
  duplicateCount: number;
  /** Lỗi khiến không xử lý được file; rỗng nếu đọc thành công. */
  errorMessage: string;
  /** Tiêu đề đọc được ở dòng tiêu đề, để admin biết file khác ở đâu. */
  headerLabels: string[];
}

interface IFieldDefinition {
  field: TBankStatementField;
  label: string;
  required: boolean;
  aliases: string[];
}

const FIELD_DEFINITIONS: IFieldDefinition[] = [
  { field: 'details', label: 'Diễn giải / Nội dung', required: true, aliases: ['dien giai', 'noi dung', 'noi dung giao dich', 'details', 'description', 'remark', 'remarks'] },
  { field: 'txnNo', label: 'Số bút toán', required: true, aliases: ['so but toan', 'txn no', 'transaction no', 'ma giao dich', 'so giao dich', 'reference', 'reference no', 'so tham chieu'] },
  { field: 'credit', label: 'Có / Credit', required: true, aliases: ['co', 'credit', 'ghi co', 'so tien ghi co', 'credit amount'] },
  { field: 'debit', label: 'Nợ / Debit', required: false, aliases: ['no', 'debit', 'ghi no', 'so tien ghi no', 'debit amount'] },
  { field: 'requestDate', label: 'Ngày KH thực hiện', required: false, aliases: ['ngay kh thuc hien', 'requesting date', 'ngay thuc hien'] },
  { field: 'date', label: 'Ngày', required: false, aliases: ['ngay', 'date', 'ngay giao dich', 'transaction date', 'ngay hach toan'] }
];

const HEADER_SCAN_LIMIT: number = 40;
const ACCOUNT_LABELS: string[] = ['so tai khoan', 'acc no', 'account no', 'account number'];

const DIACRITIC_GROUPS: [RegExp, string][] = [
  [/[àáạảãâầấậẩẫăằắặẳẵ]/g, 'a'],
  [/[èéẹẻẽêềếệểễ]/g, 'e'],
  [/[ìíịỉĩ]/g, 'i'],
  [/[òóọỏõôồốộổỗơờớợởỡ]/g, 'o'],
  [/[ùúụủũưừứựửữ]/g, 'u'],
  [/[ỳýỵỷỹ]/g, 'y'],
  [/đ/g, 'd']
];

/** Chữ thường, bỏ dấu tiếng Việt, gộp khoảng trắng. */
export function normalizeLabel(value: unknown): string {
  let text: string = String(value === undefined || value === null ? '' : value).toLowerCase();
  DIACRITIC_GROUPS.forEach((group: [RegExp, string]): void => {
    text = text.replace(group[0], group[1]);
  });
  return text.replace(/[:.]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** "Có / Credit" khớp alias "credit" hoặc "co"; so nguyên vế, không so chuỗi con. */
function matchesAlias(cell: unknown, aliases: string[]): boolean {
  const parts: string[] = normalizeLabel(cell)
    .split('/')
    .map((part: string) => part.trim())
    .filter((part: string) => !!part);
  return parts.some((part: string): boolean => aliases.indexOf(part) >= 0);
}

interface IColumnScan {
  columns: Partial<Record<TBankStatementField, number>>;
  /** Có đủ mọi cột bắt buộc (dù có cột bị trùng nghĩa): đây là dòng tiêu đề. */
  isHeader: boolean;
  /** Cột BẮT BUỘC khớp nhiều hơn một ô: không tự đoán. */
  ambiguousRequired: string[];
}

function findColumns(row: unknown[]): IColumnScan {
  const columns: Partial<Record<TBankStatementField, number>> = {};
  const ambiguousRequired: string[] = [];
  let isHeader: boolean = true;

  FIELD_DEFINITIONS.forEach((definition: IFieldDefinition): void => {
    const matches: number[] = [];
    row.forEach((cell: unknown, index: number): void => {
      if (matchesAlias(cell, definition.aliases)) {
        matches.push(index);
      }
    });

    if (definition.required) {
      if (!matches.length) {
        isHeader = false;
      } else if (matches.length > 1) {
        ambiguousRequired.push(definition.label);
      } else {
        columns[definition.field] = matches[0];
      }
      return;
    }

    // Cột phụ (ngày, tiền ra) trùng nghĩa thì lấy cột đầu tiên, không bỏ cả file.
    if (matches.length) {
      columns[definition.field] = matches[0];
    }
  });

  return { columns, isHeader, ambiguousRequired };
}

/** Nhận số hoặc chuỗi "1.000.000", "1,000,000", "1 000 000". Không đọc được thì 0. */
export function parseAmount(value: unknown): number {
  if (typeof value === 'number') {
    return isFinite(value) ? value : 0;
  }

  const text: string = String(value === undefined || value === null ? '' : value).trim();
  if (!text) {
    return 0;
  }

  // VND không có tiền lẻ. Bỏ phần thập phân 1–2 chữ số ở cuối ("300,000.00", "300.000,5"),
  // rồi bỏ mọi dấu phân cách hàng nghìn. Nhóm 3 chữ số ở cuối luôn là hàng nghìn ("1.000").
  const integerPart: string = text.replace(/[.,]\d{1,2}$/, '');
  const digits: string = integerPart.replace(/[\s.,]/g, '').replace(/[^\d-]/g, '');
  const amount: number = Number(digits);
  return digits && isFinite(amount) ? amount : 0;
}

/** Nhận "dd/MM/yyyy", "dd/MM/yyyy HH:mm[:ss]" hoặc số ngày kiểu Excel. */
export function parseStatementDate(value: unknown): Date | undefined {
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? undefined : value;
  }

  if (typeof value === 'number' && value > 20000 && value < 80000) {
    const excelEpoch: number = Date.UTC(1899, 11, 30);
    const utc: Date = new Date(excelEpoch + Math.round(value * 86400000));
    return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate(), utc.getUTCHours(), utc.getUTCMinutes(), utc.getUTCSeconds());
  }

  const match: RegExpMatchArray | null = String(value === undefined || value === null ? '' : value)
    .trim()
    .match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (!match) {
    return undefined;
  }

  const date: Date = new Date(
    Number(match[3]),
    Number(match[2]) - 1,
    Number(match[1]),
    Number(match[4] || 0),
    Number(match[5] || 0),
    Number(match[6] || 0)
  );
  return isNaN(date.getTime()) ? undefined : date;
}

function cellText(value: unknown): string {
  return String(value === undefined || value === null ? '' : value).trim();
}

/** Ô có nhãn "Số tài khoản / Acc No" ở phần đầu file; giá trị là ô có dữ liệu đầu tiên bên phải. */
function findAccountNumber(rows: unknown[][], headerIndex: number): string {
  for (let rowIndex: number = 0; rowIndex < headerIndex; rowIndex += 1) {
    const row: unknown[] = rows[rowIndex] || [];
    for (let cellIndex: number = 0; cellIndex < row.length; cellIndex += 1) {
      const label: string = normalizeLabel(row[cellIndex]);
      if (label && ACCOUNT_LABELS.some((accountLabel: string): boolean => label.indexOf(accountLabel) >= 0)) {
        for (let valueIndex: number = cellIndex + 1; valueIndex < row.length; valueIndex += 1) {
          const digits: string = cellText(row[valueIndex]).replace(/\D/g, '');
          if (digits.length >= 6) {
            return digits;
          }
        }
      }
    }
  }

  return '';
}

function emptyResult(errorMessage: string, headerLabels: string[] = []): IBankStatementParseResult {
  return { accountNumber: '', transactions: [], duplicateCount: 0, errorMessage, headerLabels };
}

export function parseBankStatementRows(rows: unknown[][]): IBankStatementParseResult {
  let headerIndex: number = -1;
  let columns: Partial<Record<TBankStatementField, number>> = {};
  let bestPartial: { columns: Partial<Record<TBankStatementField, number>>; labels: string[] } | undefined;

  for (let index: number = 0; index < Math.min(rows.length, HEADER_SCAN_LIMIT); index += 1) {
    const row: unknown[] = rows[index] || [];
    const found: IColumnScan = findColumns(row);

    if (found.isHeader && found.ambiguousRequired.length) {
      return emptyResult(
        'File có nhiều cột cùng mang nghĩa: ' + found.ambiguousRequired.join(', ') + '. Không tự đoán được cột nào đúng.',
        row.map(cellText).filter((label: string) => !!label)
      );
    }

    if (found.isHeader) {
      headerIndex = index;
      columns = found.columns;
      break;
    }

    const foundCount: number = Object.keys(found.columns).length;
    if (foundCount && (!bestPartial || foundCount > Object.keys(bestPartial.columns).length)) {
      bestPartial = { columns: found.columns, labels: row.map(cellText).filter((label: string) => !!label) };
    }
  }

  if (headerIndex < 0) {
    const missing: string[] = FIELD_DEFINITIONS.filter(
      (definition: IFieldDefinition) => definition.required && (!bestPartial || bestPartial.columns[definition.field] === undefined)
    ).map((definition: IFieldDefinition) => definition.label);
    return emptyResult(
      'Không tìm thấy cột ' + missing.join(', ') + ' trong file. Đây có phải file sao kê tài khoản không?',
      bestPartial ? bestPartial.labels : []
    );
  }

  const headerLabels: string[] = (rows[headerIndex] || []).map(cellText).filter((label: string) => !!label);
  const seen: Record<string, boolean> = {};
  const transactions: IBankTransaction[] = [];
  let duplicateCount: number = 0;

  for (let index: number = headerIndex + 1; index < rows.length; index += 1) {
    const row: unknown[] = rows[index] || [];
    const txnNo: string = cellText(row[columns.txnNo as number]);

    // Dòng tổng, dòng trống hoặc tiêu đề lặp lại khi file ghép từ nhiều lần xuất.
    if (!txnNo || matchesAlias(txnNo, FIELD_DEFINITIONS[1].aliases)) {
      continue;
    }

    const credit: number = parseAmount(row[columns.credit as number]);
    if (credit <= 0) {
      continue;
    }

    if (seen[txnNo]) {
      duplicateCount += 1;
      continue;
    }
    seen[txnNo] = true;

    const rawDate: unknown =
      columns.requestDate !== undefined && cellText(row[columns.requestDate])
        ? row[columns.requestDate]
        : columns.date !== undefined
          ? row[columns.date]
          : '';

    transactions.push({
      txnNo,
      details: cellText(row[columns.details as number]),
      credit,
      date: parseStatementDate(rawDate),
      dateText: cellText(rawDate)
    });
  }

  return {
    accountNumber: findAccountNumber(rows, headerIndex),
    transactions,
    duplicateCount,
    errorMessage: transactions.length ? '' : 'File không có giao dịch tiền vào nào.',
    headerLabels
  };
}

/** Đọc file trên máy admin; dữ liệu không được gửi đi đâu. */
export async function readBankStatementFile(file: File): Promise<IBankStatementParseResult> {
  const buffer: ArrayBuffer = await new Promise<ArrayBuffer>((resolve, reject): void => {
    const reader: FileReader = new FileReader();
    reader.onload = (): void => resolve(reader.result as ArrayBuffer);
    reader.onerror = (): void => reject(new Error('Không đọc được file.'));
    reader.readAsArrayBuffer(file);
  });

  const XLSX = await import(/* webpackChunkName: 'xlsx-export' */ 'xlsx');
  let rows: unknown[][];
  try {
    const workbook = XLSX.read(new Uint8Array(buffer), { type: 'array' });
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    rows = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, { header: 1, defval: '', raw: true });
  } catch {
    return emptyResult('Không đọc được file. Hãy dùng file Excel (.xls, .xlsx) tải từ Internet Banking.');
  }

  return parseBankStatementRows(rows);
}
