import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { DEFAULT_LOW_STOCK_THRESHOLD, DEFAULT_MAX_ORDER } from '../constants/configDefaults';
import { CONFIG_KEYS, type TConfigKey } from '../constants/configKeys';
import {
  findConfigRecord,
  parseBlacklistEmails,
  parseBooleanConfigValue,
  parseIntegerConfigValue,
  saveConfigValue,
  type IConfigRecord
} from '../services/configService';
import { isConflictError } from '../services/sharePointListUtils';
import { useToast } from '../ToastProvider';
import { useConfigRecords } from './useConfigRecords';

const EMAIL_PATTERN: RegExp = /^[^\s@;,|<>"']+@[^\s@;,|<>"']+\.[^\s@;,|<>"']+$/;

export interface IConfigSettingsOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  onConfigChanged: () => void;
  onSessionChanged: (isStarted: boolean) => void;
}

export interface IConfigChange {
  key: TConfigKey;
  value: string;
}

export interface IConfigToggleRequest extends IConfigChange {
  title: string;
  message: string;
}

function isIntegerInRange(value: string, minValue: number): boolean {
  return /^\d{1,4}$/.test(value.trim()) && Number(value) >= minValue;
}

export interface IConfigSettings {
  isSaving: boolean;
  isLoading: boolean;
  loadError: string;
  reload: () => void;
  toggleRequest: IConfigToggleRequest | undefined;
  setToggleRequest: (request: IConfigToggleRequest | undefined) => void;
  isStarted: boolean;
  isStopSelling: boolean;
  maxOrder: string;
  setMaxOrderDraft: (value: string) => void;
  isMaxOrderValid: boolean;
  lowStock: string;
  setLowStockDraft: (value: string) => void;
  isLowStockValid: boolean;
  blacklist: string[];
  setBlacklistDraft: (emails: string[]) => void;
  emailInput: string;
  setEmailInput: (value: string) => void;
  emailError: string;
  isBusy: boolean;
  handleConfirmToggle: (request: IConfigToggleRequest) => void;
  handleSaveLimits: () => void;
  handleAddEmails: () => void;
  handleSaveBlacklist: () => void;
  hasRecords: boolean;
  hasLimitChanges: boolean;
  hasBlacklistChanges: boolean;
}

