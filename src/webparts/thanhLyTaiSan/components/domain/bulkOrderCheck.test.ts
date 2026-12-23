import { HANDOVER_STATUS, PAYMENT_STATUS } from '../constants/orderStatus';
import type { IOrderDetail } from '../types';
import { checkBulkOrders } from './bulkOrderCheck';
import { canConfirmHandover, canConfirmPayment, canDeleteOrder, canEditOrder, isOrderCompleted } from './orderWorkflow';

function order(orderId: string, paymentStatus: string, handoverStatus: string): IOrderDetail {
  return {
    orderId,
    orderCode: orderId,
    buyerName: 'A',
    purchaseDate: '2026-01-01',
    totalAmount: 1,
    currentStep: 'Thanh toán',
    paymentStatus,
    handoverStatus,
    items: []
  };
}

const pending: IOrderDetail = order('1', PAYMENT_STATUS.pending, HANDOVER_STATUS.notReady);
const paid: IOrderDetail = order('2', PAYMENT_STATUS.paid, HANDOVER_STATUS.waiting);
const done: IOrderDetail = order('3', PAYMENT_STATUS.paid, HANDOVER_STATUS.done);

describe('orderWorkflow', () => {
  it('giữ nguyên chuỗi trạng thái đang lưu trong SharePoint', () => {
    expect(PAYMENT_STATUS).toEqual({ pending: 'Chờ xác nhận', paid: 'Đã thanh toán' });
    expect(HANDOVER_STATUS).toEqual({ notReady: 'Chưa bàn giao', waiting: 'Chờ bàn giao', done: 'Đã bàn giao' });
  });

  it('chỉ cho hành động đúng với từng trạng thái', () => {
    expect([pending, paid, done].map(canConfirmPayment)).toEqual([true, false, false]);
    expect([pending, paid, done].map(canConfirmHandover)).toEqual([false, true, false]);
    expect([pending, paid, done].map(canEditOrder)).toEqual([true, false, false]);
    expect([pending, paid, done].map((item: IOrderDetail) => canDeleteOrder(item.paymentStatus))).toEqual([true, false, false]);
    expect([pending, paid, done].map(isOrderCompleted)).toEqual([false, false, true]);
  });
});

describe('checkBulkOrders', () => {
  it('xóa hàng loạt chỉ nhận đơn chưa thanh toán', () => {
    const check = checkBulkOrders('delete', [pending, paid, done]);
    expect(check.validOrderIds).toEqual(['1']);
    expect(check.invalidSummaries).toEqual([{ key: 'alreadyPaid', count: 2, label: 'đơn đã thanh toán' }]);
  });

  it('nêu lý do các đơn không xác nhận được', () => {
    expect(checkBulkOrders('payment', [pending, paid, done]).invalidSummaries.map((item) => item.label)).toEqual([
      'đơn đã xác nhận',
      'đơn đã bàn giao'
    ]);
    expect(checkBulkOrders('handover', [pending, paid]).validOrderIds).toEqual(['2']);
  });
});
