jest.mock('@microsoft/sp-http', () => ({ SPHttpClient: { configurations: { v1: {} } } }));

import type { SPHttpClient } from '@microsoft/sp-http';
import type { IAssetItem } from '../types';
import * as auditLogService from './auditLogService';
import {
  countUnpaidOrders,
  deleteBankAccount,
  isValidAccountNumber,
  saveBankAccount,
  type IBankAccount
} from './bankAccountService';
import type { IUserTransactionRecord } from './orderTransactionService';
import * as sharePointListUtils from './sharePointListUtils';

const options = { siteUrl: 'https://contoso.sharepoint.com', spHttpClient: ({} as unknown) as SPHttpClient };
const current: IBankAccount = { id: 1, etag: '"4"', legalEntity: 'MAG', accountNumber: '0111222333' };

function createOrder(paymentStatus: string, legalEntity: string, productCode: string): IUserTransactionRecord {
  return ({ paymentStatus, items: [{ legalEntity, productCode }] } as unknown) as IUserTransactionRecord;
}

describe('bankAccountService', () => {
  let update: jest.SpyInstance;
  let post: jest.SpyInstance;
  let remove: jest.SpyInstance;
  let writeLog: jest.SpyInstance;

  beforeEach(() => {
    jest.spyOn(sharePointListUtils, 'getListItems').mockResolvedValue([
      { Id: 1, NamePeople: 'MAG', STK: '0111222333' },
      { Id: 2, NamePeople: 'MGR', STK: '0999888777' }
    ]);
    update = jest.spyOn(sharePointListUtils, 'updateListItemById').mockResolvedValue(undefined);
    post = jest.spyOn(sharePointListUtils, 'postListItem').mockResolvedValue(undefined);
    remove = jest.spyOn(sharePointListUtils, 'deleteListItemById').mockResolvedValue(undefined);
    writeLog = jest.spyOn(auditLogService, 'writeAuditLog').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sửa kèm ETag, giữ số 0 đầu và ghi nhật ký số cũ, số mới', async () => {
    await saveBankAccount(options, current, 'MAG', '0444555666');

    expect(update.mock.calls[0].slice(2)).toEqual([
      'lstThongTinNganHang',
      1,
      { NamePeople: 'MAG', STK: '0444555666' },
      '"4"'
    ]);
    expect(writeLog.mock.calls[0][2]).toMatchObject([
      { action: 'Đổi tài khoản nhận tiền', detail: 'MAG - 0111222333 → MAG - 0444555666' }
    ]);
  });

  it('không cho hai dòng cùng pháp nhân', async () => {
    await expect(saveBankAccount(options, undefined, 'MGR', '0444555666')).rejects.toMatchObject({
      name: 'SharePointConflictError'
    });
    await expect(saveBankAccount(options, current, 'MGR', '0444555666')).rejects.toMatchObject({
      name: 'SharePointConflictError'
    });
    expect(post).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('thêm mới và xóa', async () => {
    await saveBankAccount(options, undefined, 'MHG', '0444555666');
    expect(post.mock.calls[0][3]).toEqual({ Title: 'MHG', NamePeople: 'MHG', STK: '0444555666' });

    await deleteBankAccount(options, current);
    expect(remove.mock.calls[0].slice(2)).toEqual(['lstThongTinNganHang', 1, '"4"']);
  });

  it('đếm đơn chưa thanh toán theo pháp nhân của dòng đơn, thiếu thì theo tài sản', () => {
    const assets: IAssetItem[] = [({ assetCode: 'TS01', legalEntity: 'MAG' } as unknown) as IAssetItem];
    const orders: IUserTransactionRecord[] = [
      createOrder('Chờ xác nhận', 'MAG', 'TS09'),
      createOrder('Chờ xác nhận', '', 'TS01'),
      createOrder('Đã thanh toán', 'MAG', 'TS01'),
      createOrder('Chờ xác nhận', 'MGR', 'TS01')
    ];
    expect(countUnpaidOrders(orders, assets, 'MAG')).toBe(2);
  });

  it('chỉ nhận số tài khoản gồm chữ số', () => {
    expect(isValidAccountNumber('0111222333')).toBe(true);
    expect(isValidAccountNumber('01112A2333')).toBe(false);
    expect(isValidAccountNumber('123')).toBe(false);
  });
});
