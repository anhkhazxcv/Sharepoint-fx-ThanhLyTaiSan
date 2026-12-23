import type { IBankTransaction } from '../../services/bankStatementParser';
import { formatDate } from '../../utils/format';
import { buildTransferContent } from '../../workspace/orderMappers';
import type { IOrderDetail } from '../types';
import { getExpectedAmount, type IReconcileEntry, type IReconcileResult, type TReconcileGroup } from './paymentReconciliationUtils';

export type TExportCell = string | number;
export type TExportRow = Record<string, TExportCell>;

export interface IExportSheet {
  name: string;
  rows: TExportRow[];
}

export interface IReconciliationExportOptions {
  accountNumber: string;
  /** Đơn admin đã chọn cho giao dịch ở tab "Cần chọn đơn": entry.key → orderId. */
  assignments: Record<string, string>;
  /** Dòng đang được tick xác nhận. */
  selectedKeys: Record<string, boolean>;
}

export const RECONCILE_GROUP_LABELS: Record<TReconcileGroup, string> = {
  matched: 'Khớp',
  mismatch: 'Lệch tiền',
  needsSelection: 'Cần chọn đơn',
  processed: 'Đã xử lý',
  unrelated: 'Không liên quan'
};

const GROUP_ORDER: TReconcileGroup[] = ['matched', 'mismatch', 'needsSelection', 'processed', 'unrelated'];
export const UNPAID_SHEET_NAME: string = 'Đơn chưa thấy tiền';
export const ALL_ROWS_SHEET_NAME: string = 'Tất cả giao dịch';

function joinTransactions(transactions: IBankTransaction[], pick: (transaction: IBankTransaction) => string): string {
  return transactions.map(pick).join(' | ');
}

function getAssignedOrder(entry: IReconcileEntry, options: IReconciliationExportOptions): IOrderDetail | undefined {
  if (entry.order) {
    return entry.order;
  }
  const orderId: string | undefined = options.assignments[entry.key];
  return entry.candidates.filter((candidate: IOrderDetail) => candidate.orderId === orderId)[0];
}

function describeCandidate(candidate: IOrderDetail, suggestedOrderId: string | undefined): string {
  return (
    (candidate.orderId === suggestedOrderId ? '★ ' : '') +
    candidate.orderCode +
    ' - ' +
    candidate.buyerName +
    (candidate.buyerEmail ? ' (' + candidate.buyerEmail + ')' : '')
  );
}

/** Một dòng Excel cho một dòng kết quả đối soát. Tiền để dạng số để Excel cộng được. */
export function buildEntryExportRow(entry: IReconcileEntry, options: IReconciliationExportOptions): TExportRow {
  const order: IOrderDetail | undefined = getAssignedOrder(entry, options);
  const expected: number | string = order ? (entry.order ? entry.expectedAmount : getExpectedAmount(order, options.accountNumber)) : '';

  return {
    Nhóm: RECONCILE_GROUP_LABELS[entry.group],
    'Ngày giao dịch': joinTransactions(entry.transactions, (transaction: IBankTransaction) => transaction.dateText),
    'Số bút toán': joinTransactions(entry.transactions, (transaction: IBankTransaction) => transaction.txnNo),
    'Nội dung chuyển khoản': joinTransactions(entry.transactions, (transaction: IBankTransaction) => transaction.details),
    'Tiền nhận': entry.receivedAmount,
    'Mã đơn hàng': order ? order.orderCode : '',
    'Người mua': order ? order.buyerName : '',
    Email: order ? order.buyerEmail || '' : '',
    'Ngày đặt': order ? formatDate(order.purchaseDate) : '',
    'Phải trả': expected,
    'Chênh lệch (nhận - phải trả)': typeof expected === 'number' ? entry.receivedAmount - expected : '',
    'Trạng thái thanh toán': order ? order.paymentStatus : '',
    'Đang chọn xác nhận': options.selectedKeys[entry.key] ? 'Có' : '',
    'Đơn gợi ý': entry.order
      ? ''
      : entry.candidates.map((candidate: IOrderDetail) => describeCandidate(candidate, entry.suggestedOrderId)).join('; '),
    'Ghi chú': entry.note
  };
}

export function buildUnpaidExportRow(order: IOrderDetail, accountNumber: string): TExportRow {
  return {
    'Mã đơn hàng': order.orderCode,
    'Người mua': order.buyerName,
    Email: order.buyerEmail || '',
    'Ngày đặt': formatDate(order.purchaseDate),
    'Phải trả vào tài khoản này': getExpectedAmount(order, accountNumber),
    'Tổng tiền đơn': order.totalAmount,
    'Nội dung chuyển khoản cần ghi': buildTransferContent(order.orderId)
  };
}

/**
 * Sheet đầu là tổng hợp, sau đó mỗi tab một sheet (cùng tên tab trên màn hình), cuối cùng là sheet "Tất cả giao dịch"
 * để lọc tự do. Sheet trống vẫn được tạo để người nhận file biết nhóm đó không có dòng nào.
 */
export function buildReconciliationExportSheets(result: IReconcileResult, options: IReconciliationExportOptions): IExportSheet[] {
  const rowsByGroup: Record<string, TExportRow[]> = {};
  const amountByGroup: Record<string, number> = {};
  GROUP_ORDER.forEach((group: TReconcileGroup): void => {
    rowsByGroup[group] = [];
    amountByGroup[group] = 0;
  });

  const allRows: TExportRow[] = [];
  result.entries.forEach((entry: IReconcileEntry): void => {
    const row: TExportRow = buildEntryExportRow(entry, options);
    rowsByGroup[entry.group].push(row);
    amountByGroup[entry.group] += entry.receivedAmount;
    allRows.push(row);
  });

  const unpaidRows: TExportRow[] = result.unpaidWithoutTransfer.map((order: IOrderDetail) =>
    buildUnpaidExportRow(order, options.accountNumber)
  );
  const unpaidAmount: number = unpaidRows.reduce(
    (sum: number, row: TExportRow): number => sum + (row['Phải trả vào tài khoản này'] as number),
    0
  );

  const summaryRows: TExportRow[] = GROUP_ORDER.map(
    (group: TReconcileGroup): TExportRow => ({
      Nhóm: RECONCILE_GROUP_LABELS[group],
      'Số dòng': rowsByGroup[group].length,
      'Số tiền': amountByGroup[group]
    })
  );
  summaryRows.push({ Nhóm: UNPAID_SHEET_NAME, 'Số dòng': unpaidRows.length, 'Số tiền': unpaidAmount });

  const sheets: IExportSheet[] = [{ name: 'Tổng hợp', rows: summaryRows }];
  GROUP_ORDER.forEach((group: TReconcileGroup): void => {
    sheets.push({ name: RECONCILE_GROUP_LABELS[group], rows: rowsByGroup[group] });
  });
  sheets.push({ name: UNPAID_SHEET_NAME, rows: unpaidRows });
  sheets.push({ name: ALL_ROWS_SHEET_NAME, rows: allRows });
  return sheets;
}

/** Email không trùng, nối bằng "; " để dán thẳng vào ô To/Bcc của Outlook. */
export function collectEmails(orders: (IOrderDetail | undefined)[]): string {
  const seen: Record<string, boolean> = {};
  const emails: string[] = [];
  orders.forEach((order: IOrderDetail | undefined): void => {
    const email: string = order && order.buyerEmail ? order.buyerEmail.trim() : '';
    const key: string = email.toLowerCase();
    if (email && !seen[key]) {
      seen[key] = true;
      emails.push(email);
    }
  });
  return emails.join('; ');
}
