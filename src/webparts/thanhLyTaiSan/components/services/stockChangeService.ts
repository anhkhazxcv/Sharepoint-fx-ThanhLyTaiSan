import { SPHttpClient, SPHttpClientResponse } from '@microsoft/sp-http';
import { LST_SAN_PHAM } from '../constants/sharePointLists';
import type { IAssetImportOperation } from './assetImportUtils';
import { writeAuditLog, type IAuditLogEntry } from './auditLogService';
import { executeSharePointBatch, sleep, type ISharePointBatchResult } from './sharePointBatchUtils';
import { buildOrFilter, getNumberValue, getStringValue, type TSharePointItem } from './sharePointListUtils';

const MAX_ATTEMPTS: number = 12;
const MAX_READ_FAILURES: number = 3;
const BASE_DELAY_MS: number = 200;
const MAX_DELAY_MS: number = 3000;

export interface IAssetStockSnapshot {
  itemId: number;
  productCode: string;
  stock: number;
  etag: string;
}

export interface IStockChange {
  productCode: string;
  /** Âm là trừ tồn, dương là hoàn tồn. */
  delta: number;
}

export interface IAppliedStockChange extends IStockChange {
  itemId: number;
  previousStock: number;
}

export interface IApplyStockChangesOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  changes: IStockChange[];
  action: string;
  operationId: string;
  orderId?: string;
}

export interface IStockChangeResult {
  applied: IAppliedStockChange[];
  /** Mã sản phẩm không đủ hàng (chỉ khi trừ tồn). */
  insufficient: string[];
  /** Chắc chắn chưa ghi. */
  notApplied: IStockChange[];
  /** Không biết đã ghi hay chưa (mất kết nối giữa chừng): không thử lại để tránh ghi hai lần. */
  unresolved: IStockChange[];
  lastError?: Error;
}

function getODataEtag(item: TSharePointItem): string | undefined {
  const etagValue: unknown = item['@odata.etag'];

  if (typeof etagValue === 'string' && etagValue.trim() !== '') {
    return etagValue;
  }

  return undefined;
}

function getUniqueTrimmedCodes(productCodes: string[]): string[] {
  const seen: { [key: string]: boolean } = {};
  const result: string[] = [];

  productCodes.forEach((productCode: string) => {
    const trimmed: string = productCode.trim();

    if (trimmed === '' || seen[trimmed]) {
      return;
    }

    seen[trimmed] = true;
    result.push(trimmed);
  });

  return result;
}

export async function getAssetStockSnapshots(
  siteUrl: string,
  spHttpClient: SPHttpClient,
  productCodes: string[]
): Promise<Map<string, IAssetStockSnapshot>> {
  const snapshotMap: Map<string, IAssetStockSnapshot> = new Map<string, IAssetStockSnapshot>();
  const normalizedCodes: string[] = getUniqueTrimmedCodes(productCodes);

  if (!normalizedCodes.length) {
    return snapshotMap;
  }

  const filterQuery: string = buildOrFilter('ProductCode', normalizedCodes);
  const requestUrl: string =
    siteUrl.replace(/\/$/, '') +
    "/_api/web/lists/getbytitle('" +
    encodeURIComponent(LST_SAN_PHAM) +
    "')/items?$select=Id,ProductCode,Stock&$filter=" +
    encodeURIComponent(filterQuery);
  const response: SPHttpClientResponse = await spHttpClient.get(
    requestUrl,
    SPHttpClient.configurations.v1,
    {
      headers: {
        Accept: 'application/json;odata.metadata=minimal'
      }
    }
  );

  if (!response.ok) {
    const errorText: string = await response.text();
    throw new Error('Không thể đọc tồn kho sản phẩm từ SharePoint list ' + LST_SAN_PHAM + '. Response: ' + errorText);
  }

  const json: { value?: TSharePointItem[] } = (await response.json()) as { value?: TSharePointItem[] };
  const items: TSharePointItem[] = Array.isArray(json.value) ? json.value : [];

  items.forEach((item: TSharePointItem): void => {
    const itemId: number = getNumberValue(item, ['Id', 'ID']);
    const etag: string | undefined = getODataEtag(item);
    const resolvedProductCode: string = getStringValue(item, ['ProductCode']);

    if (!itemId || !etag || !resolvedProductCode) {
      return;
    }

    snapshotMap.set(resolvedProductCode.trim().toUpperCase(), {
      itemId,
      productCode: resolvedProductCode,
      stock: getNumberValue(item, ['Stock'], 0),
      etag
    });
  });

  return snapshotMap;
}

function isSafeToRetry(statusCode: number | undefined, delta: number): boolean {
  // 412: người khác vừa sửa; 429: SharePoint từ chối vì quá tải. Cả hai đều chắc chắn chưa ghi.
  // 503 có thể đã ghi: chỉ thử lại khi trừ tồn (sai lệch nếu có là thiếu hàng, không phải bán vượt).
  return statusCode === 412 || statusCode === 429 || (statusCode === 503 && delta < 0);
}

function isDefinitelyRejected(statusCode: number | undefined): boolean {
  return statusCode !== undefined && statusCode >= 400 && statusCode < 500;
}

/**
 * Nơi duy nhất thay đổi tồn kho khi mua, hủy hoặc sửa đơn.
 * Luôn cộng/trừ trên số mới nhất kèm ETag; bị tranh chấp thì đọc lại và thử tiếp, không ghi đè thay đổi của người khác.
 */
