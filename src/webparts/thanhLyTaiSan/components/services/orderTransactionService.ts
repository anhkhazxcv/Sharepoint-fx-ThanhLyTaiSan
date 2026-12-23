import { HANDOVER_STATUS, PAYMENT_STATUS } from '../constants/orderStatus';
import type { IOrderDetail, IOrderItem, IUserTransactionLineRecord, IUserTransactionRecord } from '../types';
import type { SPHttpClient } from '@microsoft/sp-http';
import {
  buildOrFilter,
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
import { executeSharePointBatch } from './sharePointBatchUtils';

const ORDER_DETAIL_FILTER_BATCH_SIZE: number = 40;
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
      status: getStringValue(item, ['Status'], HANDOVER_STATUS.notReady),
      paymentStatus: getStringValue(item, ['PaymentStatus'], PAYMENT_STATUS.pending),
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
    if (currentStatus && currentStatus !== PAYMENT_STATUS.pending && !isRetryOfSameRef) {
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

/** Các dòng hiện có trên SharePoint của một đơn. */
export async function getOrderLines(
  siteUrl: string,
  spHttpClient: SPHttpClient,
  orderId: string
): Promise<IUserTransactionLineRecord[]> {
  return buildDetailMap(await getOrderDetailItemsByOrderIds(siteUrl, spHttpClient, [orderId]))[orderId] || [];
}
