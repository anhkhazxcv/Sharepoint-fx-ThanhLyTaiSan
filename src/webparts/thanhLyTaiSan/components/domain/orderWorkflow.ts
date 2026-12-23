import { HANDOVER_STATUS, PAYMENT_STATUS } from '../constants/orderStatus';

/**
 * Vòng đời đơn hàng: Chờ xác nhận → Đã thanh toán (Chờ bàn giao) → Đã bàn giao.
 * Màn hình và service cùng dùng các hàm này, không tự so chuỗi trạng thái.
 */
export interface IOrderStatusPair {
  paymentStatus: string;
  handoverStatus: string;
}

export type TOrderAction = 'payment' | 'handover' | 'delete';

/** Trạng thái ghi xuống SharePoint sau mỗi hành động. */
export const ORDER_TRANSITIONS = {
  payment: { paymentStatus: PAYMENT_STATUS.paid, handoverStatus: HANDOVER_STATUS.waiting },
  handover: { handoverStatus: HANDOVER_STATUS.done }
} as const;

export function isPaid(paymentStatus: string): boolean {
  return paymentStatus === PAYMENT_STATUS.paid;
}

export function isHandedOver(handoverStatus: string): boolean {
  return handoverStatus === HANDOVER_STATUS.done;
}

export function canConfirmPayment(order: IOrderStatusPair): boolean {
  return !isPaid(order.paymentStatus) && !isHandedOver(order.handoverStatus);
}

export function canConfirmHandover(order: IOrderStatusPair): boolean {
  return isPaid(order.paymentStatus) && !isHandedOver(order.handoverStatus);
}

export function canDeleteOrder(paymentStatus: string): boolean {
  return !isPaid(paymentStatus);
}

export function canEditOrder(order: IOrderStatusPair): boolean {
  return !isPaid(order.paymentStatus) && order.handoverStatus === HANDOVER_STATUS.notReady;
}

/** Đơn đã đi hết vòng đời, không còn hành động nào. */
export function isOrderCompleted(order: IOrderStatusPair): boolean {
  return isPaid(order.paymentStatus) && isHandedOver(order.handoverStatus);
}
