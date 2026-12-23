jest.mock('@microsoft/sp-http', () => ({
  SPHttpClient: {
    configurations: {
      v1: {}
    }
  }
}));

import type { SPHttpClient } from '@microsoft/sp-http';
import * as auditLogService from './auditLogService';
import {
  findConfigRecord,
  getLatestPurchaseConfig,
  getStopSellingConfig,
  invalidateConfigCache,
  isUserBlacklisted,
  isUserInBlacklistValue,
  parseBlacklistEmails,
  saveConfigValue,
  updateStartOrderConfig,
  type IConfigRecord
} from './configService';
import * as sharePointListUtils from './sharePointListUtils';

describe('configService.getStopSellingConfig', () => {
  const siteUrl: string = 'https://contoso.sharepoint.com/sites/assets';
  const spHttpClient = ({} as unknown) as SPHttpClient;

  afterEach(() => {
    invalidateConfigCache(siteUrl);
    jest.restoreAllMocks();
  });

  it('returns true when StopSelling Value is true', async () => {
    jest.spyOn(sharePointListUtils, 'getListItems').mockResolvedValue([
      {
        Title: 'StopSelling',
        Value: 'true'
      }
    ]);

    await expect(getStopSellingConfig(siteUrl, spHttpClient)).resolves.toBe(true);
  });

  it('returns false when StopSelling config is missing', async () => {
    jest.spyOn(sharePointListUtils, 'getListItems').mockResolvedValue([]);

    await expect(getStopSellingConfig(siteUrl, spHttpClient)).resolves.toBe(false);
  });

  it('returns false when StopSelling Value is false', async () => {
    jest.spyOn(sharePointListUtils, 'getListItems').mockResolvedValue([
      {
        Title: 'StopSelling',
        Value: 'false'
      }
    ]);

    await expect(getStopSellingConfig(siteUrl, spHttpClient)).resolves.toBe(false);
  });
});

describe('configService.isUserInBlacklistValue', () => {
  it('returns true when user email is contained in blacklist string', () => {
    expect(isUserInBlacklistValue('a@x.com;b@x.com', 'a@x.com')).toBe(true);
    expect(isUserInBlacklistValue('a@x.com;b@x.com', 'b@x.com')).toBe(true);
  });

  it('returns false when user email is not in blacklist string', () => {
    expect(isUserInBlacklistValue('a@x.com;b@x.com', 'c@x.com')).toBe(false);
  });

  it('returns false when blacklist value is empty or undefined', () => {
    expect(isUserInBlacklistValue(undefined, 'a@x.com')).toBe(false);
    expect(isUserInBlacklistValue('', 'a@x.com')).toBe(false);
  });

  it('returns false when user email is empty', () => {
    expect(isUserInBlacklistValue('a@x.com;b@x.com', '')).toBe(false);
    expect(isUserInBlacklistValue('a@x.com;b@x.com', '   ')).toBe(false);
  });
});

describe('configService.isUserBlacklisted', () => {
  const siteUrl: string = 'https://contoso.sharepoint.com/sites/assets';
  const spHttpClient = ({} as unknown) as SPHttpClient;

  afterEach(() => {
    invalidateConfigCache(siteUrl);
    jest.restoreAllMocks();
  });

  it('returns true when BlackListUser config contains user email', async () => {
    jest.spyOn(sharePointListUtils, 'getListItems').mockResolvedValue([
      {
        Title: 'BlackListUser',
        Value: 'blocked@mag.com.vn;other@mag.com.vn'
      }
    ]);

    await expect(isUserBlacklisted(siteUrl, spHttpClient, 'blocked@mag.com.vn')).resolves.toBe(true);
  });

  it('returns false when BlackListUser config is missing', async () => {
    jest.spyOn(sharePointListUtils, 'getListItems').mockResolvedValue([]);

    await expect(isUserBlacklisted(siteUrl, spHttpClient, 'user@mag.com.vn')).resolves.toBe(false);
  });
});

describe('configService blacklist', () => {
  it('so đúng từng email, không phân biệt hoa thường', () => {
    expect(isUserInBlacklistValue('tuan@x.com', 'an@x.com')).toBe(false);
    expect(isUserInBlacklistValue('Tuan@X.com', 'tuan@x.com')).toBe(true);
  });

  it('tách được nhiều kiểu ngăn cách và ô rich text', () => {
    expect(parseBlacklistEmails('a@x.com; B@x.com,a@x.com\nc@x.com')).toEqual(['a@x.com', 'b@x.com', 'c@x.com']);
    expect(parseBlacklistEmails('<div class="ExternalClass1">a@x.com;&nbsp;b@x.com</div>')).toEqual([
      'a@x.com',
      'b@x.com'
    ]);
    expect(parseBlacklistEmails(undefined)).toEqual([]);
  });
});

