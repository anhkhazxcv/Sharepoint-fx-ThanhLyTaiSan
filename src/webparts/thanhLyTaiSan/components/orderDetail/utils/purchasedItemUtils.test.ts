import type { IOrderDetail, IOrderItem, TProcessStep } from '../types';
import {
  buildPurchasedItemExportRows,
  buildPurchasedItemRows,
  filterPurchasedItemRows,
  sortPurchasedItemRows,
  summarizePurchasedItems,
  type IPurchasedItemFilters,
  type IPurchasedItemRow
} from './purchasedItemUtils';

function createItem(overrides: Partial<IOrderItem> = {}): IOrderItem {
  return {
    id: 'item-1',
    assetId: 'asset-1',
    assetCode: 'TS001',
    assetName: 'Laptop Dell',
    condition: 'Cũ',
    site: 'HN',
    legalEntity: 'MAG',
    quantity: 1,
    unitPrice: 3000000,
    amount: 3000000,
    imageUrl: '',
    barcode: '',
    ...overrides
  };
}

function createOrder(overrides: Partial<IOrderDetail> = {}): IOrderDetail {
  return {
    orderId: '100000000001',
    orderCode: '100000000001',
    buyerName: 'Nguyễn Văn A',
    buyerEmail: 'a@example.com',
    purchaseDate: '2026-12-01T09:00:00',
    totalAmount: 3000000,
    currentStep: 'Thanh toán' as TProcessStep,
    paymentStatus: 'Chờ xác nhận',
    handoverStatus: 'Chưa bàn giao',
    items: [createItem()],
    ...overrides
  };
}

const NO_FILTER: IPurchasedItemFilters = { search: '', paymentStatus: '', handoverStatus: '' };

function buildSampleRows(): IPurchasedItemRow[] {
  return buildPurchasedItemRows([
    createOrder({
      items: [
        createItem(),
        createItem({ id: 'item-2', assetCode: 'TS002', assetName: 'Màn hình', quantity: 3, unitPrice: 500000, amount: 1500000 })
      ]
    }),
    createOrder({
      orderId: '100000000002',
      orderCode: '100000000002',
      buyerName: 'Trần Thị B',
      buyerEmail: 'b@example.com',
      purchaseDate: '2026-12-05T09:00:00',
      paymentStatus: 'Đã thanh toán',
      handoverStatus: 'Đã bàn giao',
      items: [createItem({ quantity: 2, amount: 6000000 })]
    })
  ]);
}

describe('purchasedItemUtils', () => {
  it('splits every order into one row per item, newest first', () => {
    const rows: IPurchasedItemRow[] = buildSampleRows();

    expect(rows).toHaveLength(3);
    expect(rows[0].orderCode).toBe('100000000002');
    expect(rows[0].buyerName).toBe('Trần Thị B');
    expect(rows[0].paymentStatus).toBe('Đã thanh toán');
    expect(rows.map((row: IPurchasedItemRow) => row.key).filter((key: string, i: number, all: string[]) => all.indexOf(key) === i)).toHaveLength(3);
  });

  it('keeps rows unique when an order repeats the same item id', () => {
    const rows: IPurchasedItemRow[] = buildPurchasedItemRows([createOrder({ items: [createItem(), createItem()] })]);

    expect(rows[0].key).not.toBe(rows[1].key);
  });

  it('searches asset code, asset name, order code, buyer name and email, ignoring case', () => {
    const rows: IPurchasedItemRow[] = buildSampleRows();

    expect(filterPurchasedItemRows(rows, { ...NO_FILTER, search: 'ts002' })).toHaveLength(1);
    expect(filterPurchasedItemRows(rows, { ...NO_FILTER, search: 'màn' })).toHaveLength(1);
    expect(filterPurchasedItemRows(rows, { ...NO_FILTER, search: '000000002' })).toHaveLength(1);
    expect(filterPurchasedItemRows(rows, { ...NO_FILTER, search: 'trần' })).toHaveLength(1);
    expect(filterPurchasedItemRows(rows, { ...NO_FILTER, search: 'A@EXAMPLE' })).toHaveLength(2);
  });

  it('filters by payment status, handover status and purchase date range', () => {
    const rows: IPurchasedItemRow[] = buildSampleRows();

    expect(filterPurchasedItemRows(rows, { ...NO_FILTER, paymentStatus: 'Chờ xác nhận' })).toHaveLength(2);
    expect(filterPurchasedItemRows(rows, { ...NO_FILTER, handoverStatus: 'Đã bàn giao' })).toHaveLength(1);
    expect(
      filterPurchasedItemRows(rows, { ...NO_FILTER, fromDate: new Date('2026-12-05'), toDate: new Date('2026-12-05') })
    ).toHaveLength(1);
  });

  it('sorts by numeric and text columns in both directions', () => {
    const rows: IPurchasedItemRow[] = buildSampleRows();

    expect(sortPurchasedItemRows(rows, { columnKey: 'quantity', direction: 'desc' })[0].quantity).toBe(3);
    expect(sortPurchasedItemRows(rows, { columnKey: 'amount', direction: 'asc' })[0].amount).toBe(1500000);
    expect(sortPurchasedItemRows(rows, { columnKey: 'assetCode', direction: 'desc' })[0].assetCode).toBe('TS002');
  });

  it('sums quantity, amount and the quantity still waiting for handover', () => {
    expect(summarizePurchasedItems(buildSampleRows())).toEqual({
      lineCount: 3,
      totalQuantity: 6,
      totalAmount: 10500000,
      pendingHandoverQuantity: 4
    });
  });

  it('builds Excel rows with Vietnamese headers', () => {
    const exportRows = buildPurchasedItemExportRows(buildSampleRows());

    expect(exportRows).toHaveLength(3);
    expect(exportRows[0]['Mã tài sản']).toBe('TS001');
    expect(exportRows[0]['Số lượng']).toBe(2);
    expect(exportRows[0]['Trạng thái bàn giao']).toBe('Đã bàn giao');
  });
});
