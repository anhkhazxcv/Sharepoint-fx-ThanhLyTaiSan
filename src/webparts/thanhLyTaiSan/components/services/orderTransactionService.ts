import type { SPHttpClient } from '@microsoft/sp-http';
import type { IOrderDetail, IOrderItem } from '../orderDetail/types';
import {
  buildOrFilter,
  deleteListItemById,
  escapeODataValue,
  getListItemByFilter,
  getListItems,
  getNumberValue,
  getStringValue,
  postListItem,
  updateListItemById,
  type TSharePointItem
} from './sharePointListUtils';
import { LST_CHI_TIET_DON_HANG, LST_DON_HANG } from '../constants/sharePointLists';
import type { IAssetImportOperation } from './assetImportUtils';
import { createOperationId, writeAuditLog, type TAuditResult } from './auditLogService';
import { executeSharePointBatch, sleep } from './sharePointBatchUtils';
import {
  applyStockChanges,
  type IAppliedStockChange,
  type IStockChange,
  type IStockChangeResult
} from './stockChangeService';

const ORDER_DETAIL_FILTER_BATCH_SIZE: number = 40;
const MAX_CLEANUP_ATTEMPTS: number = 4;
const CLEANUP_DELAY_MS: number = 500;
const ORDER_DETAIL_SELECT_FIELDS: string[] = ['OrderId', 'ProductCode', 'LegalEntity', 'Quantity', 'UnitPrice', 'LineTotal'];
const ORDER_HEADER_SELECT_FIELDS: string[] = [
  'OrderId',
  'EmployeeName',
  'EmployeeEmail',
  'OrderDate',
  'Created',
  'TotalQuantity',
  'TotalAmount',
  'Status',
  'PaymentStatus',
  'Id'
];
let lastGeneratedOrderId: string = '';

export interface ICreateTransactionOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  buyerName: string;
  buyerEmail: string;
  orderDetail: IOrderDetail;
}

export interface IUpdateTransactionStatusOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  orderId: string;
  status: string;
}

export interface IUpdateOrderPaymentStatusOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  orderId: string;
  paymentStatus: string;
  /**
   * Chỉ màn Đối soát truyền: Số bút toán ghi vào cột PaymentRef trong CÙNG lần cập nhật với PaymentStatus.
   * Khi có, đơn được kiểm tra lại ngay lúc ghi: phải còn "Chờ xác nhận" và tổng tiền chưa đổi.
   */
  paymentRef?: string;
  expectedTotalAmount?: number;
}

export const STOCK_INSUFFICIENT_ERROR: string = 'Insufficient stock for selected items.';
export const STOCK_CONFLICT_ERROR: string = 'Stock conflict: item was modified by another user.';

export interface IStockReservationItem {
  productCode: string;
  quantity: number;
  assetName?: string;
}

export interface IAppliedStockDeduction {
  itemId: number;
  productCode: string;
  previousStock: number;
  deductedQuantity: number;
}

export interface IReserveStockForOrderOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  items: IStockReservationItem[];
  operationId?: string;
}

export interface IReserveStockForOrderResult {
  deductions: IAppliedStockDeduction[];
}

export class StockReservationError extends Error {
  public readonly code: 'INSUFFICIENT' | 'CONFLICT';
  public readonly productNames?: string[];

  constructor(code: 'INSUFFICIENT' | 'CONFLICT', productNames?: string[]) {
    super(code === 'INSUFFICIENT' ? STOCK_INSUFFICIENT_ERROR : STOCK_CONFLICT_ERROR);
    this.code = code;
    this.productNames = productNames;
    this.name = 'StockReservationError';
  }
}

export function isStockReservationError(error: unknown): error is StockReservationError {
  if (error instanceof StockReservationError) {
    return true;
  }

  if (!error || typeof error !== 'object') {
    return false;
  }

  const candidate: Partial<StockReservationError> = error as Partial<StockReservationError>;

  return (
    candidate.name === 'StockReservationError' ||
    candidate.code === 'CONFLICT' ||
    candidate.code === 'INSUFFICIENT' ||
    candidate.message === STOCK_CONFLICT_ERROR ||
    candidate.message === STOCK_INSUFFICIENT_ERROR
  );
}

export function getStockReservationErrorMessage(error: StockReservationError): string {
  if (error.code === 'CONFLICT') {
    return 'Sản phẩm vừa được người khác đăng ký. Vui lòng kiểm tra lại giỏ hàng.';
  }

  const unavailableNames: string = (error.productNames || []).join(', ');

  return unavailableNames
    ? 'Sản phẩm không còn đủ số lượng: ' + unavailableNames
    : 'Sản phẩm không còn đủ số lượng.';
}

export interface IRollbackTransactionOrderOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  orderId: string;
}

export interface IUserTransactionLineRecord {
  productCode: string;
  legalEntity: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface IUserTransactionRecord {
  orderId: string;
  orderCode: string;
  buyerName: string;
  buyerEmail: string;
  purchaseDate: string;
  totalAmount: number;
  totalQuantity: number;
  status: string;
  paymentStatus: string;
  items: IUserTransactionLineRecord[];
}

function createTwelveDigitCandidate(): string {
  const timestampPart: string = ('000000000' + String(Date.now())).slice(-9);
  const randomPart: string = ('000' + String(Math.floor(Math.random() * 1000))).slice(-3);
  let candidate: string = timestampPart + randomPart;

  if (lastGeneratedOrderId && candidate <= lastGeneratedOrderId) {
    candidate = String(Number(lastGeneratedOrderId) + 1);
  }

  candidate = ('000000000000' + candidate).slice(-12);
  lastGeneratedOrderId = candidate;

  return candidate;
}

async function getOrderDetailItemsByOrderIds(
  siteUrl: string,
  spHttpClient: SPHttpClient,
  orderIds: string[]
): Promise<TSharePointItem[]> {
  const orderIdBatches: string[][] = [];

  for (let startIndex: number = 0; startIndex < orderIds.length; startIndex += ORDER_DETAIL_FILTER_BATCH_SIZE) {
    orderIdBatches.push(orderIds.slice(startIndex, startIndex + ORDER_DETAIL_FILTER_BATCH_SIZE));
  }

  const detailItemGroups: TSharePointItem[][] = await Promise.all(
    orderIdBatches.map((orderIdBatch: string[]): Promise<TSharePointItem[]> => {
      return getListItems(
        siteUrl,
        spHttpClient,
        LST_CHI_TIET_DON_HANG,
        ORDER_DETAIL_SELECT_FIELDS,
        buildOrFilter('OrderId', orderIdBatch)
      );
    })
  );

  return detailItemGroups.reduce((items: TSharePointItem[], group: TSharePointItem[]): TSharePointItem[] => {
    return items.concat(group);
  }, []);
}

function buildDetailMap(orderDetailItems: TSharePointItem[]): Record<string, IUserTransactionLineRecord[]> {
  const detailMap: Record<string, IUserTransactionLineRecord[]> = {};

  orderDetailItems.forEach((item: TSharePointItem) => {
    const orderId: string = getStringValue(item, ['OrderId']);

    if (!detailMap[orderId]) {
      detailMap[orderId] = [];
    }

    detailMap[orderId].push({
      productCode: getStringValue(item, ['ProductCode']),
      legalEntity: getStringValue(item, ['LegalEntity']),
      quantity: getNumberValue(item, ['Quantity'], 0),
      unitPrice: getNumberValue(item, ['UnitPrice'], 0),
      lineTotal: getNumberValue(item, ['LineTotal'], 0)
    });
  });

  return detailMap;
}

function mapOrderHeadersToRecords(
  orderHeaders: TSharePointItem[],
  detailMap: Record<string, IUserTransactionLineRecord[]>
): IUserTransactionRecord[] {
  return orderHeaders.map((item: TSharePointItem): IUserTransactionRecord => {
    const orderId: string = getStringValue(item, ['OrderId'], 'N/A');

    return {
      orderId,
      orderCode: orderId,
      buyerName: getStringValue(item, ['EmployeeName'], 'Chưa cập nhật'),
      buyerEmail: getStringValue(item, ['EmployeeEmail'], ''),
      purchaseDate: getStringValue(item, ['OrderDate', 'Created'], new Date().toISOString()),
      totalAmount: getNumberValue(item, ['TotalAmount'], 0),
      totalQuantity: getNumberValue(item, ['TotalQuantity'], 0),
      status: getStringValue(item, ['Status'], 'Chưa bàn giao'),
      paymentStatus: getStringValue(item, ['PaymentStatus'], 'Chờ xác nhận'),
      items: detailMap[orderId] || []
    };
  });
}

async function loadTransactionRecords(
  siteUrl: string,
  spHttpClient: SPHttpClient,
  orderFilter?: string
): Promise<IUserTransactionRecord[]> {
  const orderHeaders: TSharePointItem[] = await getListItems(
    siteUrl,
    spHttpClient,
    LST_DON_HANG,
    ORDER_HEADER_SELECT_FIELDS,
    orderFilter
  );

  if (!orderHeaders.length) {
    return [];
  }

  const orderIds: string[] = orderHeaders
    .map((item: TSharePointItem) => getStringValue(item, ['OrderId']))
    .filter((value: string) => !!value);

  const orderDetailItems: TSharePointItem[] = await getOrderDetailItemsByOrderIds(siteUrl, spHttpClient, orderIds);
  const detailMap: Record<string, IUserTransactionLineRecord[]> = buildDetailMap(orderDetailItems);

  return mapOrderHeadersToRecords(orderHeaders, detailMap);
}

export async function createTransactionItem(options: ICreateTransactionOptions): Promise<void> {
  const items: IOrderItem[] = options.orderDetail.items;
  const totalQuantity: number = items.reduce((sum: number, item: IOrderItem) => sum + item.quantity, 0);

  if (!items.length) {
    throw new Error('Không có sản phẩm trong đơn hàng để tạo giao dịch.');
  }

  await postListItem(options.siteUrl, options.spHttpClient, LST_DON_HANG, {
    OrderId: options.orderDetail.orderCode,
    EmployeeName: options.buyerName,
    EmployeeEmail: options.buyerEmail,
    OrderDate: options.orderDetail.purchaseDate,
    TotalQuantity: totalQuantity,
    TotalAmount: options.orderDetail.totalAmount,
    Status: options.orderDetail.handoverStatus,
    PaymentStatus: options.orderDetail.paymentStatus,
    Note: 'Created from cart'
  });

  const detailOperations: IAssetImportOperation[] = items.map((item: IOrderItem) => ({
    type: 'insert',
    productCode: item.assetCode,
    payload: {
      OrderId: options.orderDetail.orderCode,
      ProductCode: item.assetCode,
      LegalEntity: item.legalEntity,
      Quantity: item.quantity,
      UnitPrice: item.unitPrice,
      LineTotal: item.amount
    }
  }));
  const detailBatchResult = await executeSharePointBatch(
    options.siteUrl,
    options.spHttpClient,
    LST_CHI_TIET_DON_HANG,
    detailOperations
  );

  if (detailBatchResult.failedCount > 0) {
    throw new Error(
      'Không thể tạo chi tiết đơn hàng trên SharePoint. ' + detailBatchResult.errors.join(' ')
    );
  }
}

export async function generateUniqueOrderId(siteUrl: string, spHttpClient: SPHttpClient): Promise<string> {
  let attemptIndex: number = 0;

  while (attemptIndex < 10) {
    const candidate: string = createTwelveDigitCandidate();
    const existingItem = await getListItemByFilter(
      siteUrl,
      spHttpClient,
      LST_DON_HANG,
      "OrderId eq '" + escapeODataValue(candidate) + "'"
    );

    if (!existingItem) {
      return candidate;
    }

    attemptIndex += 1;
  }

  throw new Error('Không thể sinh mã đơn hàng 12 chữ số duy nhất.');
}

export async function getTransactionsByUser(
  siteUrl: string,
  spHttpClient: SPHttpClient,
  userEmail: string
): Promise<IUserTransactionRecord[]> {
  const escapedEmail: string = escapeODataValue(userEmail);
  return loadTransactionRecords(siteUrl, spHttpClient, "EmployeeEmail eq '" + escapedEmail + "'");
}

export async function getAllTransactions(siteUrl: string, spHttpClient: SPHttpClient): Promise<IUserTransactionRecord[]> {
  return loadTransactionRecords(siteUrl, spHttpClient);
}

export async function updateTransactionStatus(options: IUpdateTransactionStatusOptions): Promise<void> {
  const listItem = await getListItemByFilter(
    options.siteUrl,
    options.spHttpClient,
    LST_DON_HANG,
    "OrderId eq '" + escapeODataValue(options.orderId) + "'"
  );

  if (!listItem) {
    throw new Error('Không tìm thấy đơn hàng để cập nhật trạng thái.');
  }

  await updateListItemById(options.siteUrl, options.spHttpClient, LST_DON_HANG, getNumberValue(listItem, ['Id']), {
    Status: options.status
  });
}

export async function updateOrderPaymentStatus(options: IUpdateOrderPaymentStatusOptions): Promise<void> {
  const listItem = await getListItemByFilter(
    options.siteUrl,
    options.spHttpClient,
    LST_DON_HANG,
    "OrderId eq '" + escapeODataValue(options.orderId) + "'",
    options.paymentRef ? ['Id', 'PaymentStatus', 'TotalAmount', 'PaymentRef'] : ['Id']
  );

  if (!listItem) {
    throw new Error('Không tìm thấy đơn hàng để cập nhật thanh toán.');
  }

  const payload: Record<string, unknown> = { PaymentStatus: options.paymentStatus };

  if (options.paymentRef) {
    // Đơn có thể đã được xác nhận hoặc sửa (giảm số lượng) sau khi admin đọc file sao kê.
    const currentStatus: string = getStringValue(listItem, ['PaymentStatus']);
    // Thử lại sau khi lần trước đã ghi xong thanh toán + Số bút toán nhưng lỗi ở bước sau: cho chạy tiếp.
    const isRetryOfSameRef: boolean =
      currentStatus === options.paymentStatus && getStringValue(listItem, ['PaymentRef']) === options.paymentRef;
    if (currentStatus && currentStatus !== 'Chờ xác nhận' && !isRetryOfSameRef) {
      throw new Error('Đơn ' + options.orderId + ' đã chuyển sang "' + currentStatus + '", không xác nhận lại.');
    }
    if (
      options.expectedTotalAmount !== undefined &&
      getNumberValue(listItem, ['TotalAmount']) !== options.expectedTotalAmount
    ) {
      throw new Error('Tổng tiền đơn ' + options.orderId + ' đã thay đổi. Tải lại danh sách rồi đối soát lại.');
    }
    payload.PaymentRef = options.paymentRef;
  }

  await updateListItemById(options.siteUrl, options.spHttpClient, LST_DON_HANG, getNumberValue(listItem, ['Id']), payload);
}

export interface IStockOperationContext {
  operationId: string;
  orderId?: string;
}

/** Cộng trả tồn kho đã trừ. Phần chưa hoàn được đã ghi vào bảng log để admin xử lý. */
export async function restoreStockDeductions(
  siteUrl: string,
  spHttpClient: SPHttpClient,
  deductions: IAppliedStockDeduction[],
  context?: IStockOperationContext
): Promise<void> {
  if (!deductions.length) {
    return;
  }

  const result: IStockChangeResult = await applyStockChanges({
    siteUrl,
    spHttpClient,
    changes: deductions.map((deduction: IAppliedStockDeduction): IStockChange => ({
      productCode: deduction.productCode,
      delta: deduction.deductedQuantity
    })),
    action: 'Hoàn tồn do đặt hàng lỗi',
    operationId: context ? context.operationId : createOperationId(),
    orderId: context ? context.orderId : undefined
  });

  if (result.notApplied.length || result.unresolved.length) {
    // eslint-disable-next-line no-console
    console.error('Không thể hoàn tác đủ tồn kho', result.notApplied.concat(result.unresolved));
  }
}

export async function reserveStockForOrder(options: IReserveStockForOrderOptions): Promise<IReserveStockForOrderResult> {
  if (options.items.some((item: IStockReservationItem) => !(item.quantity > 0))) {
    throw new Error('Số lượng trừ tồn không hợp lệ.');
  }

  const operationId: string = options.operationId || createOperationId();
  const result: IStockChangeResult = await applyStockChanges({
    siteUrl: options.siteUrl,
    spHttpClient: options.spHttpClient,
    changes: options.items.map((item: IStockReservationItem): IStockChange => ({
      productCode: item.productCode,
      delta: -item.quantity
    })),
    action: 'Trừ tồn khi đặt hàng',
    operationId
  });
  const deductions: IAppliedStockDeduction[] = result.applied.map(
    (change: IAppliedStockChange): IAppliedStockDeduction => ({
      itemId: change.itemId,
      productCode: change.productCode,
      previousStock: change.previousStock,
      deductedQuantity: -change.delta
    })
  );

  if (deductions.length === options.items.length) {
    return { deductions };
  }

  await restoreStockDeductions(options.siteUrl, options.spHttpClient, deductions, { operationId });

  if (result.insufficient.length) {
    throw new StockReservationError(
      'INSUFFICIENT',
      options.items
        .filter((item: IStockReservationItem) => result.insufficient.indexOf(item.productCode) >= 0)
        .map((item: IStockReservationItem) => item.assetName || item.productCode)
    );
  }

  if (result.lastError) {
    throw result.lastError;
  }

  throw new StockReservationError('CONFLICT');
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
  const orderItems: IUserTransactionLineRecord[] =
    buildDetailMap(await getOrderDetailItemsByOrderIds(options.siteUrl, options.spHttpClient, [options.orderId]))[
      options.orderId
    ] || [];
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

  if (headers.some((item: TSharePointItem) => getStringValue(item, ['PaymentStatus']) === 'Đã thanh toán')) {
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
