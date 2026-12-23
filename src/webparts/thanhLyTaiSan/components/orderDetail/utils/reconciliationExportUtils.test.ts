import type { IBankTransaction } from '../../services/bankStatementParser';
import type { IOrderDetail, IOrderItem, TProcessStep } from '../types';
import { reconcileTransactions, type IReconcileEntry, type IReconcileResult } from './paymentReconciliationUtils';
import {
  buildReconciliationExportSheets,
  collectEmails,
  type IExportSheet,
  type IReconciliationExportOptions
} from './reconciliationExportUtils';

const ACCOUNT: string = '1111';

function createItem(amount: number): IOrderItem {
  return {
    id: 'i1',
    assetId: 'a1',
    assetCode: 'TS001',
    assetName: 'Tài sản',
    condition: '',
    site: '',
    legalEntity: 'MAG',
    quantity: 1,
    unitPrice: amount,
    amount,
    imageUrl: '',
    barcode: '',
    bankAccountNumber: ACCOUNT
  };
}

function createOrder(code: string, amount: number, email: string): IOrderDetail {
  return {
    orderId: code,
    orderCode: code,
    buyerName: 'Người mua ' + code.slice(-1),
    buyerEmail: email,
    purchaseDate: '2026-06-23T09:00:00',
    totalAmount: amount,
    currentStep: 'Thanh toán' as TProcessStep,
    paymentStatus: 'Chờ xác nhận',
    handoverStatus: 'Chưa bàn giao',
    items: [createItem(amount)]
  };
}

function txn(txnNo: string, details: string, credit: number): IBankTransaction {
  return { txnNo, details, credit, date: new Date(2026, 5, 23, 10, 0, 0), dateText: '23/06/2026 10:00:00' };
}

function sheet(sheets: IExportSheet[], name: string): IExportSheet {
  return sheets.filter((item: IExportSheet) => item.name === name)[0];
}

describe('buildReconciliationExportSheets', () => {
  const matched: IOrderDetail = createOrder('800000000001', 300000, 'a@example.com');
  const underpaid: IOrderDetail = createOrder('800000000002', 500000, 'b@example.com');
  const pickable: IOrderDetail = createOrder('800000000003', 200000, 'c@example.com');
  const unpaid: IOrderDetail = createOrder('800000000004', 100000, 'd@example.com');
  const result: IReconcileResult = reconcileTransactions(
    [
      txn('FT1', 'muathanhly 800000000001', 300000),
      txn('FT2', 'muathanhly 800000000002', 400000),
      txn('FT3', 'chuyen tien mua tai san', 200000),
      txn('FT4', 'luong thang 6', 999000)
    ],
    [matched, underpaid, pickable, unpaid],
    { accountNumber: ACCOUNT, paymentRefs: {} }
  );
  const needsSelectionKey: string = result.entries.filter((entry: IReconcileEntry) => entry.group === 'needsSelection')[0].key;
  const options: IReconciliationExportOptions = {
    accountNumber: ACCOUNT,
    assignments: { [needsSelectionKey]: pickable.orderId },
    selectedKeys: { [needsSelectionKey]: true }
  };
  const sheets: IExportSheet[] = buildReconciliationExportSheets(result, options);

  it('creates a summary, one sheet per tab, the unpaid list and an all-rows sheet', () => {
    expect(sheets.map((item: IExportSheet) => item.name)).toEqual([
      'Tổng hợp',
      'Khớp',
      'Lệch tiền',
      'Cần chọn đơn',
      'Đã xử lý',
      'Không liên quan',
      'Đơn chưa thấy tiền',
      'Tất cả giao dịch'
    ]);
    expect(sheet(sheets, 'Tất cả giao dịch').rows).toHaveLength(4);
    expect(sheet(sheets, 'Tổng hợp').rows[0]).toEqual({ Nhóm: 'Khớp', 'Số dòng': 1, 'Số tiền': 300000 });
  });

  it('keeps amounts numeric and shows the shortfall for underpaid orders', () => {
    const row = sheet(sheets, 'Lệch tiền').rows[0];
    expect(row['Mã đơn hàng']).toBe('800000000002');
    expect(row['Tiền nhận']).toBe(400000);
    expect(row['Phải trả']).toBe(500000);
    expect(row['Chênh lệch (nhận - phải trả)']).toBe(-100000);
    expect(row.Email).toBe('b@example.com');
  });

  it('fills the order the admin picked for a transaction without a code', () => {
    const row = sheet(sheets, 'Cần chọn đơn').rows[0];
    expect(row['Mã đơn hàng']).toBe('800000000003');
    expect(row['Đang chọn xác nhận']).toBe('Có');
    expect(String(row['Đơn gợi ý'])).toContain('800000000003');
  });

  it('lists unpaid orders with the transfer content to send as a reminder', () => {
    const row = sheet(sheets, 'Đơn chưa thấy tiền').rows.filter((item) => item['Mã đơn hàng'] === '800000000004')[0];
    expect(row['Nội dung chuyển khoản cần ghi']).toBe('muathanhly 800000000004');
    expect(row['Phải trả vào tài khoản này']).toBe(100000);
  });
});

describe('collectEmails', () => {
  it('joins distinct emails for Outlook and skips missing ones', () => {
    const first: IOrderDetail = createOrder('800000000001', 1, 'A@example.com');
    const duplicate: IOrderDetail = createOrder('800000000002', 1, 'a@example.com');
    const noEmail: IOrderDetail = { ...createOrder('800000000003', 1, ''), buyerEmail: undefined };
    const second: IOrderDetail = createOrder('800000000004', 1, 'b@example.com');
    expect(collectEmails([first, duplicate, noEmail, undefined, second])).toBe('A@example.com; b@example.com');
  });
});
