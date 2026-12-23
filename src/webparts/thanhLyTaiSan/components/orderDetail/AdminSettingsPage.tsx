import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { AppButton, ConfirmDialog, DataGate, PageHeader, StatusBadge } from '../common';
import { CONFIG_KEYS } from '../constants/configKeys';
import { useConfigSettings } from '../hooks/useConfigSettings';
import type { IAssetItem } from '../types';
import { BankAccountSettings } from './BankAccountSettings';
import { CloseIcon } from '../MagIcons';
import styles from './AdminSettingsPage.module.scss';

export interface IAdminSettingsPageProps {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  assets: IAssetItem[];
  legalEntities: string[];
  onConfigChanged: () => void;
  onSessionChanged: (isStarted: boolean) => void;
  onBankAccountsChanged: () => void;
}

export function AdminSettingsPage(props: IAdminSettingsPageProps): React.ReactElement {
  const { siteUrl, spHttpClient } = props;
  const {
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
    hasRecords,
    hasLimitChanges,
    hasBlacklistChanges
  } = useConfigSettings({
    siteUrl,
    spHttpClient,
    onConfigChanged: props.onConfigChanged,
    onSessionChanged: props.onSessionChanged
  });

  return (
    <div className={styles.card}>
      <PageHeader title="Cấu hình" subtitle="Thay đổi áp dụng cho toàn hệ thống." />

      <DataGate
        isLoading={isLoading}
        errorMessage={loadError}
        hasData={hasRecords}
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
              disabled={isBusy || !hasLimitChanges || !isMaxOrderValid || !isLowStockValid}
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
                  <CloseIcon size={10} />
                </button>
              </li>
            ))}
          </ul>
          <div className={styles.actions}>
            <AppButton
              disabled={isBusy || !hasBlacklistChanges}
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
