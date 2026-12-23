import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { AppButton, ConfirmDialog, DataGate, PageHeader, StatusBadge } from '../common';
import { DEFAULT_LOW_STOCK_THRESHOLD, DEFAULT_MAX_ORDER } from '../constants/configDefaults';
import {
  CONFIG_KEYS,
  findConfigRecord,
  loadConfigRecords,
  parseBlacklistEmails,
  parseBooleanConfigValue,
  parseIntegerConfigValue,
  saveConfigValue,
  type IConfigRecord,
  type TConfigKey
} from '../services/configService';
import { isConflictError } from '../services/sharePointListUtils';
import { useToast } from '../ToastProvider';
import type { IAssetItem } from '../types';
import { BankAccountSettings } from './BankAccountSettings';
import styles from './AdminSettingsPage.module.scss';

const EMAIL_PATTERN: RegExp = /^[^\s@;,|<>"']+@[^\s@;,|<>"']+\.[^\s@;,|<>"']+$/;

export interface IAdminSettingsPageProps {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  assets: IAssetItem[];
  legalEntities: string[];
  onConfigChanged: () => void;
  onSessionChanged: (isStarted: boolean) => void;
  onBankAccountsChanged: () => void;
}

interface IConfigChange {
  key: TConfigKey;
  value: string;
}

interface IToggleRequest extends IConfigChange {
  title: string;
  message: string;
}

function isIntegerInRange(value: string, minValue: number): boolean {
  return /^\d{1,4}$/.test(value.trim()) && Number(value) >= minValue;
}

