import { HANDOVER_STATUS } from '../constants/orderStatus';
import type { IOrderDetail, IOrderItem } from '../types';
import { formatDate } from '../utils/format';
import { isOrderWithinDateRange } from './transactionExportUtils';

export interface IPurchasedItemRow {
  key: string;
  order: IOrderDetail;
  orderCode: string;
  purchaseDate: string;
  buyerName: string;
  buyerEmail: string;
  assetCode: string;
  assetName: string;
  legalEntity: string;
  site: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  paymentStatus: string;
  handoverStatus: string;
}

export interface IPurchasedItemFilters {
  search: string;
  paymentStatus: string;
  handoverStatus: string;
  fromDate?: Date;
  toDate?: Date;
}

export type TPurchasedItemSortKey =
  | 'purchaseDate'
  | 'assetCode'
  | 'assetName'
  | 'buyerName'
  | 'orderCode'
  | 'quantity'
  | 'amount';

export interface IPurchasedItemSort {
  columnKey: TPurchasedItemSortKey;
  direction: 'asc' | 'desc';
}

export interface IPurchasedItemSummary {
  lineCount: number;
  totalQuantity: number;
  totalAmount: number;
  pendingHandoverQuantity: number;
}

export interface IPurchasedItemExportRow {
  'Ngày mua': string;
  'Mã đơn hàng': string;
  'Người mua': string;
  Email: string;
  'Mã tài sản': string;
  'Tên tài sản': string;
  'Pháp nhân': string;
  'Đơn vị': string;
  'Số lượng': number;
  'Đơn giá': number;
  'Thành tiền': number;
  'Trạng thái thanh toán': string;
  'Trạng thái bàn giao': string;
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase();
}

function getTime(value: string): number {
  const time: number = new Date(value).getTime();
  return isNaN(time) ? 0 : time;
}

/** Tách mỗi đơn thành từng dòng sản phẩm, mới nhất trước. */
export function buildPurchasedItemRows(orders: IOrderDetail[]): IPurchasedItemRow[] {
  const rows: IPurchasedItemRow[] = [];

  orders.forEach((order: IOrderDetail): void => {
    order.items.forEach((item: IOrderItem, index: number): void => {
      rows.push({
        key: order.orderId + '|' + (item.id || item.assetCode) + '|' + String(index),
        order: order,
        orderCode: order.orderCode,
        purchaseDate: order.purchaseDate,
        buyerName: order.buyerName,
        buyerEmail: order.buyerEmail || '',
        assetCode: item.assetCode,
        assetName: item.assetName,
        legalEntity: item.legalEntity,
        site: item.site,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        amount: item.amount,
        paymentStatus: order.paymentStatus,
        handoverStatus: order.handoverStatus
      });
    });
  });

  return sortPurchasedItemRows(rows, { columnKey: 'purchaseDate', direction: 'desc' });
}

export function filterPurchasedItemRows(rows: IPurchasedItemRow[], filters: IPurchasedItemFilters): IPurchasedItemRow[] {
  const keyword: string = normalizeText(filters.search);

  return rows.filter((row: IPurchasedItemRow): boolean => {
    const matchesKeyword: boolean =
      !keyword ||
      [row.assetCode, row.assetName, row.orderCode, row.buyerName, row.buyerEmail].some(
        (value: string): boolean => normalizeText(value || '').indexOf(keyword) >= 0
      );

    return (
      matchesKeyword &&
      (!filters.paymentStatus || row.paymentStatus === filters.paymentStatus) &&
      (!filters.handoverStatus || row.handoverStatus === filters.handoverStatus) &&
      isOrderWithinDateRange(row.order, filters.fromDate, filters.toDate)
    );
  });
}

function compareRows(a: IPurchasedItemRow, b: IPurchasedItemRow, columnKey: TPurchasedItemSortKey): number {
  switch (columnKey) {
    case 'purchaseDate':
      return getTime(a.purchaseDate) - getTime(b.purchaseDate);
    case 'quantity':
      return a.quantity - b.quantity;
    case 'amount':
      return a.amount - b.amount;
    default:
      return (a[columnKey] || '').localeCompare(b[columnKey] || '', 'vi');
  }
}

export function sortPurchasedItemRows(rows: IPurchasedItemRow[], sort: IPurchasedItemSort): IPurchasedItemRow[] {
  const factor: number = sort.direction === 'asc' ? 1 : -1;

  return rows
    .map((row: IPurchasedItemRow, index: number) => ({ row: row, index: index }))
    .sort((a, b): number => compareRows(a.row, b.row, sort.columnKey) * factor || a.index - b.index)
    .map((entry): IPurchasedItemRow => entry.row);
}

export function summarizePurchasedItems(rows: IPurchasedItemRow[]): IPurchasedItemSummary {
  const summary: IPurchasedItemSummary = { lineCount: rows.length, totalQuantity: 0, totalAmount: 0, pendingHandoverQuantity: 0 };

  rows.forEach((row: IPurchasedItemRow): void => {
    summary.totalQuantity += row.quantity;
    summary.totalAmount += row.amount;
    if (row.handoverStatus !== HANDOVER_STATUS.done) {
      summary.pendingHandoverQuantity += row.quantity;
    }
  });

  return summary;
}

export function buildPurchasedItemExportRows(rows: IPurchasedItemRow[]): IPurchasedItemExportRow[] {
  return rows.map(
    (row: IPurchasedItemRow): IPurchasedItemExportRow => ({
      'Ngày mua': formatDate(row.purchaseDate),
      'Mã đơn hàng': row.orderCode,
      'Người mua': row.buyerName,
      Email: row.buyerEmail,
      'Mã tài sản': row.assetCode,
      'Tên tài sản': row.assetName,
      'Pháp nhân': row.legalEntity,
      'Đơn vị': row.site,
      'Số lượng': row.quantity,
      'Đơn giá': row.unitPrice,
      'Thành tiền': row.amount,
      'Trạng thái thanh toán': row.paymentStatus,
      'Trạng thái bàn giao': row.handoverStatus
    })
  );
}
