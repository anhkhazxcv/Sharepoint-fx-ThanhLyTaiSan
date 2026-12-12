import { SPHttpClient, SPHttpClientResponse } from '@microsoft/sp-http';
import { LST_CHI_TIET_DON_HANG, LST_DON_HANG } from '../constants/sharePointLists';
import type { IAssetImportOperation } from './assetImportUtils';
import { createOperationId, writeAuditLog, type IAuditLogEntry } from './auditLogService';
import type { IUserTransactionLineRecord } from './orderTransactionService';
import { executeSharePointBatch, type ISharePointBatchResult } from './sharePointBatchUtils';
import { applyStockChanges, type IStockChange, type IStockChangeResult } from './stockChangeService';
import { escapeODataValue, getNumberValue, getStringValue, updateListItemById, type TSharePointItem } from './sharePointListUtils';

const HTTP_PRECONDITION_FAILED: number = 412;

export interface IOrderLineChange {
  productCode: string;
  /** Số lượng admin nhìn thấy khi mở hộp thoại, dùng để phát hiện đơn đã bị người khác sửa. */
  currentQuantity: number;
  /** 0 nghĩa là bỏ sản phẩm khỏi đơn. */
  nextQuantity: number;
}

export interface IEditUnpaidOrderOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  orderId: string;
  changes: IOrderLineChange[];
}

export interface IStockReturn {
  productCode: string;
  quantity: number;
}

export interface IEditUnpaidOrderResult {
  /** false: đơn không được sửa, hoặc không xác định được kết quả (xem message). */
  isEdited: boolean;
  message: string;
  items: IUserTransactionLineRecord[];
  totalAmount: number;
  totalQuantity: number;
  restoredStock: IStockReturn[];
  unresolvedStock: IStockReturn[];
}

interface IOrderLine extends IUserTransactionLineRecord {
  id: number;
  etag: string;
}

function rejectEdit(message: string): IEditUnpaidOrderResult {
  return {
    isEdited: false,
    message,
    items: [],
    totalAmount: 0,
    totalQuantity: 0,
    restoredStock: [],
    unresolvedStock: []
  };
}

// getListItems đọc với odata.metadata=none nên không có ETag; sửa đơn cần ETag để phát hiện xung đột.
async function readOrderItems(
  options: IEditUnpaidOrderOptions,
  listTitle: string,
  selectFields: string[]
): Promise<TSharePointItem[]> {
  const requestUrl: string =
    options.siteUrl.replace(/\/$/, '') +
    "/_api/web/lists/getbytitle('" +
    encodeURIComponent(listTitle) +
    "')/items?$top=500&$select=" +
    selectFields.join(',') +
    '&$filter=' +
    encodeURIComponent("OrderId eq '" + escapeODataValue(options.orderId) + "'");
  const response: SPHttpClientResponse = await options.spHttpClient.get(requestUrl, SPHttpClient.configurations.v1, {
    headers: { Accept: 'application/json;odata.metadata=minimal' }
  });

  if (!response.ok) {
    throw new Error('Không thể đọc đơn hàng từ SharePoint list ' + listTitle + '.');
  }

  const json: { value?: TSharePointItem[] } = (await response.json()) as { value?: TSharePointItem[] };
  return Array.isArray(json.value) ? json.value : [];
}

async function readOrderLines(options: IEditUnpaidOrderOptions): Promise<IOrderLine[]> {
  const items: TSharePointItem[] = await readOrderItems(options, LST_CHI_TIET_DON_HANG, [
    'Id',
    'ProductCode',
    'LegalEntity',
    'Quantity',
    'UnitPrice',
    'LineTotal'
  ]);

  return items.map((item: TSharePointItem): IOrderLine => ({
    id: getNumberValue(item, ['Id', 'ID']),
    etag: getStringValue(item, ['@odata.etag']),
    productCode: getStringValue(item, ['ProductCode']),
    legalEntity: getStringValue(item, ['LegalEntity']),
    quantity: getNumberValue(item, ['Quantity'], 0),
    unitPrice: getNumberValue(item, ['UnitPrice'], 0),
    lineTotal: getNumberValue(item, ['LineTotal'], 0)
  }));
}

function getTotalAmount(lines: IUserTransactionLineRecord[]): number {
  return lines.reduce((sum: number, line: IUserTransactionLineRecord) => sum + line.lineTotal, 0);
}

function getTotalQuantity(lines: IUserTransactionLineRecord[]): number {
  return lines.reduce((sum: number, line: IUserTransactionLineRecord) => sum + line.quantity, 0);
}

