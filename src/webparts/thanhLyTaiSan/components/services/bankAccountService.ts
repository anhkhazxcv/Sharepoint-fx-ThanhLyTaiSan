import type { SPHttpClient } from '@microsoft/sp-http';
import { LST_THONG_TIN_NGAN_HANG } from '../constants/sharePointLists';
import type { IAssetItem } from '../types';
import { createOperationId, writeAuditLog } from './auditLogService';
import { getAllTransactions, type IUserTransactionLineRecord, type IUserTransactionRecord } from './orderTransactionService';
import {
  createConflictError,
  deleteListItemById,
  getListItems,
  getNumberValue,
  getODataEtag,
  getStringValue,
  postListItem,
  updateListItemById,
  type TSharePointItem
} from './sharePointListUtils';

const PAID_STATUS: string = 'Đã thanh toán';

export interface IBankAccount {
  id: number;
  etag: string;
  legalEntity: string;
  accountNumber: string;
}

export interface IBankAccountOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
}

export async function loadBankAccounts(options: IBankAccountOptions): Promise<IBankAccount[]> {
  const items: TSharePointItem[] = await getListItems(
    options.siteUrl,
    options.spHttpClient,
    LST_THONG_TIN_NGAN_HANG,
    ['Id', 'NamePeople', 'STK'],
    undefined,
    true
  );

  return items.map((item: TSharePointItem): IBankAccount => ({
    id: getNumberValue(item, ['Id', 'ID']),
    etag: getODataEtag(item) || '',
    legalEntity: getStringValue(item, ['NamePeople']),
    accountNumber: getStringValue(item, ['STK'])
  }));
}

/** Bỏ khoảng trắng; chỉ nhận chữ số để QR và màn Đối soát (so theo chữ số) hiểu cùng một số. */
export function normalizeAccountInput(value: string): string {
  return value.replace(/\s/g, '');
}

export function isValidAccountNumber(value: string): boolean {
  return /^\d{6,20}$/.test(value);
}

/** Đơn không lưu số tài khoản, nên đơn chưa thanh toán sẽ đổi theo khi sửa tài khoản của pháp nhân. */
export function countUnpaidOrders(
  transactions: IUserTransactionRecord[],
  assets: IAssetItem[],
  legalEntity: string
): number {
  const entityByCode: Record<string, string> = {};
  assets.forEach((asset: IAssetItem): void => {
    entityByCode[asset.assetCode] = asset.legalEntity;
  });

  return transactions.filter(
    (transaction: IUserTransactionRecord): boolean =>
      transaction.paymentStatus !== PAID_STATUS &&
      transaction.items.some(
        (line: IUserTransactionLineRecord) =>
          (line.legalEntity || entityByCode[line.productCode] || '') === legalEntity
      )
  ).length;
}

/** Đọc lại đơn từ SharePoint để quyết định cho đổi hoặc xóa tài khoản. */
export async function getUnpaidOrderCount(
  options: IBankAccountOptions,
  assets: IAssetItem[],
  legalEntity: string
): Promise<number> {
  return countUnpaidOrders(await getAllTransactions(options.siteUrl, options.spHttpClient), assets, legalEntity);
}

function logChange(options: IBankAccountOptions, detail: string): void {
  writeAuditLog(options.siteUrl, options.spHttpClient, [
    { operationId: createOperationId(), action: 'Đổi tài khoản nhận tiền', result: 'Thành công', detail }
  ]);
}

function describe(account: { legalEntity: string; accountNumber: string }): string {
  return (account.legalEntity || '(trống)') + ' - ' + (account.accountNumber || '(trống)');
}

/** `current` là dòng admin đang nhìn thấy; undefined là thêm mới. */
export async function saveBankAccount(
  options: IBankAccountOptions,
  current: IBankAccount | undefined,
  legalEntity: string,
  accountNumber: string
): Promise<void> {
  // Mỗi pháp nhân chỉ một dòng: nếu trùng, app không biết dùng tài khoản nào.
  const isDuplicated: boolean = (await loadBankAccounts(options)).some(
    (account: IBankAccount) => account.legalEntity === legalEntity && (!current || account.id !== current.id)
  );

  // Đổi số cho một dòng vốn đã trùng từ trước thì vẫn cho, để admin dọn dữ liệu cũ.
  if (isDuplicated && (!current || current.legalEntity !== legalEntity)) {
    throw createConflictError();
  }

  const payload: Record<string, unknown> = { NamePeople: legalEntity, STK: accountNumber };

  if (current) {
    await updateListItemById(
      options.siteUrl,
      options.spHttpClient,
      LST_THONG_TIN_NGAN_HANG,
      current.id,
      payload,
      current.etag
    );
    logChange(options, describe(current) + ' → ' + describe({ legalEntity, accountNumber }));
    return;
  }

  await postListItem(options.siteUrl, options.spHttpClient, LST_THONG_TIN_NGAN_HANG, {
    Title: legalEntity,
    ...payload
  });
  logChange(options, 'Thêm ' + describe({ legalEntity, accountNumber }));
}

export async function deleteBankAccount(options: IBankAccountOptions, account: IBankAccount): Promise<void> {
  await deleteListItemById(
    options.siteUrl,
    options.spHttpClient,
    LST_THONG_TIN_NGAN_HANG,
    account.id,
    account.etag
  );
  logChange(options, 'Xóa ' + describe(account));
}
