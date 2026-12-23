import type { IOrderDetail, IOrderItem } from '../types';

/** Tổng số lượng sản phẩm trong đơn (cộng số lượng các dòng, không phải số dòng). */
export function getOrderQuantity(order: IOrderDetail): number {
  return order.items.reduce((sum: number, item: IOrderItem) => sum + item.quantity, 0);
}
