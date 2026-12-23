import { HANDOVER_STATUS, PAYMENT_STATUS } from '../constants/orderStatus';
import type { SPHttpClient } from '@microsoft/sp-http';
import type { ICartItem, IOrderDetail, IOrderItem } from '../types';
import { createOperationId, writeAuditLog, type IAuditLogEntry, type TAuditResult } from './auditLogService';
import { clearCartItems } from './cartService';
import { assertCanPurchase } from './purchaseRuleService';
import { removeIncompleteOrder } from './orderDeleteService';
import { createTransactionItem, generateUniqueOrderId } from './orderTransactionService';
import {
  reserveStockForOrder,
  restoreStockDeductions,
  type IReserveStockForOrderResult
} from './stockReservationService';

export interface ICheckoutOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  buyerName: string;
  buyerEmail: string;
  items: ICartItem[];
  /** Sản phẩm cần bỏ khỏi giỏ sau khi tạo đơn. */
  cartProductCodes: string[];
}

function buildOrder(orderId: string, buyerName: string, items: ICartItem[]): IOrderDetail {
  return {
    orderId,
    orderCode: orderId,
    buyerName,
    purchaseDate: new Date().toISOString(),
    totalAmount: items.reduce((sum: number, item: ICartItem) => sum + item.lineTotal, 0),
    currentStep: 'Thanh toán',
    paymentStatus: PAYMENT_STATUS.pending,
    handoverStatus: HANDOVER_STATUS.notReady,
    items: items.map((item: ICartItem, index: number): IOrderItem => ({
      id: orderId + (index < 9 ? '0' + String(index + 1) : String(index + 1)),
      assetId: item.assetId,
      assetCode: item.productCode,
      assetName: item.assetName,
      condition: item.condition,
      site: item.site,
      legalEntity: item.legalEntity,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      amount: item.lineTotal,
      imageUrl: item.imageUrl,
      barcode: item.barcode
    }))
  };
}

function logOrder(
  options: ICheckoutOptions,
  operationId: string,
  orderId: string | undefined,
  result: TAuditResult,
  detail?: string
): void {
  writeAuditLog(
    options.siteUrl,
    options.spHttpClient,
    options.items.map(
      (item: ICartItem): IAuditLogEntry => ({
        operationId,
        action: 'Tạo đơn',
        result,
        orderId,
        productCode: item.productCode,
        detail: 'Số lượng mua: ' + String(item.quantity) + (detail ? '. ' + detail : '')
      })
    )
  );
}

/**
 * Luồng tạo đơn dùng chung cho giỏ hàng và "Mua ngay".
 * Thứ tự: kiểm tra lại điều kiện mua → giữ tồn kho → sinh mã đơn → tạo đơn và chi tiết → xóa giỏ. Tạo đơn lỗi thì hoàn tồn kho.
 */
export async function checkoutItems(options: ICheckoutOptions): Promise<IOrderDetail> {
  await assertCanPurchase(options);

  const operationId: string = createOperationId();
  const reservation: IReserveStockForOrderResult = await reserveStockForOrder({
    siteUrl: options.siteUrl,
    spHttpClient: options.spHttpClient,
    operationId,
    items: options.items.map((item: ICartItem) => ({
      productCode: item.productCode,
      quantity: item.quantity,
      assetName: item.assetName
    }))
  });
  let order: IOrderDetail | undefined;

  try {
    const orderId: string = await generateUniqueOrderId(options.siteUrl, options.spHttpClient);
    order = buildOrder(orderId, options.buyerName, options.items);
    await createTransactionItem({
      siteUrl: options.siteUrl,
      spHttpClient: options.spHttpClient,
      buyerName: options.buyerName,
      buyerEmail: options.buyerEmail,
      orderDetail: order
    });
  } catch (error) {
    const orderId: string | undefined = order ? order.orderId : undefined;
    // Lỗi có thể xảy ra sau khi SharePoint đã ghi đơn: chỉ hoàn tồn khi chắc chắn đơn không còn.
    const canRestore: boolean =
      !orderId ||
      (await removeIncompleteOrder({ siteUrl: options.siteUrl, spHttpClient: options.spHttpClient, orderId }));

    if (canRestore) {
      await restoreStockDeductions(options.siteUrl, options.spHttpClient, reservation.deductions, {
        operationId,
        orderId
      });
    }

    logOrder(
      options,
      operationId,
      orderId,
      canRestore ? 'Thất bại' : 'Cần kiểm tra',
      (canRestore ? '' : 'Đơn có thể đã tạo dở, tồn kho CHƯA được hoàn. ') + String(error)
    );
    throw error;
  }

  logOrder(options, operationId, order.orderId, 'Thành công');

  if (options.cartProductCodes.length) {
    try {
      await clearCartItems({
        siteUrl: options.siteUrl,
        spHttpClient: options.spHttpClient,
        buyerEmail: options.buyerEmail,
        productCodes: options.cartProductCodes
      });
    } catch (error) {
      // Đơn đã tạo xong: không báo lỗi, nếu không người mua sẽ đặt lại lần nữa.
      // eslint-disable-next-line no-console
      console.error('Đã tạo đơn nhưng không thể xóa sản phẩm khỏi giỏ hàng', error);
    }
  }

  return order;
}
