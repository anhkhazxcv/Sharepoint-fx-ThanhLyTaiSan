import type { IOrderDetail } from '../types';
import type { IBankTransaction } from './bankStatementParser';
import type { IReconcileEntry, IReconcileResult, TReconcileGroup } from './paymentReconciliationUtils';

export type TReconcileTab = TReconcileGroup | 'unpaid';

export const RECONCILE_TABS: { key: TReconcileTab; label: string }[] = [
  { key: 'matched', label: 'Khớp' },
  { key: 'mismatch', label: 'Lệch tiền' },
  { key: 'needsSelection', label: 'Cần chọn đơn' },
  { key: 'processed', label: 'Đã xử lý' },
  { key: 'unrelated', label: 'Không liên quan' },
  { key: 'unpaid', label: 'Đơn chưa thấy tiền' }
];

/** Một giao dịch admin đã chọn, kèm đơn sẽ được xác nhận. */
export interface ISelectedReconcileItem {
  entry: IReconcileEntry;
  order: IOrderDetail;
}

/** Khóa: mã dòng giao dịch. Giá trị: mã đơn admin gán tay. */
export type TReconcileAssignments = Record<string, string>;

export function joinTransactionRefs(transactions: IBankTransaction[]): string {
  return transactions.map((transaction: IBankTransaction) => transaction.txnNo).join(', ');
}

export function getAssignedOrder(entry: IReconcileEntry, assignments: TReconcileAssignments): IOrderDetail | undefined {
  const orderId: string | undefined = assignments[entry.key];
  return entry.candidates.filter((candidate: IOrderDetail) => candidate.orderId === orderId)[0];
}

export function groupReconcileEntries(result: IReconcileResult | undefined): Record<string, IReconcileEntry[]> {
  const groups: Record<string, IReconcileEntry[]> = {};
  RECONCILE_TABS.forEach((tab: { key: TReconcileTab }): void => {
    groups[tab.key] = [];
  });
  if (result) {
    result.entries.forEach((entry: IReconcileEntry): void => {
      groups[entry.group].push(entry);
    });
  }
  return groups;
}

/** Đơn đang được chọn ở dòng khác (khớp sẵn hoặc gán tay): không cho gán thêm lần nữa. */
export function getTakenOrderIds(
  result: IReconcileResult | undefined,
  assignments: TReconcileAssignments
): Record<string, string> {
  const taken: Record<string, string> = {};
  if (result) {
    result.entries.forEach((entry: IReconcileEntry): void => {
      if (entry.order && entry.group !== 'processed' && entry.group !== 'needsSelection') {
        taken[entry.order.orderId] = entry.key;
      }
    });
  }
  Object.keys(assignments).forEach((key: string): void => {
    if (assignments[key]) {
      taken[assignments[key]] = key;
    }
  });
  return taken;
}

export function getSelectedReconcileItems(
  result: IReconcileResult | undefined,
  assignments: TReconcileAssignments,
  selectedKeys: Record<string, boolean>
): ISelectedReconcileItem[] {
  if (!result) {
    return [];
  }
  const items: ISelectedReconcileItem[] = [];
  result.entries.forEach((entry: IReconcileEntry): void => {
    if (!selectedKeys[entry.key]) {
      return;
    }
    if (entry.group === 'needsSelection') {
      const order: IOrderDetail | undefined = getAssignedOrder(entry, assignments);
      if (order) {
        items.push({ entry, order });
      }
    } else if (entry.canConfirm && entry.order) {
      items.push({ entry, order: entry.order });
    }
  });
  return items;
}

/** Đơn của từng dòng trong một tab: đơn khớp sẵn, hoặc đơn admin đã chọn ở tab "Cần chọn đơn". */
export function getTabOrders(
  tab: TReconcileTab,
  result: IReconcileResult,
  entries: IReconcileEntry[],
  assignments: TReconcileAssignments
): IOrderDetail[] {
  if (tab === 'unpaid') {
    return result.unpaidWithoutTransfer;
  }
  const orders: IOrderDetail[] = [];
  entries.forEach((entry: IReconcileEntry): void => {
    const order: IOrderDetail | undefined = entry.order || getAssignedOrder(entry, assignments);
    if (order && orders.indexOf(order) < 0) {
      orders.push(order);
    }
  });
  return orders;
}
