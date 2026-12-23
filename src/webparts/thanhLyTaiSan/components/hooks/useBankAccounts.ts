import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import {
  deleteBankAccount,
  getUnpaidOrderCount,
  isValidAccountNumber,
  loadBankAccounts,
  normalizeAccountInput,
  saveBankAccount
} from '../services/bankAccountService';
import { isConflictError } from '../services/sharePointListUtils';
import { useToast } from '../ToastProvider';
import type { IAssetItem, IBankAccount } from '../types';

export interface IBankAccountForm {
  current?: IBankAccount;
  legalEntity: string;
  accountNumber: string;
  isDelete: boolean;
  /** Có giá trị khi đã kiểm tra đơn xong và đang chờ admin xác nhận. */
  unpaidCount?: number;
}

export interface IBankAccountsOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  assets: IAssetItem[];
  onChanged: () => void;
}

export interface IBankAccounts {
  hasAccounts: boolean;
  accountList: IBankAccount[];
  isLoading: boolean;
  loadError: string;
  load: () => void;
  usedEntities: string[];
  missingEntities: string[];
  duplicatedEntities: string[];
  form: IBankAccountForm | undefined;
  setForm: (form: IBankAccountForm | undefined) => void;
  formError: string;
  isBusy: boolean;
  openForm: (form: IBankAccountForm) => void;
  closeForm: () => void;
  handleCheck: (target: IBankAccountForm) => void;
  handleSave: (target: IBankAccountForm) => void;
}

/** Tài khoản nhận tiền theo pháp nhân: kiểm tra đơn chưa thanh toán trước khi sửa hoặc xóa. */
export function useBankAccounts(options: IBankAccountsOptions): IBankAccounts {
  const { siteUrl, spHttpClient } = options;
  const { showToast } = useToast();
  const [accounts, setAccounts] = React.useState<IBankAccount[] | undefined>(undefined);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [loadError, setLoadError] = React.useState<string>('');
  const [form, setForm] = React.useState<IBankAccountForm | undefined>(undefined);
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
  const missingEntities: string[] = options.assets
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

  function openForm(nextForm: IBankAccountForm): void {
    setFormError('');
    setForm(nextForm);
  }

  function closeForm(): void {
    if (!isBusy) {
      setForm(undefined);
    }
  }

  function handleCheck(target: IBankAccountForm): void {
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
    getUnpaidOrderCount({ siteUrl, spHttpClient }, options.assets, current.legalEntity).then(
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

  function handleSave(target: IBankAccountForm): void {
    setIsBusy(true);

    (target.isDelete && target.current
      ? deleteBankAccount({ siteUrl, spHttpClient }, target.current)
      : saveBankAccount({ siteUrl, spHttpClient }, target.current, target.legalEntity, target.accountNumber)
    ).then(
      (): void => {
        showToast(target.isDelete ? 'Đã xóa tài khoản.' : 'Đã lưu tài khoản.', 'success');
        options.onChanged();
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

  return {
    hasAccounts: !!accounts,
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
  };
}