/** Trả về thông báo lỗi nếu yêu cầu sửa không khớp dữ liệu hiện tại trên SharePoint. */
function validateChanges(lines: IOrderLine[], changes: IOrderLineChange[]): string {
  const changedMessage: string = 'Đơn hàng vừa được thay đổi. Vui lòng kiểm tra lại rồi sửa lại.';
  let remainingQuantity: number = 0;
  let hasChange: boolean = false;

  if (lines.length !== changes.length) {
    return changedMessage;
  }

  for (let index: number = 0; index < changes.length; index += 1) {
    const change: IOrderLineChange = changes[index];
    const matchedLines: IOrderLine[] = lines.filter((line: IOrderLine) => line.productCode === change.productCode);

    if (matchedLines.length > 1) {
      return 'Đơn có sản phẩm ' + change.productCode + ' bị lặp dòng nên không thể sửa tự động.';
    }

    if (!matchedLines.length || matchedLines[0].quantity !== change.currentQuantity) {
      return changedMessage;
    }

    if (!matchedLines[0].id || !matchedLines[0].etag) {
      return 'Không đọc được phiên bản dữ liệu của đơn hàng. Vui lòng thử lại.';
    }

    if (
      Math.floor(change.nextQuantity) !== change.nextQuantity ||
      change.nextQuantity < 0 ||
      change.nextQuantity > change.currentQuantity
    ) {
      return 'Chỉ có thể giảm số lượng hoặc bỏ sản phẩm khỏi đơn.';
    }

    remainingQuantity += change.nextQuantity;
    hasChange = hasChange || change.nextQuantity !== change.currentQuantity;
  }

  if (!hasChange) {
    return 'Đơn hàng chưa có thay đổi nào.';
  }

  return remainingQuantity > 0 ? '' : 'Đơn phải còn ít nhất một sản phẩm. Hãy dùng chức năng xóa đơn.';
}

/**
 * Giảm số lượng hoặc bỏ sản phẩm khỏi đơn chưa thanh toán.
 * Thứ tự ghi: đầu đơn (có ETag) → chi tiết → tồn kho, để lỗi giữa chừng không bao giờ làm dư tồn kho.
 */
