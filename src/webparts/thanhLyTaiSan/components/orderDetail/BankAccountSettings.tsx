import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { AppButton, ConfirmDialog, DataGate, DataTable, EmptyState, NoticeBanner, type IDataTableColumn } from '../common';
import { useBankAccounts } from '../hooks/useBankAccounts';
import type { IAssetItem, IBankAccount } from '../types';
import { buildVietQrImageUrl, DEFAULT_QR_BANK_SLUG } from '../domain/vietQr';
import styles from './AdminSettingsPage.module.scss';

export interface IBankAccountSettingsProps {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  assets: IAssetItem[];
  /** Pháp nhân có trong tài sản và đơn hàng. */
  legalEntities: string[];
  onChanged: () => void;
}

export function BankAccountSettings(props: IBankAccountSettingsProps): React.ReactElement {
  const {
    hasAccounts,
    accountList,
    isLoading,
    loadError,
    load,
    usedEntities,
    missingEntities,
    duplicatedEntities,
    form,
    setForm,
    formError,
    isBusy,
    openForm,
    closeForm,
    handleCheck,
    handleSave
  } = useBankAccounts({
    siteUrl: props.siteUrl,
    spHttpClient: props.spHttpClient,
    assets: props.assets,
    onChanged: props.onChanged
  });

  const columns: IDataTableColumn<IBankAccount>[] = [
    { key: 'legalEntity', header: 'Pháp nhân', render: (account: IBankAccount) => account.legalEntity || '(trống)' },
    { key: 'accountNumber', header: 'Số tài khoản', render: (account: IBankAccount) => account.accountNumber || '-' },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      render: (account: IBankAccount) => (
        <div className={styles.actions}>
          <AppButton
            variant="secondary"
            onClick={(): void =>
              openForm({
                current: account,
                legalEntity: account.legalEntity,
                accountNumber: account.accountNumber,
                isDelete: false
              })
            }
          >
            Sửa
          </AppButton>
          <AppButton
            variant="danger"
            onClick={(): void =>
              openForm({
                current: account,
                legalEntity: account.legalEntity,
                accountNumber: account.accountNumber,
                isDelete: true
              })
            }
          >
            Xóa
          </AppButton>
        </div>
      )
    }
  ];

  const currentEntity: string = form && form.current ? form.current.legalEntity : '';
  const entityOptions: string[] = (currentEntity ? [currentEntity] : []).concat(
    props.legalEntities.filter((entity: string) => usedEntities.indexOf(entity) < 0)
  );
  const isConfirming: boolean = !!form && form.unpaidCount !== undefined;

  return (
    <section className={styles.section}>
      <div className={styles.sectionHeader}>
        <div>
          <h2 className={styles.sectionTitle}>Tài khoản nhận tiền</h2>
          <p className={styles.hint}>Tài khoản Techcombank theo từng pháp nhân, dùng để tạo mã QR và đối soát.</p>
        </div>
        <AppButton
          variant="secondary"
          disabled={!hasAccounts || isLoading}
          onClick={(): void => openForm({ legalEntity: '', accountNumber: '', isDelete: false })}
        >
          Thêm tài khoản
        </AppButton>
      </div>

      <DataGate
        isLoading={isLoading}
        errorMessage={loadError}
        hasData={hasAccounts}
        loadingMessage="Đang tải tài khoản nhận tiền..."
        onRetry={load}
      >
        {missingEntities.length > 0 && (
          <NoticeBanner variant="warning" className={styles.notice}>
            Chưa có tài khoản cho: {missingEntities.join(', ')}. Người mua tài sản của các pháp nhân này không thấy thông
            tin chuyển khoản.
          </NoticeBanner>
        )}
        {duplicatedEntities.length > 0 && (
          <NoticeBanner variant="error" className={styles.notice}>
            Pháp nhân có nhiều hơn một tài khoản: {duplicatedEntities.join(', ')}. App đang dùng dòng cuối cùng.
          </NoticeBanner>
        )}
        {accountList.length ? (
          <DataTable<IBankAccount>
            items={accountList}
            columns={columns}
            getRowKey={(account: IBankAccount) => String(account.id)}
            ariaLabel="Tài khoản nhận tiền"
          />
        ) : (
          <EmptyState title="Chưa có tài khoản nào" />
        )}
      </DataGate>

      {form && (
        <ConfirmDialog
          isOpen
          titleId="bank-account-dialog-title"
          title={form.isDelete ? 'Xóa tài khoản' : form.current ? 'Sửa tài khoản' : 'Thêm tài khoản'}
          isBlocking={isBusy}
          onDismiss={closeForm}
          secondaryAction={{
            label: isConfirming && !form.isDelete ? 'Sửa lại' : 'Hủy',
            onClick:
              isConfirming && !form.isDelete
                ? (): void => setForm({ ...form, unpaidCount: undefined })
                : closeForm
          }}
          primaryAction={{
            label: isConfirming ? (form.isDelete ? 'Xác nhận xóa' : 'Xác nhận lưu') : 'Tiếp tục',
            loadingLabel: isConfirming ? 'Đang lưu...' : 'Đang kiểm tra...',
            variant: form.isDelete ? 'danger' : 'primary',
            onClick: (): void => (isConfirming ? handleSave(form) : handleCheck(form)),
            disabled: isBusy
          }}
        >
          {form.isDelete ? (
            <p className={styles.change}>
              Xóa tài khoản <strong>{form.accountNumber || '(trống)'}</strong> của{' '}
              <strong>{form.legalEntity || '(trống)'}</strong>?
            </p>
          ) : isConfirming ? (
            <>
              <p className={styles.change}>
                {form.current && (
                  <>
                    Cũ: {form.current.legalEntity || '(trống)'} - {form.current.accountNumber || '(trống)'}
                    <br />
                  </>
                )}
                Mới:{' '}
                <strong>
                  {form.legalEntity} - {form.accountNumber}
                </strong>
              </p>
              {!!form.unpaidCount && (
                <NoticeBanner variant="warning">
                  {form.unpaidCount} đơn chưa thanh toán sẽ hiện số tài khoản mới. Người mua đã lưu mã QR cũ có thể vẫn
                  chuyển vào tài khoản cũ.
                </NoticeBanner>
              )}
              <img
                className={styles.qr}
                src={buildVietQrImageUrl(
                  DEFAULT_QR_BANK_SLUG,
                  form.accountNumber,
                  undefined,
                  undefined,
                  undefined,
                  form.legalEntity
                )}
                alt="Mã QR của tài khoản mới"
              />
            </>
          ) : (
            <>
              <label className={styles.field}>
                <span className={styles.label}>Pháp nhân</span>
                <select
                  className={styles.input}
                  value={form.legalEntity}
                  disabled={isBusy}
                  onChange={(event: React.ChangeEvent<HTMLSelectElement>): void =>
                    setForm({ ...form, legalEntity: event.target.value })
                  }
                >
                  <option value="">Chọn pháp nhân</option>
                  {entityOptions.map((entity: string) => (
                    <option key={entity} value={entity}>
                      {entity}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Số tài khoản</span>
                <input
                  className={styles.input}
                  inputMode="numeric"
                  value={form.accountNumber}
                  disabled={isBusy}
                  onChange={(event: React.ChangeEvent<HTMLInputElement>): void =>
                    setForm({ ...form, accountNumber: event.target.value })
                  }
                />
              </label>
            </>
          )}
          {formError && (
            <p className={styles.error} role="alert">
              {formError}
            </p>
          )}
        </ConfirmDialog>
      )}
    </section>
  );
}
