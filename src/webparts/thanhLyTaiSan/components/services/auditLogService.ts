import { SPHttpClient, type SPHttpClientResponse } from '@microsoft/sp-http';
import { LST_LOG } from '../constants/sharePointLists';
import type { IAssetImportOperation } from './assetImportUtils';
import { buildOrFilter, getNumberValue, getStringValue, type TSharePointItem } from './sharePointListUtils';
import { executeImportBatches, type ISharePointBatchResult } from './sharePointBatchUtils';

export type TAuditResult = 'Thành công' | 'Thất bại' | 'Cần kiểm tra';

export interface IAuditLogEntry {
  /** Chung cho mọi dòng của một lần thao tác (ví dụ một lần đặt hàng). */
  operationId: string;
  action: string;
  result: TAuditResult;
  orderId?: string;
  productCode?: string;
  stockBefore?: number;
  quantityChange?: number;
  stockAfter?: number;
  detail?: string;
}

const HTTP_NOT_FOUND: number = 404;
const MAX_DETAIL_LENGTH: number = 1000;
let isLogListMissing: boolean = false;

export function createOperationId(): string {
  return new Date().getTime().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}

/** Người thực hiện và thời gian lấy từ cột Created By / Created của SharePoint. */
function toPayload(entry: IAuditLogEntry): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    Title: entry.action,
    Result: entry.result,
    OperationId: entry.operationId
  };

  if (entry.orderId) {
    payload.OrderId = entry.orderId;
  }
  if (entry.productCode) {
    payload.ProductCode = entry.productCode;
  }
  if (entry.stockBefore !== undefined) {
    payload.StockBefore = entry.stockBefore;
  }
  if (entry.quantityChange !== undefined) {
    payload.QuantityChange = entry.quantityChange;
  }
  if (entry.stockAfter !== undefined) {
    payload.StockAfter = entry.stockAfter;
  }
  if (entry.detail) {
    payload.Detail = entry.detail.slice(0, MAX_DETAIL_LENGTH);
  }

  return payload;
}

async function sendLogs(siteUrl: string, spHttpClient: SPHttpClient, entries: IAuditLogEntry[]): Promise<void> {
  try {
    const result: ISharePointBatchResult = await executeImportBatches(
      siteUrl,
      spHttpClient,
      LST_LOG,
      entries.map(
        (entry: IAuditLogEntry): IAssetImportOperation => ({
          type: 'insert',
          productCode: entry.productCode || '',
          payload: toPayload(entry)
        })
      )
    );

    // Chưa tạo list log: ngừng thử trong phiên này để không gửi request vô ích.
    isLogListMissing = result.statusCodes.indexOf(HTTP_NOT_FOUND) >= 0;

    if (result.failedCount > 0) {
      // eslint-disable-next-line no-console
      console.warn('Không ghi được ' + String(result.failedCount) + ' dòng log. ' + result.errors.join(' '));
    }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn('Không ghi được log', error);
  }
}

/** Ghi log ở nền: không bao giờ ném lỗi, không bắt thao tác chính phải chờ. */
export function writeAuditLog(siteUrl: string, spHttpClient: SPHttpClient, entries: IAuditLogEntry[]): void {
  if (isLogListMissing || !entries.length) {
    return;
  }

  sendLogs(siteUrl, spHttpClient, entries).then(
    (): undefined => undefined,
    (): undefined => undefined
  );
}

export const AUDIT_ACTIONS: string[] = [
  'Trừ tồn khi đặt hàng',
  'Tạo đơn',
  'Hoàn tồn do đặt hàng lỗi',
  'Sửa đơn',
  'Hoàn tồn do sửa đơn',
  'Xóa đơn',
  'Hoàn tồn do xóa đơn',
  'Xác nhận thanh toán',
  'Xác nhận bàn giao',
  'Import Excel',
  'Xóa tài sản',
  'Đổi cấu hình',
  'Đổi tài khoản nhận tiền'
];

export interface IAuditLogRecord {
  id: number;
  created: string;
  userName: string;
  action: string;
  result: string;
  operationId: string;
  orderId: string;
  productCode: string;
  stockBefore?: number;
  quantityChange?: number;
  stockAfter?: number;
  detail: string;
}

export interface IAuditLogFilters {
  /** Khớp chính xác mã đơn, mã sản phẩm hoặc mã thao tác. */
  searchCode: string;
  onlyIssues: boolean;
  action: string;
}

