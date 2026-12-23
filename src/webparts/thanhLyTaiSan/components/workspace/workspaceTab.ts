import { ROUTE_PATHS } from './routePaths';

export type TWorkspaceTab =
  | 'register'
  | 'cart'
  | 'orders'
  | 'admin'
  | 'assets'
  | 'purchasedItems'
  | 'reconciliation'
  | 'settings';

export function getTabFromPathname(pathname: string): TWorkspaceTab {
  if (pathname.indexOf(ROUTE_PATHS.cart) === 0) {
    return 'cart';
  }

  if (pathname.indexOf(ROUTE_PATHS.admin) === 0) {
    return 'admin';
  }

  if (pathname.indexOf(ROUTE_PATHS.adminAssets) === 0) {
    return 'assets';
  }

  if (pathname.indexOf(ROUTE_PATHS.adminPurchasedItems) === 0) {
    return 'purchasedItems';
  }

  if (pathname.indexOf(ROUTE_PATHS.adminReconciliation) === 0) {
    return 'reconciliation';
  }

  if (pathname.indexOf(ROUTE_PATHS.adminSettings) === 0) {
    return 'settings';
  }

  if (pathname.indexOf(ROUTE_PATHS.orders) === 0) {
    return 'orders';
  }

  return 'register';
}