export async function editUnpaidOrder(options: IEditUnpaidOrderOptions): Promise<IEditUnpaidOrderResult> {
  const operationId: string = createOperationId();
  const headers: TSharePointItem[] = await readOrderItems(options, LST_DON_HANG, [
    'Id',
    'OrderId',
    'Status',
    'PaymentStatus'
  ]);
  const lines: IOrderLine[] = await readOrderLines(options);

  if (headers.length !== 1) {
    return rejectEdit('Không tìm thấy đơn hàng hợp lệ để sửa.');
  }

  const headerId: number = getNumberValue(headers[0], ['Id', 'ID']);
  const headerEtag: string = getStringValue(headers[0], ['@odata.etag']);
  const handoverStatus: string = getStringValue(headers[0], ['Status'], 'Chưa bàn giao');

  if (getStringValue(headers[0], ['PaymentStatus']) === 'Đã thanh toán' || handoverStatus !== 'Chưa bàn giao') {
    return rejectEdit('Chỉ có thể sửa đơn chưa được xác nhận thanh toán.');
  }

  if (!headerId || !headerEtag) {
    return rejectEdit('Không đọc được phiên bản dữ liệu của đơn hàng. Vui lòng thử lại.');
  }

  const validationMessage: string = validateChanges(lines, options.changes);

  if (validationMessage) {
    return rejectEdit(validationMessage);
  }

  const plannedLines: IOrderLine[] = lines.map((line: IOrderLine): IOrderLine => {
    const nextQuantity: number = options.changes.filter(
      (change: IOrderLineChange) => change.productCode === line.productCode
    )[0].nextQuantity;

    // Dòng không đổi giữ nguyên thành tiền; dòng đổi tính theo đơn giá đã chốt trong đơn.
    return nextQuantity === line.quantity
      ? line
      : { ...line, quantity: nextQuantity, lineTotal: nextQuantity * line.unitPrice };
  });

  let headerResult: ISharePointBatchResult | undefined;

  try {
    headerResult = await executeSharePointBatch(options.siteUrl, options.spHttpClient, LST_DON_HANG, [
      {
        type: 'update',
        productCode: options.orderId,
        itemId: headerId,
        etag: headerEtag,
        payload: { TotalQuantity: getTotalQuantity(plannedLines), TotalAmount: getTotalAmount(plannedLines) }
      }
    ]);
  } catch (error) {
    // Mất kết nối: không biết đầu đơn đã ghi chưa. Không sửa chi tiết mà đối chiếu lại tổng tiền bên dưới.
    // eslint-disable-next-line no-console
    console.error('Không thể cập nhật đơn hàng', error);
  }

  if (headerResult && headerResult.failedCount > 0) {
    return rejectEdit(
      headerResult.statusCodes[0] === HTTP_PRECONDITION_FAILED
        ? 'Đơn hàng vừa được người khác cập nhật. Vui lòng kiểm tra lại rồi sửa lại.'
        : 'Không thể cập nhật đơn hàng. Vui lòng thử lại.'
    );
  }

  const operations: IAssetImportOperation[] = plannedLines
    .filter((line: IOrderLine, index: number) => line.quantity !== lines[index].quantity)
    .map(
      (line: IOrderLine): IAssetImportOperation =>
        line.quantity === 0
          ? { type: 'recycle', productCode: line.productCode, itemId: line.id, payload: {} }
          : {
              type: 'update',
              productCode: line.productCode,
              itemId: line.id,
              etag: line.etag,
              payload: { Quantity: line.quantity, LineTotal: line.lineTotal }
            }
    );
  let finalLines: IOrderLine[] = plannedLines.filter((line: IOrderLine) => line.quantity > 0);
  let message: string = '';
  let isLineBatchComplete: boolean = false;

  try {
    if (headerResult) {
      const lineResult: ISharePointBatchResult = await executeSharePointBatch(
        options.siteUrl,
        options.spHttpClient,
        LST_CHI_TIET_DON_HANG,
        operations
      );
      isLineBatchComplete = lineResult.failedCount === 0;
    }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Không thể cập nhật chi tiết đơn hàng', error);
  }

  if (!isLineBatchComplete) {
    // Đọc lại để biết dòng nào thực sự đã đổi, rồi tính lại tổng tiền theo đúng thực tế.
    try {
      finalLines = await readOrderLines(options);
      await updateListItemById(options.siteUrl, options.spHttpClient, LST_DON_HANG, headerId, {
        TotalQuantity: getTotalQuantity(finalLines),
        TotalAmount: getTotalAmount(finalLines)
      });
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Không thể đối chiếu lại đơn hàng sau khi sửa lỗi', error);
      writeAuditLog(options.siteUrl, options.spHttpClient, [
        {
          operationId,
          action: 'Sửa đơn',
          result: 'Cần kiểm tra',
          orderId: options.orderId,
          detail: 'Sửa đơn bị gián đoạn, tồn kho CHƯA được hoàn.'
        }
      ]);
      return rejectEdit(
        'Sửa đơn bị gián đoạn, đơn có thể đã thay đổi một phần và tồn kho chưa được hoàn. ' +
          'Vui lòng tải lại trang và kiểm tra đơn ' +
          options.orderId +
          '.'
      );
    }

    message = 'Chỉ sửa được một phần đơn hàng. Vui lòng kiểm tra lại các sản phẩm trong đơn.';
  }

  const stockReturns: IStockReturn[] = lines
    .map((line: IOrderLine): IStockReturn => {
      const finalLine: IOrderLine | undefined = finalLines.filter((item: IOrderLine) => item.id === line.id)[0];
      return { productCode: line.productCode, quantity: line.quantity - (finalLine ? finalLine.quantity : 0) };
    })
    .filter((entry: IStockReturn) => entry.quantity > 0);

  if (!stockReturns.length) {
    return rejectEdit('Không thể cập nhật sản phẩm trong đơn. Vui lòng thử lại.');
  }

  writeAuditLog(
    options.siteUrl,
    options.spHttpClient,
    stockReturns.map(
      (entry: IStockReturn): IAuditLogEntry => ({
        operationId,
        action: 'Sửa đơn',
        result: message ? 'Cần kiểm tra' : 'Thành công',
        orderId: options.orderId,
        productCode: entry.productCode,
        detail: 'Giảm ' + String(entry.quantity) + ' trong đơn.' + (message ? ' ' + message : '')
      })
    )
  );

  const stock: IStockChangeResult = await applyStockChanges({
    siteUrl: options.siteUrl,
    spHttpClient: options.spHttpClient,
    changes: stockReturns.map((entry: IStockReturn): IStockChange => ({
      productCode: entry.productCode,
      delta: entry.quantity
    })),
    action: 'Hoàn tồn do sửa đơn',
    operationId,
    orderId: options.orderId
  });
  const toStockReturn = (change: IStockChange): IStockReturn => ({
    productCode: change.productCode,
    quantity: change.delta
  });

  return {
    isEdited: true,
    message,
    items: finalLines.map((line: IOrderLine): IUserTransactionLineRecord => ({
      productCode: line.productCode,
      legalEntity: line.legalEntity,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      lineTotal: line.lineTotal
    })),
    totalAmount: getTotalAmount(finalLines),
    totalQuantity: getTotalQuantity(finalLines),
    restoredStock: stock.applied.map(toStockReturn),
    unresolvedStock: stock.notApplied.concat(stock.unresolved).map(toStockReturn)
  };
}