describe('configService đọc và lưu cấu hình', () => {
  const siteUrl: string = 'https://contoso.sharepoint.com/sites/assets';
  const spHttpClient = ({} as unknown) as SPHttpClient;
  const record: IConfigRecord = { id: 3, etag: '"7"', title: 'MaxOrder', label: '', value: '10' };
  let writeLog: jest.SpyInstance;
  let update: jest.SpyInstance;
  let post: jest.SpyInstance;

  beforeEach(() => {
    writeLog = jest.spyOn(auditLogService, 'writeAuditLog').mockImplementation(() => undefined);
    update = jest.spyOn(sharePointListUtils, 'updateListItemById').mockResolvedValue(undefined);
    post = jest.spyOn(sharePointListUtils, 'postListItem').mockResolvedValue(undefined);
  });

  afterEach(() => {
    invalidateConfigCache(siteUrl);
    jest.restoreAllMocks();
  });

  it('ưu tiên Title, không có mới dùng Label', () => {
    const byLabel: IConfigRecord = { ...record, id: 4, title: 'Hạn mức', label: 'MaxOrder' };
    expect(findConfigRecord([record, byLabel], 'MaxOrder')).toBe(record);
    expect(findConfigRecord([byLabel], 'MaxOrder')).toBe(byLabel);
    expect(findConfigRecord([record], 'StopSelling')).toBeUndefined();
  });

  it('ghi kèm ETag và ghi nhật ký giá trị cũ, mới', async () => {
    await saveConfigValue(siteUrl, spHttpClient, 'MaxOrder', '5', record);

    expect(update).toHaveBeenCalledWith(siteUrl, spHttpClient, 'lstConfig', 3, { Value: '5' }, '"7"');
    expect(writeLog.mock.calls[0][2]).toMatchObject([{ action: 'Đổi cấu hình', detail: 'MaxOrder: 10 → 5' }]);
  });

  it('không ghi nhật ký khi lưu bị xung đột', async () => {
    update.mockRejectedValue(sharePointListUtils.createConflictError());

    await expect(saveConfigValue(siteUrl, spHttpClient, 'MaxOrder', '5', record)).rejects.toMatchObject({
      name: 'SharePointConflictError'
    });
    expect(writeLog).not.toHaveBeenCalled();
  });

  it('chưa có key thì tạo mới, nhưng không tạo trùng khi người khác vừa tạo', async () => {
    const getItems = jest.spyOn(sharePointListUtils, 'getListItems').mockResolvedValue([]);
    await saveConfigValue(siteUrl, spHttpClient, 'LowStockThreshold', '4', undefined);
    expect(post).toHaveBeenCalledWith(siteUrl, spHttpClient, 'lstConfig', { Title: 'LowStockThreshold', Value: '4' });

    getItems.mockResolvedValue([{ Id: 9, Title: 'LowStockThreshold', Value: '2' }]);
    await expect(
      saveConfigValue(siteUrl, spHttpClient, 'LowStockThreshold', '4', undefined)
    ).rejects.toMatchObject({ name: 'SharePointConflictError' });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('mở phiên cập nhật đúng dòng StartOrder', async () => {
    jest
      .spyOn(sharePointListUtils, 'getListItems')
      .mockResolvedValue([{ Id: 1, Title: 'StartOrder', Value: 'false', '@odata.etag': '"2"' }]);

    await updateStartOrderConfig(siteUrl, spHttpClient, true);
    expect(update).toHaveBeenCalledWith(siteUrl, spHttpClient, 'lstConfig', 1, { Value: 'true' }, '"2"');
  });

  it('kiểm tra lúc đặt hàng không dùng cache', async () => {
    const getItems = jest
      .spyOn(sharePointListUtils, 'getListItems')
      .mockResolvedValue([{ Title: 'StopSelling', Value: 'false' }]);
    await getStopSellingConfig(siteUrl, spHttpClient);

    getItems.mockResolvedValue([{ Title: 'StopSelling', Value: 'true' }]);
    await expect(getLatestPurchaseConfig(siteUrl, spHttpClient)).resolves.toMatchObject({
      isStopSelling: true,
      maxOrder: 10
    });
  });
});
