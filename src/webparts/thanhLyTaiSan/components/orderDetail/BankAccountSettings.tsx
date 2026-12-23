import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { AppButton, ConfirmDialog, DataGate, DataTable, EmptyState, NoticeBanner, type IDataTableColumn } from '../common';
import {
  deleteBankAccount,
  getUnpaidOrderCount,
  isValidAccountNumber,
  loadBankAccounts,
  normalizeAccountInput,
  saveBankAccount,
  type IBankAccount
} from '../services/bankAccountService';
import { buildVietQrImageUrl, DEFAULT_QR_BANK_SLUG } from '../services/bankInfoService';
import { isConflictError } from '../services/sharePointListUtils';
import { useToast } from '../ToastProvider';
import type { IAssetItem } from '../types';
import styles from './AdminSettingsPage.module.scss';

export interface IBankAccountSettingsProps {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  assets: IAssetItem[];
  /** Pháp nhân có trong tài sản và đơn hàng. */
  legalEntities: string[];
  onChanged: () => void;
}

interface IAccountForm {
  current?: IBankAccount;
  legalEntity: string;
  accountNumber: string;
  isDelete: boolean;
  /** Có giá trị khi đã kiểm tra đơn xong và đang chờ admin xác nhận. */
  unpaidCount?: number;
}

export function BankAccountSettings(props: IBankAccountSettingsProps): React.ReactElement {
  const { siteUrl, spHttpClient } = props;
  const { showToast } = useToast();
  const [accounts, setAccounts] = React.useState<IBankAccount[] | undefined>(undefined);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [loadError, setLoadError] = React.useState<string>('');
  const [form, setForm] = React.useState<IAccountForm | undefined>(undefined);
  const [formError, setFormError] = React.useState<string>('');
  const [isBusy, setIsBusy] = React.useState<boolean>(false);
  const isMountedRef = React.useRef<boolean>(true);

  const load = React.useCallback((): void => {
    setIsLoading(true);
    setLoadError('');
    loadBankAccounts({ siteUrl, spHttpClient }).then(
      (records: IBankAccount[]): void => {
        if (isMountedRef.current) {
          setAccounts(records);
          setIsLoading(false);
        }
      },
      (error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải tài khoản nhận tiền', error);
        if (isMountedRef.current) {
          setLoadError('Không tải được tài khoản nhận tiền.');
          setIsLoading(false);
        }
      }
    );
  }, [siteUrl, spHttpClient]);

  React.useEffect(() => {
    isMountedRef.current = true;
    load();
    return (): void => {
      isMountedRef.current = false;
    };
  }, [load]);

  const accountList: IBankAccount[] = accounts || [];
  const usedEntities: string[] = accountList.map((account: IBankAccount) => account.legalEntity);
  const missingEntities: string[] = props.assets
    .map((asset: IAssetItem) => asset.legalEntity)
    .filter(
      (entity: string, index: number, all: string[]) =>
        !!entity &&
        all.indexOf(entity) === index &&
        !accountList.some((account: IBankAccount) => account.legalEntity === entity && !!account.accountNumber)
    );
  const duplicatedEntities: string[] = usedEntities.filter(
    (entity: string, index: number) => usedEntities.indexOf(entity) !== index
  );

  function openForm(nextForm: IAccountForm): void {
    setFormError('');
    setForm(nextForm);
  }

  function closeForm(): void {
    if (!isBusy) {
      setForm(undefined);
    }
  }

  function handleCheck(target: IAccountForm): void {
    const accountNumber: string = normalizeAccountInput(target.accountNumber);
    const current: IBankAccount | undefined = target.current;

    if (!target.isDelete) {
      if (!target.legalEntity) {
        setFormError('Vui lòng chọn pháp nhân.');
        return;
      }
      if (!isValidAccountNumber(accountNumber)) {
        setFormError('Số tài khoản phải gồm 6 đến 20 chữ số.');
        return;
      }
      if (current && current.legalEntity === target.legalEntity && current.accountNumber === accountNumber) {
        setFormError('Chưa có thay đổi nào.');
        return;
      }
    }

    setFormError('');

    if (!current) {
      setForm({ ...target, accountNumber, unpaidCount: 0 });
      return;
    }

    setIsBusy(true);
    getUnpaidOrderCount({ siteUrl, spHttpClient }, props.assets, current.legalEntity).then(
      (unpaidCount: number): void => {
        if (!isMountedRef.current) {
          return;
        }
        setIsBusy(false);
        // Xóa hoặc đổi tên pháp nhân sẽ làm đơn chưa thanh toán mất thông tin chuyển khoản.
        if (unpaidCount > 0 && (target.isDelete || target.legalEntity !== current.legalEntity)) {
          setFormError(
            'Pháp nhân này còn ' +
              String(unpaidCount) +
              ' đơn chưa thanh toán nên không thể ' +
              (target.isDelete ? 'xóa.' : 'đổi pháp nhân.')
          );
          return;
        }
        setForm({ ...target, accountNumber, unpaidCount });
      },
      (error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể kiểm tra đơn chưa thanh toán', error);
        if (isMountedRef.current) {
          setIsBusy(false);
          setFormError('Không kiểm tra được đơn chưa thanh toán nên chưa thể lưu. Vui lòng thử lại.');
        }
      }
    );
  }

  function handleSave(target: IAccountForm): void {
    const options = { siteUrl, spHttpClient };
    setIsBusy(true);

    (target.isDelete && target.current
      ? deleteBankAccount(options, target.current)
      : saveBankAccount(options, target.current, target.legalEntity, target.accountNumber)
    ).then(
      (): void => {
        showToast(target.isDelete ? 'Đã xóa tài khoản.' : 'Đã lưu tài khoản.', 'success');
        props.onChanged();
        if (isMountedRef.current) {
          setIsBusy(false);
          setForm(undefined);
          load();
        }
      },
      (error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể lưu tài khoản nhận tiền', error);
        showToast(
          isConflictError(error)
            ? 'Tài khoản vừa được người khác thay đổi hoặc pháp nhân đã có tài khoản. Đã tải lại, vui lòng kiểm tra.'
            : 'Không lưu được tài khoản. Vui lòng kiểm tra quyền sửa list rồi thử lại.',
          'error'
        );
        if (isMountedRef.current) {
          setIsBusy(false);
          setForm(undefined);
          load();
        }
      }
    );
  }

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
          disabled={!accounts || isLoading}
          onClick={(): void => openForm({ legalEntity: '', accountNumber: '', isDelete: false })}
        >
          Thêm tài khoản
        </AppButton>
      </div>

      <DataGate
        isLoading={isLoading}
        errorMessage={loadError}
        hasData={!!accounts}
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
