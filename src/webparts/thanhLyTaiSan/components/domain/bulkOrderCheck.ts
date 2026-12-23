import type { IOrderDetail } from '../types';
import { canConfirmHandover, canConfirmPayment, canDeleteOrder, isHandedOver, isPaid, type TOrderAction } from './orderWorkflow';

export interface IInvalidSelectionSummary {
  key: string;
  count: number;
  label: string;
}

/** Kết quả kiểm tra các đơn đã chọn trước khi xác nhận hàng loạt. */
export interface IBulkOrderCheck {
  actionType: TOrderAction;
  selectedCount: number;
  validOrderIds: string[];
  invalidSummaries: IInvalidSelectionSummary[];
}

function getInvalidReasonKey(actionType: TOrderAction, order: IOrderDetail): string {
  if (actionType === 'delete') {
    return 'alreadyPaid';
  }

  if (isHandedOver(order.handoverStatus)) {
    return 'alreadyHandedOver';
  }

  if (actionType === 'payment') {
    if (isPaid(order.paymentStatus)) {
      return 'alreadyPaid';
    }

    return 'unknown';
  }

  if (!isPaid(order.paymentStatus)) {
    return 'paymentPending';
  }

  return 'unknown';
}

function getInvalidReasonLabel(actionType: TOrderAction, reasonKey: string): string {
  if (reasonKey === 'alreadyHandedOver') {
    return 'đơn đã bàn giao';
  }

  if (actionType === 'delete') {
    return 'đơn đã thanh toán';
  }

  if (actionType === 'payment' && reasonKey === 'alreadyPaid') {
    return 'đơn đã xác nhận';
  }

  if (actionType === 'handover' && reasonKey === 'paymentPending') {
    return 'đơn chưa xác nhận thanh toán';
  }

  return 'đơn không hợp lệ';
}

function isOrderValidForAction(actionType: TOrderAction, order: IOrderDetail): boolean {
  if (actionType === 'delete') {
    return canDeleteOrder(order.paymentStatus);
  }

  return actionType === 'payment' ? canConfirmPayment(order) : canConfirmHandover(order);
}

export function checkBulkOrders(actionType: TOrderAction, orders: IOrderDetail[]): IBulkOrderCheck {
  const validOrderIds: string[] = [];
  const invalidReasonCounts: Record<string, number> = {};

  orders.forEach((order: IOrderDetail): void => {
    if (isOrderValidForAction(actionType, order)) {
      validOrderIds.push(order.orderId);
      return;
    }

    const reasonKey: string = getInvalidReasonKey(actionType, order);
    invalidReasonCounts[reasonKey] = (invalidReasonCounts[reasonKey] || 0) + 1;
  });

  return {
    actionType,
    selectedCount: orders.length,
    validOrderIds,
    invalidSummaries: Object.keys(invalidReasonCounts).map((reasonKey: string): IInvalidSelectionSummary => {
      return {
        key: reasonKey,
        count: invalidReasonCounts[reasonKey],
        label: getInvalidReasonLabel(actionType, reasonKey)
      };
    })
  };
}
