import * as React from 'react';
import { useLatestRequest } from '../hooks/useLatestRequest';
import { getAllTransactions, getTransactionsByUser } from '../services/orderTransactionService';
import type { IUserTransactionRecord } from '../types';
import type { IWorkspaceAccess } from './useSession';
import type { TWorkspaceTab } from './workspaceTab';

export interface IOrderRecordsOptions extends IWorkspaceAccess {
  canAccessWorkspace: boolean;
  hasAdminRole: boolean;
  activeTab: TWorkspaceTab;
}

export interface IOrderRecords {
  transactionRecords: IUserTransactionRecord[];
  setTransactionRecords: React.Dispatch<React.SetStateAction<IUserTransactionRecord[]>>;
  adminTransactionRecords: IUserTransactionRecord[];
  setAdminTransactionRecords: React.Dispatch<React.SetStateAction<IUserTransactionRecord[]>>;
  isLoadingOrders: boolean;
  orderLoadError: string;
  reloadOrders: () => void;
  isLoadingAdminOrders: boolean;
  adminOrderLoadError: string;
  reloadAdminOrders: () => void;
  updateTransactionStatusInState: (orderId: string, status: string) => void;
  updatePaymentStatusInState: (orderId: string, paymentStatus: string) => void;
}

/** Đơn hàng của người dùng và, với admin, toàn bộ đơn hàng. */
export function useOrderRecords(options: IOrderRecordsOptions): IOrderRecords {
  const { activeTab, canAccessWorkspace, hasAdminRole } = options;
  const beginOrderRequest = useLatestRequest();
  const beginAdminRequest = useLatestRequest();
  const [transactionRecords, setTransactionRecords] = React.useState<IUserTransactionRecord[]>([]);
  const [adminTransactionRecords, setAdminTransactionRecords] = React.useState<IUserTransactionRecord[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = React.useState<boolean>(true);
  const [orderLoadError, setOrderLoadError] = React.useState<string>('');
  const [isLoadingAdminOrders, setIsLoadingAdminOrders] = React.useState<boolean>(true);
  const [adminOrderLoadError, setAdminOrderLoadError] = React.useState<string>('');

  const reloadOrders = React.useCallback((): void => {
    const isCurrent: () => boolean = beginOrderRequest();
    setIsLoadingOrders(true);
    setOrderLoadError('');

    getTransactionsByUser(options.siteUrl, options.spHttpClient, options.userEmail)
      .then((records: IUserTransactionRecord[]): void => {
        if (isCurrent()) {
          setTransactionRecords(records);
          setIsLoadingOrders(false);
        }
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải lịch sử giao dịch của người dùng', error);
        if (isCurrent()) {
          setOrderLoadError('Không tải được danh sách đơn hàng.');
          setIsLoadingOrders(false);
        }
      });
  }, [beginOrderRequest, options.siteUrl, options.spHttpClient, options.userEmail]);

  React.useEffect(() => {
    if (!canAccessWorkspace) {
      setTransactionRecords([]);
      return;
    }

    reloadOrders();
  }, [canAccessWorkspace, reloadOrders]);

  const reloadAdminOrders = React.useCallback((): void => {
    const isCurrent: () => boolean = beginAdminRequest();
    setIsLoadingAdminOrders(true);
    setAdminOrderLoadError('');

    getAllTransactions(options.siteUrl, options.spHttpClient)
      .then((records: IUserTransactionRecord[]): void => {
        if (isCurrent()) {
          setAdminTransactionRecords(records);
          setIsLoadingAdminOrders(false);
        }
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải danh sách giao dịch admin', error);
        if (isCurrent()) {
          setAdminOrderLoadError('Không tải được danh sách giao dịch.');
          setIsLoadingAdminOrders(false);
        }
      });
  }, [beginAdminRequest, options.siteUrl, options.spHttpClient]);

  React.useEffect(() => {
    if (!canAccessWorkspace || !hasAdminRole) {
      setAdminTransactionRecords([]);
      return;
    }

    if (
      activeTab !== 'admin' &&
      activeTab !== 'assets' &&
      activeTab !== 'purchasedItems' &&
      activeTab !== 'reconciliation' &&
      activeTab !== 'settings'
    ) {
      return;
    }

    reloadAdminOrders();
  }, [activeTab, canAccessWorkspace, hasAdminRole, reloadAdminOrders]);

  const updateTransactionStatusInState = React.useCallback((orderId: string, status: string): void => {
    setTransactionRecords((prevRecords: IUserTransactionRecord[]): IUserTransactionRecord[] => {
      return prevRecords.map((record: IUserTransactionRecord): IUserTransactionRecord => {
        if (record.orderId !== orderId) {
          return record;
        }

        return { ...record, status };
      });
    });
    setAdminTransactionRecords((prevRecords: IUserTransactionRecord[]): IUserTransactionRecord[] => {
      return prevRecords.map((record: IUserTransactionRecord): IUserTransactionRecord => {
        if (record.orderId !== orderId) {
          return record;
        }

        return { ...record, status };
      });
    });
  }, []);

  const updatePaymentStatusInState = React.useCallback((orderId: string, paymentStatus: string): void => {
    setTransactionRecords((prevRecords: IUserTransactionRecord[]): IUserTransactionRecord[] => {
      return prevRecords.map((record: IUserTransactionRecord): IUserTransactionRecord => {
        if (record.orderId !== orderId) {
          return record;
        }

        return { ...record, paymentStatus };
      });
    });
    setAdminTransactionRecords((prevRecords: IUserTransactionRecord[]): IUserTransactionRecord[] => {
      return prevRecords.map((record: IUserTransactionRecord): IUserTransactionRecord => {
        if (record.orderId !== orderId) {
          return record;
        }

        return { ...record, paymentStatus };
      });
    });
  }, []);

  return {
    transactionRecords,
    setTransactionRecords,
    adminTransactionRecords,
    setAdminTransactionRecords,
    isLoadingOrders,
    orderLoadError,
    reloadOrders,
    isLoadingAdminOrders,
    adminOrderLoadError,
    reloadAdminOrders,
    updateTransactionStatusInState,
    updatePaymentStatusInState
  };
}
