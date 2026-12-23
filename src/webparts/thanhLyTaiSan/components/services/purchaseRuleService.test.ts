jest.mock('./configService', () => ({
  getLatestPurchaseConfig: jest.fn(),
  isUserInBlacklistValue: (list: string | undefined, email: string) => list === email
}));
jest.mock('./orderTransactionService', () => ({ getTransactionsByUser: jest.fn() }));
jest.mock('./roleService', () => ({ isUserAdmin: jest.fn() }));

import type { SPHttpClient } from '@microsoft/sp-http';
import type { ICartItem } from '../types';
import { getLatestPurchaseConfig } from './configService';
import { getTransactionsByUser } from './orderTransactionService';
import { assertCanPurchase, isPurchaseRuleError } from './purchaseRuleService';
import { isUserAdmin } from './roleService';

const EMAIL: string = 'a@example.com';

function check(quantity: number = 2): Promise<void> {
  return assertCanPurchase({
    siteUrl: 'https://contoso.sharepoint.com',
    spHttpClient: ({} as unknown) as SPHttpClient,
    buyerEmail: EMAIL,
    items: [({ quantity } as unknown) as ICartItem]
  });
}

function setConfig(changes: Record<string, unknown>): void {
  (getLatestPurchaseConfig as jest.Mock).mockResolvedValue({
    isStarted: true,
    isStopSelling: false,
    maxOrder: 5,
    ...changes
  });
}

describe('purchaseRuleService.assertCanPurchase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    setConfig({});
    (getTransactionsByUser as jest.Mock).mockResolvedValue([{ totalQuantity: 3 }]);
    (isUserAdmin as jest.Mock).mockResolvedValue(false);
  });

  it('cho mua khi vừa đủ hạn mức', async () => {
    await expect(check(2)).resolves.toBeUndefined();
    expect(isUserAdmin).not.toHaveBeenCalled();
  });

  it('chặn khi vượt hạn mức', async () => {
    await expect(check(3)).rejects.toThrow('Vượt hạn mức mua');
  });

  it('chặn khi dừng bán hoặc bị chặn', async () => {
    setConfig({ isStopSelling: true });
    await expect(check()).rejects.toThrow('tạm dừng');
    setConfig({ blacklistValue: EMAIL });
    await expect(check()).rejects.toThrow('không được phép');
  });

  it('phiên đóng thì chỉ admin đặt được', async () => {
    setConfig({ isStarted: false });
    await expect(check()).rejects.toThrow('Phiên thanh lý đã đóng');
    (isUserAdmin as jest.Mock).mockResolvedValue(true);
    await expect(check()).resolves.toBeUndefined();
  });

  it('không đọc được cấu hình hoặc đơn thì không cho đặt', async () => {
    (getTransactionsByUser as jest.Mock).mockRejectedValue(new Error('503'));
    const error: unknown = await check().catch((reason: unknown) => reason);
    expect(isPurchaseRuleError(error)).toBe(true);
    expect((error as Error).message).toContain('vui lòng thử lại');
  });
});
