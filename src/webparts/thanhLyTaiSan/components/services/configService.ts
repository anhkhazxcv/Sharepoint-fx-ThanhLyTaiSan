import type { SPHttpClient } from '@microsoft/sp-http';
import { DEFAULT_LOW_STOCK_THRESHOLD, DEFAULT_MAX_ORDER } from '../constants/configDefaults';
import { LST_CONFIG } from '../constants/sharePointLists';
import { createOperationId, writeAuditLog } from './auditLogService';
import {
  createConflictError,
  getListItems,
  getNumberValue,
  getODataEtag,
  getStringValue,
  postListItem,
  updateListItemById,
  type TSharePointItem
} from './sharePointListUtils';

export const CONFIG_KEYS = {
  startOrder: 'StartOrder',
  stopSelling: 'StopSelling',
  maxOrder: 'MaxOrder',
  blacklist: 'BlackListUser',
  lowStockThreshold: 'LowStockThreshold'
} as const;

export type TConfigKey = typeof CONFIG_KEYS[keyof typeof CONFIG_KEYS];

const CONFIG_CACHE_TTL_MS: number = 60000;

export interface IConfigRecord {
  id: number;
  etag: string;
  title: string;
  label: string;
  value?: string;
}

/** Các điều kiện cần biết để cho phép đặt hàng. */
export interface IPurchaseConfig {
  isStarted: boolean;
  isStopSelling: boolean;
  maxOrder: number;
  blacklistValue?: string;
}

interface IConfigCacheEntry {
  expiresAt: number;
  records: IConfigRecord[];
}

const configCacheBySite: Record<string, IConfigCacheEntry> = {};

function getConfigCacheKey(siteUrl: string): string {
  return siteUrl.replace(/\/$/, '').toLowerCase();
}

function getConfigValueFromRaw(raw: unknown): string | undefined {
  if (typeof raw === 'string' && raw.trim() !== '') {
    return raw.trim();
  }

  if (typeof raw === 'boolean') {
    return raw ? 'true' : 'false';
  }

  if (typeof raw === 'number') {
    return String(raw);
  }

  return undefined;
}

/** Đọc thẳng từ SharePoint, bỏ qua cache. */
export async function loadConfigRecords(siteUrl: string, spHttpClient: SPHttpClient): Promise<IConfigRecord[]> {
  const items: TSharePointItem[] = await getListItems(
    siteUrl,
    spHttpClient,
    LST_CONFIG,
    ['Id', 'Title', 'Label', 'Value'],
    undefined,
    true
  );

  return items.map((item: TSharePointItem): IConfigRecord => ({
    id: getNumberValue(item, ['Id', 'ID']),
    etag: getODataEtag(item) || '',
    title: getStringValue(item, ['Title']),
    label: getStringValue(item, ['Label']),
    value: getConfigValueFromRaw(item.Value)
  }));
}

/** Ưu tiên khớp Title, không có mới dùng Label. Trùng key thì lấy dòng cuối, để đọc và ghi luôn cùng một dòng. */
export function findConfigRecord(records: IConfigRecord[], key: string): IConfigRecord | undefined {
  const byTitle: IConfigRecord[] = records.filter((record: IConfigRecord) => record.title === key);

  if (byTitle.length) {
    return byTitle[byTitle.length - 1];
  }

  const byLabel: IConfigRecord[] = records.filter((record: IConfigRecord) => record.label === key);
  return byLabel[byLabel.length - 1];
}

function findConfigValue(records: IConfigRecord[], key: string): string | undefined {
  const record: IConfigRecord | undefined = findConfigRecord(records, key);
  return record ? record.value : undefined;
}

async function loadCachedConfigRecords(siteUrl: string, spHttpClient: SPHttpClient): Promise<IConfigRecord[]> {
  const cacheKey: string = getConfigCacheKey(siteUrl);
  const cachedEntry: IConfigCacheEntry | undefined = configCacheBySite[cacheKey];
  const now: number = Date.now();

  if (cachedEntry && cachedEntry.expiresAt > now) {
    return cachedEntry.records;
  }

  const records: IConfigRecord[] = await loadConfigRecords(siteUrl, spHttpClient);
  const refreshedEntry: IConfigCacheEntry | undefined = configCacheBySite[cacheKey];

  if (refreshedEntry && refreshedEntry.expiresAt > Date.now()) {
    return refreshedEntry.records;
  }

  configCacheBySite[cacheKey] = { expiresAt: now + CONFIG_CACHE_TTL_MS, records };
  return records;
}

export function invalidateConfigCache(siteUrl: string): void {
  delete configCacheBySite[getConfigCacheKey(siteUrl)];
}

export async function getConfigValue(
  siteUrl: string,
  spHttpClient: SPHttpClient,
  key: string
): Promise<string | undefined> {
  return findConfigValue(await loadCachedConfigRecords(siteUrl, spHttpClient), key);
}

export function parseBooleanConfigValue(raw: string | undefined, defaultValue: boolean): boolean {
  if (raw === undefined) {
    return defaultValue;
  }

  const normalizedValue: string = raw.trim().toLowerCase();

  if (normalizedValue === 'true' || normalizedValue === '1' || normalizedValue === 'yes') {
    return true;
  }

  if (normalizedValue === 'false' || normalizedValue === '0' || normalizedValue === 'no') {
    return false;
  }

  return defaultValue;
}

export function parseIntegerConfigValue(raw: string | undefined, minValue: number, defaultValue: number): number {
  const parsed: number = raw === undefined ? NaN : parseInt(raw, 10);
  return isNaN(parsed) || parsed < minValue ? defaultValue : parsed;
}

