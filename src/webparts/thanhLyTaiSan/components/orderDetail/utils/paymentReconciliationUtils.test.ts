import type { IBankTransaction } from '../../services/bankStatementParser';
import type { IOrderDetail, IOrderItem, TProcessStep } from '../types';
import { findOrderCodesInDetails, reconcileTransactions, type IReconcileEntry } from './paymentReconciliationUtils';

const ACCOUNT_A: string = '1111';
const ACCOUNT_B: string = '2222';

function createItem(overrides: Partial<IOrderItem> = {}): IOrderItem {
  return {
    id: 'i1',
    assetId: 'a1',
    assetCode: 'TS001',
    assetName: 'Tài sản',
    condition: '',
    site: '',
    legalEntity: 'MAG',
    quantity: 1,
    unitPrice: 300000,
    amount: 300000,
    imageUrl: '',
    barcode: '',
    bankAccountNumber: ACCOUNT_A,
    ...overrides
  };
}

function createOrder(code: string, overrides: Partial<IOrderDetail> = {}): IOrderDetail {
  return {
    orderId: code,
    orderCode: code,
    buyerName: 'Người mua ' + code,
    buyerEmail: 'user' + code.slice(-2) + '@example.com',
    purchaseDate: '2026-06-23T09:00:00',
    totalAmount: 300000,
    currentStep: 'Thanh toán' as TProcessStep,
    paymentStatus: 'Chờ xác nhận',
    handoverStatus: 'Chưa bàn giao',
    items: [createItem()],
    ...overrides
  };
}

function txn(txnNo: string, details: string, credit: number, day: number = 23): IBankTransaction {
  return { txnNo, details, credit, date: new Date(2026, 5, day, 10, 0, 0), dateText: '' };
}

function byKey(entries: IReconcileEntry[], txnNo: string): IReconcileEntry {
  return entries.filter((entry: IReconcileEntry) => entry.transactions.some((t: IBankTransaction) => t.txnNo === txnNo))[0];
}

describe('findOrderCodesInDetails', () => {
  const known: Record<string, boolean> = { '800000000001': true, '800000000002': true };

  it('reads the code after the transfer keyword, ignoring spaces the bank inserts', () => {
    expect(findOrderCodesInDetails('muathanhly 80000000000 1', known)).toEqual(['800000000001']);
    expect(findOrderCodesInDetails('QR - MUATHANHLY 800000000002', known)).toEqual(['800000000002']);
  });

  it('accepts only codes that exist, so bank numbers in the text are ignored', () => {
    expect(findOrderCodesInDetails('134113360856-0383467743-userexamplecom 800000000001', known)).toEqual(['800000000001']);
    expect(findOrderCodesInDetails('134113360856 chuyen tien', known)).toEqual([]);
  });

  it('returns every distinct code when the text contains several', () => {
    expect(findOrderCodesInDetails('800000000001 va 800000000002', known)).toEqual(['800000000001', '800000000002']);
  });
});