export interface IAuditLogPage {
  records: IAuditLogRecord[];
  nextPageUrl?: string;
}

const PAGE_SIZE: number = 100;
const ISSUE_RESULTS: TAuditResult[] = ['Thất bại', 'Cần kiểm tra'];

function getOptionalNumber(item: TSharePointItem, field: string): number | undefined {
  return typeof item[field] === 'number' ? (item[field] as number) : undefined;
}

function toRecord(item: TSharePointItem): IAuditLogRecord {
  return {
    id: getNumberValue(item, ['Id', 'ID']),
    created: getStringValue(item, ['Created']),
    userName: getStringValue((item.Author || {}) as TSharePointItem, ['Title']),
    action: getStringValue(item, ['Title']),
    result: getStringValue(item, ['Result']),
    operationId: getStringValue(item, ['OperationId']),
    orderId: getStringValue(item, ['OrderId']),
    productCode: getStringValue(item, ['ProductCode']),
    stockBefore: getOptionalNumber(item, 'StockBefore'),
    quantityChange: getOptionalNumber(item, 'QuantityChange'),
    stockAfter: getOptionalNumber(item, 'StockAfter'),
    detail: getStringValue(item, ['Detail'])
  };
}

// Chỉ lọc theo cột đã đánh index (xem New-ThanhLyLogList.ps1), điều kiện hẹp nhất đứng trước,
// vì list log sẽ vượt 5000 dòng.
function buildFilter(filters: IAuditLogFilters): string {
  const parts: string[] = [];
  const code: string = filters.searchCode.trim();

  if (code) {
    parts.push(
      '(' + ['OrderId', 'ProductCode', 'OperationId'].map((field: string) => buildOrFilter(field, [code])).join(' or ') + ')'
    );
  }
  if (filters.onlyIssues) {
    parts.push('(' + buildOrFilter('Result', ISSUE_RESULTS) + ')');
  }
  if (filters.action) {
    parts.push(buildOrFilter('Title', [filters.action]));
  }

  return parts.join(' and ');
}

/** Đọc một trang log, mới nhất trước. Truyền nextPageUrl của trang trước để đọc tiếp. */
export async function getAuditLogs(
  siteUrl: string,
  spHttpClient: SPHttpClient,
  filters: IAuditLogFilters,
  nextPageUrl?: string
): Promise<IAuditLogPage> {
  const filterQuery: string = buildFilter(filters);
  const requestUrl: string =
    nextPageUrl ||
    siteUrl.replace(/\/$/, '') +
      "/_api/web/lists/getbytitle('" +
      encodeURIComponent(LST_LOG) +
      "')/items?$top=" +
      String(PAGE_SIZE) +
      '&$select=Id,Created,Title,Result,OperationId,OrderId,ProductCode,StockBefore,QuantityChange,StockAfter,Detail,Author/Title' +
      '&$expand=Author&$orderby=Id desc' +
      (filterQuery ? '&$filter=' + encodeURIComponent(filterQuery) : '');
  const response: SPHttpClientResponse = await spHttpClient.get(requestUrl, SPHttpClient.configurations.v1, {
    headers: { Accept: 'application/json;odata.metadata=none' }
  });

  if (response.status === HTTP_NOT_FOUND) {
    throw new Error('Chưa có bảng log (' + LST_LOG + ') trên SharePoint. Vui lòng chạy script tạo bảng log trước.');
  }

  if (!response.ok) {
    throw new Error('Không thể tải nhật ký (HTTP ' + String(response.status) + '). Vui lòng thử lại.');
  }

  const json: { value?: TSharePointItem[]; '@odata.nextLink'?: string } = await response.json();

  return { records: (json.value || []).map(toRecord), nextPageUrl: json['@odata.nextLink'] };
}

/** Đưa các dòng log vào Thùng rác. Trả về số dòng xóa được và không xóa được. */
export async function deleteAuditLogs(
  siteUrl: string,
  spHttpClient: SPHttpClient,
  ids: number[]
): Promise<{ deleted: number; failed: number }> {
  const result: ISharePointBatchResult = await executeImportBatches(
    siteUrl,
    spHttpClient,
    LST_LOG,
    ids.map((itemId: number): IAssetImportOperation => ({ type: 'recycle', productCode: '', itemId, payload: {} }))
  );

  return { deleted: result.successCount, failed: result.failedCount };
}
