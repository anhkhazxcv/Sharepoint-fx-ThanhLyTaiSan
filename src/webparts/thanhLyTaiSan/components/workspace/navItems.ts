import type * as React from 'react';
import {
  NavAssetsIcon,
  NavAuditLogIcon,
  NavCartIcon,
  NavOrdersIcon,
  NavPurchasedIcon,
  NavReconciliationIcon,
  NavRegisterIcon,
  NavSettingsIcon,
  NavTransactionsIcon,
  type IMagIconProps
} from '../MagIcons';
import { ROUTE_PATHS } from './routePaths';

export interface INavCounts {
  cartCount: number;
  ordersCount: number;
  adminOrdersCount: number;
}

export interface INavItem {
  path: string;
  label: string;
  /** Nhãn ngắn cho menu đáy trên mobile. */
  shortLabel: string;
  icon: React.FunctionComponent<IMagIconProps>;
  countKey?: keyof INavCounts;
}

/** Menu dùng chung cho sidebar và menu đáy mobile. */
export const BUYER_NAV_ITEMS: INavItem[] = [
  { path: ROUTE_PATHS.register, label: 'Đăng ký mua', shortLabel: 'Đăng ký', icon: NavRegisterIcon },
  { path: ROUTE_PATHS.cart, label: 'Giỏ hàng', shortLabel: 'Giỏ hàng', icon: NavCartIcon, countKey: 'cartCount' },
  {
    path: ROUTE_PATHS.orders,
    label: 'Danh sách giao dịch',
    shortLabel: 'Đơn hàng',
    icon: NavOrdersIcon,
    countKey: 'ordersCount'
  }
];

export const ADMIN_NAV_ITEMS: INavItem[] = [
  { path: ROUTE_PATHS.adminAssets, label: 'Quản lý tài sản', shortLabel: 'Tài sản', icon: NavAssetsIcon },
  {
    path: ROUTE_PATHS.admin,
    label: 'Quản lý giao dịch',
    shortLabel: 'Giao dịch',
    icon: NavTransactionsIcon,
    countKey: 'adminOrdersCount'
  },
  {
    path: ROUTE_PATHS.adminReconciliation,
    label: 'Đối soát thanh toán',
    shortLabel: 'Đối soát',
    icon: NavReconciliationIcon
  },
  { path: ROUTE_PATHS.adminPurchasedItems, label: 'Sản phẩm đã mua', shortLabel: 'Đã mua', icon: NavPurchasedIcon },
  { path: ROUTE_PATHS.adminAuditLog, label: 'Nhật ký', shortLabel: 'Nhật ký', icon: NavAuditLogIcon },
  { path: ROUTE_PATHS.adminSettings, label: 'Cấu hình', shortLabel: 'Cấu hình', icon: NavSettingsIcon }
];

export function getNavCount(item: INavItem, counts: INavCounts): number {
  return item.countKey ? counts[item.countKey] : 0;
}