export function AdminSettingsPage(props: IAdminSettingsPageProps): React.ReactElement {
  const { siteUrl, spHttpClient } = props;
  const { showToast } = useToast();
  const [records, setRecords] = React.useState<IConfigRecord[] | undefined>(undefined);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [loadError, setLoadError] = React.useState<string>('');
  const [isSaving, setIsSaving] = React.useState<boolean>(false);
  const [toggleRequest, setToggleRequest] = React.useState<IToggleRequest | undefined>(undefined);
  // undefined: chưa sửa, hiển thị giá trị đang lưu.
  const [maxOrderDraft, setMaxOrderDraft] = React.useState<string | undefined>(undefined);
  const [lowStockDraft, setLowStockDraft] = React.useState<string | undefined>(undefined);
  const [blacklistDraft, setBlacklistDraft] = React.useState<string[] | undefined>(undefined);
  const [emailInput, setEmailInput] = React.useState<string>('');
  const [emailError, setEmailError] = React.useState<string>('');
  const isMountedRef = React.useRef<boolean>(true);

  const load = React.useCallback((): Promise<void> => {
    setIsLoading(true);
    setLoadError('');

    return loadConfigRecords(siteUrl, spHttpClient).then(
      (nextRecords: IConfigRecord[]): void => {
        if (isMountedRef.current) {
          setRecords(nextRecords);
          setIsLoading(false);
        }
      },
      (error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải cấu hình', error);
        if (isMountedRef.current) {
          setLoadError('Không tải được cấu hình.');
          setIsLoading(false);
        }
      }
    );
  }, [siteUrl, spHttpClient]);

  const reload = (): void => {
    load().then((): undefined => undefined, (): undefined => undefined);
  };

  React.useEffect(() => {
    isMountedRef.current = true;
    load().then((): undefined => undefined, (): undefined => undefined);
    return (): void => {
      isMountedRef.current = false;
    };
  }, [load]);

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
    props.onConfigChanged();
    return isSaved;
  }

  function handleConfirmToggle(request: IToggleRequest): void {
    saveChanges([request]).then(
      (isSaved: boolean): void => {
        if (isMountedRef.current) {
          setToggleRequest(undefined);
        }
        if (isSaved && request.key === CONFIG_KEYS.startOrder) {
          props.onSessionChanged(request.value === 'true');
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

  return (
    <div className={styles.card}>
      <PageHeader title="Cấu hình" subtitle="Thay đổi áp dụng cho toàn hệ thống." />

      <DataGate
        isLoading={isLoading}
        errorMessage={loadError}
        hasData={!!records}
        loadingMessage="Đang tải cấu hình..."
        onRetry={reload}
      >
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Phiên bán</h2>
          <div className={styles.row}>
            <div>
              <div className={styles.rowTitle}>
                Phiên thanh lý
                <StatusBadge label={isStarted ? 'Đang mở' : 'Đang đóng'} variant={isStarted ? 'success' : 'neutral'} />
              </div>
              <p className={styles.hint}>Khi đóng, nhân viên không vào được app, kể cả để xem đơn và chuyển khoản.</p>
            </div>
            <AppButton
              variant={isStarted ? 'danger' : 'primary'}
              disabled={isBusy}
              onClick={(): void =>
                setToggleRequest({
                  key: CONFIG_KEYS.startOrder,
                  value: isStarted ? 'false' : 'true',
                  title: isStarted ? 'Đóng phiên thanh lý' : 'Mở phiên thanh lý',
                  message: isStarted
                    ? 'Nhân viên sẽ không vào được app, kể cả để xem đơn cũ và thông tin chuyển khoản. Nếu chỉ muốn ngừng nhận đơn, hãy dùng Dừng bán.'
                    : 'Toàn bộ nhân viên sẽ vào được app và đăng ký mua.'
                })
              }
            >
              {isStarted ? 'Đóng phiên' : 'Mở phiên'}
            </AppButton>
          </div>
          <div className={styles.row}>
            <div>
              <div className={styles.rowTitle}>
                Đăng ký mua
                <StatusBadge
                  label={isStopSelling ? 'Đang dừng' : 'Đang nhận đơn'}
                  variant={isStopSelling ? 'warning' : 'success'}
                />
              </div>
              <p className={styles.hint}>Khi dừng bán, nhân viên vẫn xem được đơn nhưng không đặt thêm được.</p>
            </div>
            <AppButton
              variant={isStopSelling ? 'primary' : 'danger'}
              disabled={isBusy}
              onClick={(): void =>
                setToggleRequest({
                  key: CONFIG_KEYS.stopSelling,
                  value: isStopSelling ? 'false' : 'true',
                  title: isStopSelling ? 'Bán lại' : 'Dừng bán',
                  message: isStopSelling
                    ? 'Nhân viên sẽ đăng ký mua lại được.'
                    : 'Nhân viên sẽ không tạo được đơn mới, kể cả với hàng đang có trong giỏ.'
                })
              }
            >
              {isStopSelling ? 'Bán lại' : 'Dừng bán'}
            </AppButton>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Hạn mức và ngưỡng</h2>
          </div>
          <div className={styles.fields}>
            <label className={styles.field}>
              <span className={styles.label}>Số sản phẩm tối đa mỗi người</span>
              <input
                className={styles.input}
                inputMode="numeric"
                value={maxOrder}
                disabled={isSaving}
                onChange={(event: React.ChangeEvent<HTMLInputElement>): void => setMaxOrderDraft(event.target.value)}
              />
              {!isMaxOrderValid && <span className={styles.error}>Nhập số nguyên từ 1 đến 9999.</span>}
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Báo sắp hết khi tồn kho không quá</span>
              <input
                className={styles.input}
                inputMode="numeric"
                value={lowStock}
                disabled={isSaving}
                onChange={(event: React.ChangeEvent<HTMLInputElement>): void => setLowStockDraft(event.target.value)}
              />
              {!isLowStockValid && <span className={styles.error}>Nhập số nguyên từ 0 đến 9999.</span>}
            </label>
          </div>
          <div className={styles.actions}>
            <AppButton
              disabled={isBusy || !limitChanges.length || !isMaxOrderValid || !isLowStockValid}
              onClick={handleSaveLimits}
            >
              Lưu hạn mức
            </AppButton>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <div>
              <h2 className={styles.sectionTitle}>Danh sách chặn ({blacklist.length})</h2>
              <p className={styles.hint}>Những email này không đăng ký mua được. Có thể dán nhiều email cùng lúc.</p>
            </div>
          </div>
          <div className={styles.addRow}>
            <input
              className={styles.input}
              aria-label="Email cần chặn"
              placeholder="email@congty.com"
              value={emailInput}
              disabled={isSaving}
              onChange={(event: React.ChangeEvent<HTMLInputElement>): void => setEmailInput(event.target.value)}
              onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>): void => {
                if (event.key === 'Enter') {
                  handleAddEmails();
                }
              }}
            />
            <AppButton variant="secondary" disabled={isBusy} onClick={handleAddEmails}>
              Thêm
            </AppButton>
          </div>
          {emailError && (
            <p className={styles.error} role="alert">
              {emailError}
            </p>
          )}
          <ul className={styles.emailList}>
            {blacklist.map((email: string) => (
              <li key={email} className={styles.emailItem}>
                {email}
                <button
                  type="button"
                  className={styles.removeButton}
                  aria-label={'Bỏ chặn ' + email}
                  disabled={isBusy}
                  onClick={(): void => setBlacklistDraft(blacklist.filter((item: string) => item !== email))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <div className={styles.actions}>
            <AppButton
              disabled={isBusy || blacklist.join(';') === savedBlacklist.join(';')}
              onClick={handleSaveBlacklist}
            >
              Lưu danh sách chặn
            </AppButton>
          </div>
        </section>
      </DataGate>

      <BankAccountSettings
        siteUrl={siteUrl}
        spHttpClient={spHttpClient}
        assets={props.assets}
        legalEntities={props.legalEntities}
        onChanged={props.onBankAccountsChanged}
      />

      {toggleRequest && (
        <ConfirmDialog
          isOpen
          titleId="config-toggle-dialog-title"
          title={toggleRequest.title}
          isBlocking={isSaving}
          onDismiss={(): void => setToggleRequest(undefined)}
          secondaryAction={{ label: 'Hủy', onClick: (): void => setToggleRequest(undefined) }}
          primaryAction={{
            label: 'Xác nhận',
            loadingLabel: 'Đang lưu...',
            onClick: (): void => handleConfirmToggle(toggleRequest),
            disabled: isSaving
          }}
        >
          {toggleRequest.message}
        </ConfirmDialog>
      )}
    </div>
  );
}
