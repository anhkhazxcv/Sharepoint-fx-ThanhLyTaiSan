import type { SPHttpClient } from '@microsoft/sp-http';
import { canDeleteOrder } from '../domain/orderWorkflow';
import { LST_CHI_TIET_DON_HANG, LST_DON_HANG } from '../constants/sharePointLists';
import type { IUserTransactionLineRecord } from '../types';
import type { IAssetImportOperation } from './assetImportUtils';
import { createOperationId, writeAuditLog, type TAuditResult } from './auditLogService';
import { getOrderLines } from './orderTransactionService';
import { executeSharePointBatch, sleep } from './sharePointBatchUtils';
import {
  deleteListItemById,
  escapeODataValue,
  getListItems,
  getNumberValue,
  getStringValue,
  type TSharePointItem
} from './sharePointListUtils';
import { applyStockChanges, type IStockChange, type IStockChangeResult } from './stockChangeService';

const MAX_CLEANUP_ATTEMPTS: number = 4;
const CLEANUP_DELAY_MS: number = 500;

export interface IRollbackTransactionOrderOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  orderId: string;
}

async function getOrderItemIds(options: IRollbackTransactionOrderOptions, listTitle: string): Promise<number[]> {
  const items: TSharePointItem[] = await getListItems(
    options.siteUrl,
    options.spHttpClient,
    listTitle,
    ['Id', 'OrderId'],
    "OrderId eq '" + escapeODataValue(options.orderId) + "'"
  );

  return items.map((item: TSharePointItem) => getNumberValue(item, ['Id', 'ID'])).filter((id: number) => id > 0);
}

/**
 * Dọn đơn tạo dở (đưa vào Thùng rác). Trả về true khi chắc chắn không còn dòng nào của đơn,
 * lúc đó mới được hoàn tồn kho; nếu không, hoàn tồn có thể gây bán vượt.
 */
export async function removeIncompleteOrder(options: IRollbackTransactionOrderOptions): Promise<boolean> {
  const listTitles: string[] = [LST_DON_HANG, LST_CHI_TIET_DON_HANG];

  for (let attempt: number = 0; attempt < MAX_CLEANUP_ATTEMPTS; attempt += 1) {
    await sleep(CLEANUP_DELAY_MS);

    try {
      let remaining: number = 0;

      for (let index: number = 0; index < listTitles.length; index += 1) {
        const ids: number[] = await getOrderItemIds(options, listTitles[index]);
        remaining += ids.length;

        await executeSharePointBatch(
          options.siteUrl,
          options.spHttpClient,
          listTitles[index],
          ids.map((itemId: number): IAssetImportOperation => ({ type: 'recycle', productCode: '', itemId, payload: {} }))
        );
      }

      if (!remaining) {
        return true;
      }
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Không thể dọn đơn tạo dở', error);
    }
  }

  return false;
}

export interface IDeleteOrderResult {
  restoredStock: Array<{ productCode: string; quantity: number }>;
  unresolvedStock: Array<{ productCode: string; quantity: number }>;
}

function toReturnedStock(changes: IStockChange[]): Array<{ productCode: string; quantity: number }> {
  return changes.map((change: IStockChange) => ({ productCode: change.productCode, quantity: change.delta }));
}

/**
 * Xóa đơn chưa thanh toán rồi hoàn tồn kho.
 * Xóa đầu đơn trước để hai admin cùng xóa một đơn thì chỉ một người hoàn tồn được.
 */
export async function deleteUnpaidTransactionOrder(
  options: IRollbackTransactionOrderOptions
): Promise<IDeleteOrderResult> {
  const operationId: string = createOperationId();
  const addLog = (result: TAuditResult, detail?: string): void =>
    writeAuditLog(options.siteUrl, options.spHttpClient, [
      { operationId, action: 'Xóa đơn', result, orderId: options.orderId, detail }
    ]);
  // Đơn có thể đã bị sửa ở máy khác: hoàn tồn theo chi tiết hiện có trên SharePoint, không theo dữ liệu trên màn hình.
  const orderItems: IUserTransactionLineRecord[] = await getOrderLines(
    options.siteUrl,
    options.spHttpClient,
    options.orderId
  );
  const headers: TSharePointItem[] = await getListItems(
    options.siteUrl,
    options.spHttpClient,
    LST_DON_HANG,
    ['Id', 'OrderId', 'PaymentStatus'],
    "OrderId eq '" + escapeODataValue(options.orderId) + "'"
  );

  if (!headers.length) {
    throw new Error('Đơn hàng không còn tồn tại.');
  }

  if (headers.some((item: TSharePointItem) => !canDeleteOrder(getStringValue(item, ['PaymentStatus'])))) {
    throw new Error('Đơn hàng đã được xác nhận thanh toán.');
  }

  try {
    for (let index: number = 0; index < headers.length; index += 1) {
      await deleteListItemById(
        options.siteUrl,
        options.spHttpClient,
        LST_DON_HANG,
        getNumberValue(headers[index], ['Id'])
      );
    }
  } catch (error) {
    addLog('Cần kiểm tra', 'Lỗi khi xóa đầu đơn, chưa hoàn tồn kho.');
    throw error;
  }

  try {
    const detailIds: number[] = await getOrderItemIds(options, LST_CHI_TIET_DON_HANG);
    await Promise.all(
      detailIds.map((itemId: number) =>
        deleteListItemById(options.siteUrl, options.spHttpClient, LST_CHI_TIET_DON_HANG, itemId)
      )
    );
    addLog('Thành công');
  } catch (error) {
    // Đầu đơn đã xóa nên đơn không còn hiệu lực: vẫn phải hoàn tồn kho.
    // eslint-disable-next-line no-console
    console.error('Không thể xóa hết chi tiết đơn hàng', error);
    addLog('Cần kiểm tra', 'Đã xóa đầu đơn nhưng còn sót chi tiết đơn.');
  }

  const quantityByProductCode: Record<string, number> = {};

  orderItems.forEach((item: IUserTransactionLineRecord): void => {
    const productCode: string = (item.productCode || '').trim();

    if (productCode && item.quantity > 0) {
      quantityByProductCode[productCode] = (quantityByProductCode[productCode] || 0) + item.quantity;
    }
  });

  const result: IStockChangeResult = await applyStockChanges({
    siteUrl: options.siteUrl,
    spHttpClient: options.spHttpClient,
    changes: Object.keys(quantityByProductCode).map((productCode: string): IStockChange => ({
      productCode,
      delta: quantityByProductCode[productCode]
    })),
    action: 'Hoàn tồn do xóa đơn',
    operationId,
    orderId: options.orderId
  });

  return {
    restoredStock: toReturnedStock(result.applied),
    unresolvedStock: toReturnedStock(result.notApplied.concat(result.unresolved))
  };
}