describe('reconcileTransactions', () => {
  const options = { accountNumber: ACCOUNT_A, paymentRefs: {} as Record<string, string> };

  it('pre-selects an exact match and flags under- and over-payments', () => {
    const orders: IOrderDetail[] = [createOrder('800000000001'), createOrder('800000000002'), createOrder('800000000003')];
    const { entries } = reconcileTransactions(
      [
        txn('FT1', 'muathanhly 800000000001', 300000),
        txn('FT2', 'muathanhly 800000000002', 200000),
        txn('FT3', 'muathanhly 800000000003', 500000)
      ],
      orders,
      options
    );

    expect(byKey(entries, 'FT1')).toMatchObject({ group: 'matched', canConfirm: true, preselected: true });
    expect(byKey(entries, 'FT2')).toMatchObject({ group: 'mismatch', canConfirm: false });
    expect(byKey(entries, 'FT3')).toMatchObject({ group: 'mismatch', canConfirm: true, preselected: false });
    expect(byKey(entries, 'FT3').note).toContain('thừa');
  });

  it('adds up several transfers for the same order', () => {
    const { entries } = reconcileTransactions(
      [txn('FT1', 'muathanhly 800000000001', 100000), txn('FT2', 'muathanhly 800000000001', 200000)],
      [createOrder('800000000001')],
      options
    );

    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ group: 'matched', receivedAmount: 300000 });
  });

  it('only expects the part of the order paid into the statement account', () => {
    const splitOrder: IOrderDetail = createOrder('800000000001', {
      totalAmount: 500000,
      items: [createItem(), createItem({ id: 'i2', amount: 200000, bankAccountNumber: ACCOUNT_B })]
    });
    const otherAccountOrder: IOrderDetail = createOrder('800000000002', { items: [createItem({ bankAccountNumber: ACCOUNT_B })] });

    const { entries } = reconcileTransactions(
      [txn('FT1', 'muathanhly 800000000001', 300000), txn('FT2', 'muathanhly 800000000002', 300000)],
      [splitOrder, otherAccountOrder],
      options
    );

    expect(byKey(entries, 'FT1')).toMatchObject({ group: 'mismatch', canConfirm: false });
    expect(byKey(entries, 'FT1').note).toContain('2 tài khoản');
    expect(byKey(entries, 'FT2')).toMatchObject({ group: 'mismatch', canConfirm: false });
  });

  it('marks paid orders and reused bank references as processed', () => {
    const paid: IOrderDetail = createOrder('800000000001', { paymentStatus: 'Đã thanh toán' });
    const pending: IOrderDetail = createOrder('800000000002');
    const { entries } = reconcileTransactions(
      [txn('FT1', 'muathanhly 800000000001', 300000), txn('FT9', 'chuyen khoan', 300000)],
      [paid, pending],
      { accountNumber: ACCOUNT_A, paymentRefs: { '800000000001': 'FT1', '800000000003': 'FT9' } }
    );

    expect(byKey(entries, 'FT1')).toMatchObject({ group: 'processed', note: 'Đã xác nhận bằng giao dịch này.' });
    expect(byKey(entries, 'FT9').group).toBe('processed');
    expect(byKey(entries, 'FT9').note).toContain('800000000003');
  });

  it('asks the admin to pick an order for a transfer without a code, suggesting the buyer by email', () => {
    const orders: IOrderDetail[] = [createOrder('800000000001'), createOrder('800000000042'), createOrder('800000000005', { totalAmount: 900000, items: [createItem({ amount: 900000 })] })];
    const { entries } = reconcileTransactions([txn('FT1', 'user42examplecom 80000', 300000), txn('FT2', 'tien nha', 123000)], orders, options);

    const needsSelection: IReconcileEntry = byKey(entries, 'FT1');
    expect(needsSelection.group).toBe('needsSelection');
    expect(needsSelection.candidates.map((order: IOrderDetail) => order.orderId)).toEqual(['800000000042', '800000000001']);
    expect(needsSelection.suggestedOrderId).toBe('800000000042');
    expect(byKey(entries, 'FT2').group).toBe('unrelated');
  });

  it('never auto-selects when the text holds two order codes', () => {
    const { entries } = reconcileTransactions(
      [txn('FT1', '800000000001 800000000002', 300000)],
      [createOrder('800000000001'), createOrder('800000000002')],
      options
    );

    expect(entries[0]).toMatchObject({ group: 'needsSelection', canConfirm: false, preselected: false });
    expect(entries[0].candidates).toHaveLength(2);
  });

  it('offers only codes whose order is pending with the same amount when the text holds two codes', () => {
    const { entries } = reconcileTransactions(
      [txn('FT1', '800000000001 800000000002', 300000), txn('FT2', '800000000003 800000000004', 300000)],
      [
        createOrder('800000000001'),
        createOrder('800000000002', { totalAmount: 800000, items: [createItem({ amount: 800000 })] }),
        createOrder('800000000003', { paymentStatus: 'Đã thanh toán' }),
        createOrder('800000000004', { totalAmount: 800000, items: [createItem({ amount: 800000 })] })
      ],
      options
    );

    expect(byKey(entries, 'FT1').candidates.map((order: IOrderDetail) => order.orderId)).toEqual(['800000000001']);
    expect(byKey(entries, 'FT2')).toMatchObject({ group: 'mismatch', canConfirm: false, candidates: [] });
  });

  it('lists pending orders placed within the statement period that have no transfer', () => {
    const { unpaidWithoutTransfer } = reconcileTransactions(
      [txn('FT1', 'muathanhly 800000000001', 300000, 22), txn('FT2', 'abc', 1, 24)],
      [
        createOrder('800000000001'),
        createOrder('800000000002'),
        createOrder('800000000003', { purchaseDate: '2026-06-30T09:00:00' }),
        createOrder('800000000004', { paymentStatus: 'Đã thanh toán' })
      ],
      options
    );

    expect(unpaidWithoutTransfer.map((order: IOrderDetail) => order.orderId)).toEqual(['800000000002']);
  });
});