export async function applyStockChanges(options: IApplyStockChangesOptions): Promise<IStockChangeResult> {
  const result: IStockChangeResult = { applied: [], insufficient: [], notApplied: [], unresolved: [] };
  let pending: IStockChange[] = options.changes;
  let readFailures: number = 0;
  let lastError: Error | undefined;

  for (let attempt: number = 0; attempt < MAX_ATTEMPTS && pending.length; attempt += 1) {
    if (attempt > 0) {
      // Chờ ngẫu nhiên để nhiều người không thử lại cùng một lúc.
      const delay: number = Math.min(BASE_DELAY_MS * Math.pow(2, attempt - 1), MAX_DELAY_MS);
      await sleep(delay * (0.3 + Math.random() * 0.7));
    }

    let snapshots: Map<string, IAssetStockSnapshot>;

    try {
      snapshots = await getAssetStockSnapshots(
        options.siteUrl,
        options.spHttpClient,
        pending.map((change: IStockChange) => change.productCode)
      );
      readFailures = 0;
      lastError = undefined;
    } catch (error) {
      lastError = error as Error;
      readFailures += 1;

      if (readFailures >= MAX_READ_FAILURES) {
        break;
      }
      continue;
    }

    const ready: Array<{ change: IStockChange; snapshot: IAssetStockSnapshot }> = [];
    const missing: IStockChange[] = [];

    pending.forEach((change: IStockChange): void => {
      const snapshot: IAssetStockSnapshot | undefined = snapshots.get(change.productCode.trim().toUpperCase());

      if (change.delta < 0 && (!snapshot || snapshot.stock + change.delta < 0)) {
        result.insufficient.push(change.productCode);
      } else if (!snapshot) {
        missing.push(change);
      } else {
        ready.push({ change, snapshot });
      }
    });

    if (result.insufficient.length) {
      break;
    }

    result.notApplied = result.notApplied.concat(missing);
    pending = [];

    const logs: IAuditLogEntry[] = [];
    const addLog = (entry: { change: IStockChange; snapshot: IAssetStockSnapshot }, isApplied: boolean, detail?: string): void => {
      logs.push({
        operationId: options.operationId,
        action: options.action,
        result: isApplied ? 'Thành công' : 'Cần kiểm tra',
        orderId: options.orderId,
        productCode: entry.change.productCode,
        stockBefore: entry.snapshot.stock,
        quantityChange: entry.change.delta,
        stockAfter: entry.snapshot.stock + entry.change.delta,
        detail
      });
    };

    try {
      const batchResult: ISharePointBatchResult = await executeSharePointBatch(
        options.siteUrl,
        options.spHttpClient,
        LST_SAN_PHAM,
        ready.map(
          (entry: { change: IStockChange; snapshot: IAssetStockSnapshot }): IAssetImportOperation => ({
            type: 'update',
            productCode: entry.change.productCode,
            itemId: entry.snapshot.itemId,
            etag: entry.snapshot.etag,
            payload: { Stock: entry.snapshot.stock + entry.change.delta }
          })
        )
      );

      ready.forEach((entry: { change: IStockChange; snapshot: IAssetStockSnapshot }, index: number): void => {
        const statusCode: number | undefined = batchResult.statusCodes[index];

        if (batchResult.operationSuccess[index]) {
          result.applied.push({ ...entry.change, itemId: entry.snapshot.itemId, previousStock: entry.snapshot.stock });
          addLog(entry, true);
        } else if (isSafeToRetry(statusCode, entry.change.delta)) {
          pending.push(entry.change);
        } else if (isDefinitelyRejected(statusCode)) {
          result.notApplied.push(entry.change);
          lastError = new Error(batchResult.errors.join(' '));
        } else {
          result.unresolved.push(entry.change);
          lastError = new Error(batchResult.errors.join(' '));
          addLog(entry, false, 'Không rõ đã ghi hay chưa. ' + batchResult.errors.join(' '));
        }
      });
    } catch (error) {
      lastError = error as Error;
      ready.forEach((entry: { change: IStockChange; snapshot: IAssetStockSnapshot }): void => {
        result.unresolved.push(entry.change);
        addLog(entry, false, 'Mất kết nối, không rõ đã ghi hay chưa.');
      });
    }

    writeAuditLog(options.siteUrl, options.spHttpClient, logs);

    // Trừ tồn đã hỏng một dòng thì cả đơn không thành: không trừ thêm các dòng còn lại.
    if (options.changes[0].delta < 0 && (result.notApplied.length || result.unresolved.length)) {
      break;
    }
  }

  result.notApplied = result.notApplied.concat(pending);

  // Hoàn tồn không thành là việc admin phải xử lý tay; trừ tồn không thành thì chưa đổi gì nên không cần ghi.
  writeAuditLog(
    options.siteUrl,
    options.spHttpClient,
    result.notApplied
      .filter((change: IStockChange) => change.delta > 0)
      .map(
        (change: IStockChange): IAuditLogEntry => ({
          operationId: options.operationId,
          action: options.action,
          result: 'Thất bại',
          orderId: options.orderId,
          productCode: change.productCode,
          quantityChange: change.delta,
          detail: 'Chưa hoàn được tồn kho, cần cộng tay.'
        })
      )
  );

  return { ...result, lastError };
}