/** Tách danh sách chặn thành từng email viết thường, không trùng. Chấp nhận dấu ; , | xuống dòng và ô rich text. */
export function parseBlacklistEmails(raw: string | undefined): string[] {
  const emails: string[] = [];

  (raw || '')
    .replace(/<\/?[a-z][^<>@]*>/gi, ' ')
    .replace(/&nbsp;/gi, ' ')
    .split(/[\s;,|<>"']+/)
    .forEach((part: string): void => {
      const email: string = part.trim().toLowerCase();

      if (email && emails.indexOf(email) < 0) {
        emails.push(email);
      }
    });

  return emails;
}

export function isUserInBlacklistValue(blacklistValue: string | undefined, userEmail: string): boolean {
  const normalizedEmail: string = userEmail.trim().toLowerCase();
  return !!normalizedEmail && parseBlacklistEmails(blacklistValue).indexOf(normalizedEmail) >= 0;
}

export async function getMaxOrderConfig(siteUrl: string, spHttpClient: SPHttpClient): Promise<number> {
  return parseIntegerConfigValue(
    await getConfigValue(siteUrl, spHttpClient, CONFIG_KEYS.maxOrder),
    1,
    DEFAULT_MAX_ORDER
  );
}

export async function getLowStockThresholdConfig(siteUrl: string, spHttpClient: SPHttpClient): Promise<number> {
  return parseIntegerConfigValue(
    await getConfigValue(siteUrl, spHttpClient, CONFIG_KEYS.lowStockThreshold),
    0,
    DEFAULT_LOW_STOCK_THRESHOLD
  );
}

export async function getStartOrderConfig(siteUrl: string, spHttpClient: SPHttpClient): Promise<boolean> {
  return parseBooleanConfigValue(await getConfigValue(siteUrl, spHttpClient, CONFIG_KEYS.startOrder), false);
}

export async function getStopSellingConfig(siteUrl: string, spHttpClient: SPHttpClient): Promise<boolean> {
  return parseBooleanConfigValue(await getConfigValue(siteUrl, spHttpClient, CONFIG_KEYS.stopSelling), false);
}

export async function isUserBlacklisted(
  siteUrl: string,
  spHttpClient: SPHttpClient,
  userEmail: string
): Promise<boolean> {
  return isUserInBlacklistValue(await getConfigValue(siteUrl, spHttpClient, CONFIG_KEYS.blacklist), userEmail);
}

/** Không dùng cache: người mua có thể mở trang từ trước khi admin đổi cấu hình. */
export async function getLatestPurchaseConfig(siteUrl: string, spHttpClient: SPHttpClient): Promise<IPurchaseConfig> {
  const records: IConfigRecord[] = await loadConfigRecords(siteUrl, spHttpClient);

  return {
    isStarted: parseBooleanConfigValue(findConfigValue(records, CONFIG_KEYS.startOrder), false),
    isStopSelling: parseBooleanConfigValue(findConfigValue(records, CONFIG_KEYS.stopSelling), false),
    maxOrder: parseIntegerConfigValue(findConfigValue(records, CONFIG_KEYS.maxOrder), 1, DEFAULT_MAX_ORDER),
    blacklistValue: findConfigValue(records, CONFIG_KEYS.blacklist)
  };
}

function describeConfigChange(key: TConfigKey, previousValue: string | undefined, nextValue: string): string {
  if (key !== CONFIG_KEYS.blacklist) {
    return key + ': ' + (previousValue === undefined ? '(chưa có)' : previousValue) + ' → ' + nextValue;
  }

  const previousEmails: string[] = parseBlacklistEmails(previousValue);
  const nextEmails: string[] = parseBlacklistEmails(nextValue);
  const added: string[] = nextEmails.filter((email: string) => previousEmails.indexOf(email) < 0);
  const removed: string[] = previousEmails.filter((email: string) => nextEmails.indexOf(email) < 0);

  return key + '. Thêm: ' + (added.join(', ') || 'không') + '. Bỏ: ' + (removed.join(', ') || 'không');
}

/**
 * Lưu một cấu hình. `record` là dòng admin đang nhìn thấy (undefined nếu list chưa có key này):
 * người khác đã sửa từ lúc đó thì báo xung đột, không ghi đè.
 */
export async function saveConfigValue(
  siteUrl: string,
  spHttpClient: SPHttpClient,
  key: TConfigKey,
  value: string,
  record: IConfigRecord | undefined
): Promise<void> {
  if (record) {
    await updateListItemById(siteUrl, spHttpClient, LST_CONFIG, record.id, { Value: value }, record.etag);
  } else {
    if (findConfigRecord(await loadConfigRecords(siteUrl, spHttpClient), key)) {
      throw createConflictError();
    }
    await postListItem(siteUrl, spHttpClient, LST_CONFIG, { Title: key, Value: value });
  }

  invalidateConfigCache(siteUrl);
  writeAuditLog(siteUrl, spHttpClient, [
    {
      operationId: createOperationId(),
      action: 'Đổi cấu hình',
      result: 'Thành công',
      detail: describeConfigChange(key, record ? record.value : undefined, value)
    }
  ]);
}

export async function updateStartOrderConfig(
  siteUrl: string,
  spHttpClient: SPHttpClient,
  isStarted: boolean
): Promise<void> {
  const records: IConfigRecord[] = await loadConfigRecords(siteUrl, spHttpClient);

  await saveConfigValue(
    siteUrl,
    spHttpClient,
    CONFIG_KEYS.startOrder,
    isStarted ? 'true' : 'false',
    findConfigRecord(records, CONFIG_KEYS.startOrder)
  );
}
