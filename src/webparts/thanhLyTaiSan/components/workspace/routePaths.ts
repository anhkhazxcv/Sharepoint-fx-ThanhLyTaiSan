export const ROUTE_PATHS = {
  register: '/dang-ky',
  cart: '/gio-hang',
  orders: '/don-hang',
  orderDetailPattern: '/don-hang/:orderId',
  orderDetail: (orderId: string): string => '/don-hang/' + orderId,
  adminAssets: '/quan-ly-tai-san',
  admin: '/quan-ly-giao-dich',
  adminAuditLog: '/nhat-ky',
  adminPurchasedItems: '/san-pham-da-mua',
  adminReconciliation: '/doi-soat',
  adminSettings: '/cau-hinh',
  adminOrderDetailPattern: '/quan-ly-giao-dich/:orderId',
  adminOrderDetail: (orderId: string): string => '/quan-ly-giao-dich/' + orderId
} as const;

/** State gửi kèm khi mở trang chi tiết, để nút "Quay lại" về đúng trang đã mở. */
export interface IReturnLocationState {
  returnTo?: string;
}

export function createReturnLocationState(pathname: string, search: string): IReturnLocationState {
  return { returnTo: pathname + search };
}

export function getReturnPath(state: unknown, fallbackPath: string): string {
  const returnTo: unknown = state && typeof state === 'object' ? (state as IReturnLocationState).returnTo : undefined;

  // Chỉ nhận đường dẫn nội bộ của app.
  return typeof returnTo === 'string' && returnTo.charAt(0) === '/' && returnTo.charAt(1) !== '/' ? returnTo : fallbackPath;
}
