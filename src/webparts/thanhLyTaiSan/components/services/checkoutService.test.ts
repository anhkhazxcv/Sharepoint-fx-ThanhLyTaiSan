jest.mock('./auditLogService', () => ({ createOperationId: () => 'op', writeAuditLog: jest.fn() }));
jest.mock('./cartService', () => ({ clearCartItems: jest.fn() }));
jest.mock('./purchaseRuleService', () => ({ assertCanPurchase: jest.fn() }));
jest.mock('./orderTransactionService', () => ({
  createTransactionItem: jest.fn(),
  generateUniqueOrderId: jest.fn()
}));
jest.mock('./orderDeleteService', () => ({ removeIncompleteOrder: jest.fn() }));
jest.mock('./stockReservationService', () => ({
  reserveStockForOrder: jest.fn(),
  restoreStockDeductions: jest.fn()
}));

import type { SPHttpClient } from '@microsoft/sp-http';
import type { ICartItem, IOrderDetail } from '../types';
import { writeAuditLog } from './auditLogService';
import { clearCartItems } from './cartService';
import { checkoutItems } from './checkoutService';
import { assertCanPurchase } from './purchaseRuleService';
import { removeIncompleteOrder } from './orderDeleteService';
import { createTransactionItem, generateUniqueOrderId } from './orderTransactionService';
import { reserveStockForOrder, restoreStockDeductions } from './stockReservationService';

const item: ICartItem = {
  productCode: 'TS01',
  assetId: '1',
  assetName: 'Laptop',
  condition: 'Cũ',
  site: 'HN',
  legalEntity: 'MAG',
  quantity: 2,
  unitPrice: 100,
  lineTotal: 200,
  imageUrl: '',
  barcode: '',
  maxQuantity: 5
};
const deductions: unknown[] = [{ itemId: 10, productCode: 'TS01', previousStock: 5, deductedQuantity: 2 }];

function run(cartProductCodes: string[]): Promise<IOrderDetail> {
  return checkoutItems({
    siteUrl: 'https://contoso.sharepoint.com',
    spHttpClient: ({} as unknown) as SPHttpClient,
    buyerName: 'Nguyễn Văn A',
    buyerEmail: 'a@example.com',
    items: [item],
    cartProductCodes
  });
}

describe('checkoutService.checkoutItems', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    (assertCanPurchase as jest.Mock).mockResolvedValue(undefined);
    (reserveStockForOrder as jest.Mock).mockResolvedValue({ deductions });
    (generateUniqueOrderId as jest.Mock).mockResolvedValue('123456789012');
    (createTransactionItem as jest.Mock).mockResolvedValue(undefined);
    (removeIncompleteOrder as jest.Mock).mockResolvedValue(true);
    (clearCartItems as jest.Mock).mockResolvedValue(undefined);
  });

  it('mua ngay: giữ tồn kho, tạo đơn và không đụng tới giỏ', async () => {
    const order: IOrderDetail = await run([]);

    expect(order).toMatchObject({ orderId: '123456789012', totalAmount: 200 });
    expect((reserveStockForOrder as jest.Mock).mock.calls[0][0].items).toEqual([
      { productCode: 'TS01', quantity: 2, assetName: 'Laptop' }
    ]);
    expect(clearCartItems).not.toHaveBeenCalled();
    expect(restoreStockDeductions).not.toHaveBeenCalled();
  });

  it('không đủ điều kiện mua thì dừng trước khi giữ tồn kho', async () => {
    (assertCanPurchase as jest.Mock).mockRejectedValue(new Error('dừng bán'));

    await expect(run(['TS01'])).rejects.toThrow('dừng bán');
    expect(reserveStockForOrder).not.toHaveBeenCalled();
    expect(createTransactionItem).not.toHaveBeenCalled();
    expect(clearCartItems).not.toHaveBeenCalled();
  });

  it('không tạo đơn khi không giữ được tồn kho', async () => {
    (reserveStockForOrder as jest.Mock).mockRejectedValue(new Error('CONFLICT'));

    await expect(run([])).rejects.toThrow('CONFLICT');
    expect(createTransactionItem).not.toHaveBeenCalled();
    expect(restoreStockDeductions).not.toHaveBeenCalled();
  });

  it.each([
    ['sinh mã đơn', generateUniqueOrderId],
    ['tạo đơn', createTransactionItem]
  ])('hoàn tồn kho khi %s lỗi', async (_label: string, failing: unknown) => {
    (failing as jest.Mock).mockRejectedValue(new Error('network'));

    await expect(run(['TS01'])).rejects.toThrow('network');
    expect((restoreStockDeductions as jest.Mock).mock.calls[0][2]).toBe(deductions);
    expect(clearCartItems).not.toHaveBeenCalled();
  });

  it('không hoàn tồn khi đơn tạo dở chưa dọn được, và ghi log để admin kiểm tra', async () => {
    (createTransactionItem as jest.Mock).mockRejectedValue(new Error('network'));
    (removeIncompleteOrder as jest.Mock).mockResolvedValue(false);

    await expect(run([])).rejects.toThrow('network');
    expect(restoreStockDeductions).not.toHaveBeenCalled();
    expect((writeAuditLog as jest.Mock).mock.calls[0][2]).toMatchObject([
      { action: 'Tạo đơn', result: 'Cần kiểm tra', orderId: '123456789012', productCode: 'TS01' }
    ]);
  });

  it('vẫn báo thành công khi đơn đã tạo nhưng xóa giỏ lỗi', async () => {
    (clearCartItems as jest.Mock).mockRejectedValue(new Error('network'));

    expect((await run(['TS01'])).orderId).toBe('123456789012');
    expect(restoreStockDeductions).not.toHaveBeenCalled();
  });
});
