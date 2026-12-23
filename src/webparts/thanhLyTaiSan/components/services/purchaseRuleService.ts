import type { SPHttpClient } from '@microsoft/sp-http';
import type { ICartItem } from '../types';
import { getLatestPurchaseConfig, isUserInBlacklistValue, type IPurchaseConfig } from './configService';
import { getTransactionsByUser, type IUserTransactionRecord } from './orderTransactionService';
import { isUserAdmin } from './roleService';

const PURCHASE_RULE_ERROR_NAME: string = 'PurchaseRuleError';

export interface IPurchaseRuleOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  buyerEmail: string;
  items: ICartItem[];
}

function createPurchaseRuleError(message: string): Error {
  const error: Error = new Error(message);
  error.name = PURCHASE_RULE_ERROR_NAME;
  return error;
}

/** Lỗi có message viết sẵn cho người mua, xảy ra trước khi đụng tới tồn kho. */
export function isPurchaseRuleError(error: unknown): boolean {
  return !!error && typeof error === 'object' && (error as Error).name === PURCHASE_RULE_ERROR_NAME;
}

/**
 * Kiểm tra lại điều kiện mua bằng dữ liệu mới nhất ngay trước khi giữ tồn kho.
 * Chỉ phục vụ UX: bảo mật thật nằm ở quyền trên SharePoint list.
 */
export async function assertCanPurchase(options: IPurchaseRuleOptions): Promise<void> {
  const { siteUrl, spHttpClient, buyerEmail } = options;
  let config: IPurchaseConfig;
  let isSessionAllowed: boolean;
  let purchasedCount: number;

  try {
    const [latestConfig, transactions] = await Promise.all([
      getLatestPurchaseConfig(siteUrl, spHttpClient),
      getTransactionsByUser(siteUrl, spHttpClient, buyerEmail)
    ]);
    config = latestConfig;
    purchasedCount = transactions.reduce(
      (total: number, record: IUserTransactionRecord): number => total + record.totalQuantity,
      0
    );
    // Phiên chưa mở: admin vẫn được đặt ở chế độ xem trước.
    isSessionAllowed = config.isStarted || (await isUserAdmin(siteUrl, spHttpClient, buyerEmail));
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Không thể kiểm tra điều kiện mua', error);
    throw createPurchaseRuleError('Chưa kiểm tra được điều kiện mua hàng. Đơn chưa được tạo, vui lòng thử lại.');
  }

  if (!isSessionAllowed) {
    throw createPurchaseRuleError('Phiên thanh lý đã đóng. Đơn chưa được tạo.');
  }

  if (config.isStopSelling) {
    throw createPurchaseRuleError('Hệ thống đã tạm dừng đăng ký mua. Đơn chưa được tạo.');
  }

  if (isUserInBlacklistValue(config.blacklistValue, buyerEmail)) {
    throw createPurchaseRuleError('Tài khoản của bạn không được phép đăng ký mua hàng.');
  }

  const requestedCount: number = options.items.reduce((total: number, item: ICartItem) => total + item.quantity, 0);

  if (purchasedCount + requestedCount > config.maxOrder) {
    throw createPurchaseRuleError(
      'Vượt hạn mức mua: tối đa ' +
        String(config.maxOrder) +
        ' sản phẩm, bạn đã mua ' +
        String(purchasedCount) +
        '. Đơn chưa được tạo.'
    );
  }
}
