import type { SPHttpClient } from '@microsoft/sp-http';
import { LST_SAN_PHAM } from '../constants/sharePointLists';
import type { IAssetImportOperation } from './assetImportUtils';
import { createOperationId, writeAuditLog } from './auditLogService';
import { executeImportBatches, type ISharePointBatchResult } from './sharePointBatchUtils';
import { getListItems, getNumberValue, type TSharePointItem } from './sharePointListUtils';

export interface IAssetDeleteResult {
  total: number;
  deleted: number;
  failed: number;
  errors: string[];
}

export interface IAssetDeleteOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  itemIds: number[];
  onProgress?: (completedBatches: number, totalBatches: number) => void;
}

// Lấy Id trực tiếp từ list để không bỏ sót dòng trống hoặc trùng ProductCode.
export async function loadAllAssetItemIds(siteUrl: string, spHttpClient: SPHttpClient): Promise<number[]> {
  const items: TSharePointItem[] = await getListItems(siteUrl, spHttpClient, LST_SAN_PHAM, ['Id']);

  return items
    .map((item: TSharePointItem): number => getNumberValue(item, ['Id', 'ID']))
    .filter((itemId: number): boolean => itemId > 0);
}

export async function deleteAssetItems(options: IAssetDeleteOptions): Promise<IAssetDeleteResult> {
  const operations: IAssetImportOperation[] = options.itemIds.map((itemId: number): IAssetImportOperation => ({
    type: 'recycle',
    productCode: '',
    itemId,
    payload: {}
  }));
  const batchResult: ISharePointBatchResult = await executeImportBatches(
    options.siteUrl,
    options.spHttpClient,
    LST_SAN_PHAM,
    operations,
    options.onProgress
  );

  writeAuditLog(options.siteUrl, options.spHttpClient, [
    {
      operationId: createOperationId(),
      action: 'Xóa tài sản',
      result: batchResult.failedCount > 0 ? 'Cần kiểm tra' : 'Thành công',
      detail: 'Đã xóa ' + String(batchResult.successCount) + '/' + String(operations.length) + ' tài sản.'
    }
  ]);

  return {
    total: operations.length,
    deleted: batchResult.successCount,
    failed: batchResult.failedCount,
    errors: batchResult.errors
  };
}