/** Đọc và lưu lstConfig: phiên bán, hạn mức, danh sách chặn. */
export function useConfigSettings(options: IConfigSettingsOptions): IConfigSettings {
  const { siteUrl, spHttpClient } = options;
  const { showToast } = useToast();
  const { records, isLoading, loadError, load, isMountedRef } = useConfigRecords(siteUrl, spHttpClient);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);
  const [toggleRequest, setToggleRequest] = React.useState<IConfigToggleRequest | undefined>(undefined);
  // undefined: chưa sửa, hiển thị giá trị đang lưu.
  const [maxOrderDraft, setMaxOrderDraft] = React.useState<string | undefined>(undefined);
  const [lowStockDraft, setLowStockDraft] = React.useState<string | undefined>(undefined);
  const [blacklistDraft, setBlacklistDraft] = React.useState<string[] | undefined>(undefined);
  const [emailInput, setEmailInput] = React.useState<string>('');
  const [emailError, setEmailError] = React.useState<string>('');

  const reload = (): void => {
    load().then((): undefined => undefined, (): undefined => undefined);
  };

  function getValue(key: TConfigKey): string | undefined {
    const record: IConfigRecord | undefined = findConfigRecord(records || [], key);
    return record ? record.value : undefined;
  }

  const isStarted: boolean = parseBooleanConfigValue(getValue(CONFIG_KEYS.startOrder), false);
  const isStopSelling: boolean = parseBooleanConfigValue(getValue(CONFIG_KEYS.stopSelling), false);
  const savedMaxOrder: string = String(parseIntegerConfigValue(getValue(CONFIG_KEYS.maxOrder), 1, DEFAULT_MAX_ORDER));
  const savedLowStock: string = String(
    parseIntegerConfigValue(getValue(CONFIG_KEYS.lowStockThreshold), 0, DEFAULT_LOW_STOCK_THRESHOLD)
  );
  const savedBlacklist: string[] = parseBlacklistEmails(getValue(CONFIG_KEYS.blacklist));
  const maxOrder: string = maxOrderDraft === undefined ? savedMaxOrder : maxOrderDraft;
  const lowStock: string = lowStockDraft === undefined ? savedLowStock : lowStockDraft;
  const blacklist: string[] = blacklistDraft || savedBlacklist;
  const isMaxOrderValid: boolean = isIntegerInRange(maxOrder, 1);
  const isLowStockValid: boolean = isIntegerInRange(lowStock, 0);
  const limitChanges: IConfigChange[] = [
    { key: CONFIG_KEYS.maxOrder, value: maxOrder.trim(), saved: savedMaxOrder },
    { key: CONFIG_KEYS.lowStockThreshold, value: lowStock.trim(), saved: savedLowStock }
  ].filter((change) => change.value !== change.saved);
  const isBusy: boolean = isSaving || isLoading || !!loadError;

  async function saveChanges(changes: IConfigChange[]): Promise<boolean> {
    let isSaved: boolean = false;
    setIsSaving(true);

    try {
      for (let index: number = 0; index < changes.length; index += 1) {
        const change: IConfigChange = changes[index];
        await saveConfigValue(
          siteUrl,
          spHttpClient,
          change.key,
          change.value,
          findConfigRecord(records || [], change.key)
        );
      }
      isSaved = true;
      showToast('Đã lưu cấu hình.', 'success');
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Không thể lưu cấu hình', error);
      showToast(
        isConflictError(error)
          ? 'Cấu hình vừa được người khác thay đổi. Đã tải lại, vui lòng kiểm tra rồi sửa lại.'
          : 'Không lưu được cấu hình. Vui lòng kiểm tra quyền sửa list lstConfig rồi thử lại.',
        'error'
      );
      // Xung đột: bỏ bản nháp để admin thấy đúng giá trị mới nhất.
      if (isConflictError(error) && isMountedRef.current) {
        setMaxOrderDraft(undefined);
        setLowStockDraft(undefined);
        setBlacklistDraft(undefined);
      }
    }

    if (isMountedRef.current) {
      await load();
    }
    if (isMountedRef.current) {
      setIsSaving(false);
    }
    // Lưu nhiều mục có thể thành công một phần nên luôn làm mới cấu hình của app.
    options.onConfigChanged();
    return isSaved;
  }

  function handleConfirmToggle(request: IConfigToggleRequest): void {
    saveChanges([request]).then(
      (isSaved: boolean): void => {
        if (isMountedRef.current) {
          setToggleRequest(undefined);
        }
        if (isSaved && request.key === CONFIG_KEYS.startOrder) {
          options.onSessionChanged(request.value === 'true');
        }
      },
      (): undefined => undefined
    );
  }

  function handleSaveLimits(): void {
    saveChanges(limitChanges).then(
      (isSaved: boolean): void => {
        if (isSaved && isMountedRef.current) {
          setMaxOrderDraft(undefined);
          setLowStockDraft(undefined);
        }
      },
      (): undefined => undefined
    );
  }

  function handleAddEmails(): void {
    const emails: string[] = parseBlacklistEmails(emailInput);
    const invalid: string[] = emails.filter((email: string) => !EMAIL_PATTERN.test(email));

    if (!emails.length || invalid.length) {
      setEmailError(invalid.length ? 'Email không hợp lệ: ' + invalid.join(', ') : 'Vui lòng nhập email.');
      return;
    }

    setEmailError('');
    setEmailInput('');
    setBlacklistDraft(blacklist.concat(emails.filter((email: string) => blacklist.indexOf(email) < 0)));
  }

  function handleSaveBlacklist(): void {
    saveChanges([{ key: CONFIG_KEYS.blacklist, value: blacklist.join(';') }]).then(
      (isSaved: boolean): void => {
        if (isSaved && isMountedRef.current) {
          setBlacklistDraft(undefined);
        }
      },
      (): undefined => undefined
    );
  }

  return {
    isSaving,
    isLoading,
    loadError,
    reload,
    toggleRequest,
    setToggleRequest,
    isStarted,
    isStopSelling,
    maxOrder,
    setMaxOrderDraft,
    isMaxOrderValid,
    lowStock,
    setLowStockDraft,
    isLowStockValid,
    blacklist,
    setBlacklistDraft,
    emailInput,
    setEmailInput,
    emailError,
    isBusy,
    handleConfirmToggle,
    handleSaveLimits,
    handleAddEmails,
    handleSaveBlacklist,
    hasRecords: !!records,
    hasLimitChanges: limitChanges.length > 0,
    hasBlacklistChanges: blacklist.join(';') !== savedBlacklist.join(';')
  };
}
