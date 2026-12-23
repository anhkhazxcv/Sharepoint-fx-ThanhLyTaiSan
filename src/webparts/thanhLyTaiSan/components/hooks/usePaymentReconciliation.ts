import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import type { IBankStatementParseResult } from '../domain/bankStatementParser';
import {
  normalizeAccountNumber,
  reconcileTransactions,
  type IReconcileEntry,
  type IReconcileResult
} from '../domain/paymentReconciliationUtils';
import {
  getSelectedReconcileItems,
  getTakenOrderIds,
  groupReconcileEntries,
  joinTransactionRefs,
  type ISelectedReconcileItem,
  type TReconcileTab
} from '../domain/reconciliationSelection';
import { loadPaymentRefs, type IPaymentRefState } from '../services/paymentRefService';
import type { IBankInfoRecord, IOrderDetail, IPaymentConfirmation } from '../types';

export interface IPaymentReconciliationOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  orders: IOrderDetail[];
  bankInfoMap: Record<string, IBankInfoRecord>;
  isProcessing: boolean;
  parseResult: IBankStatementParseResult | undefined;
  onConfirm: (orderIds: string[], confirmations: Record<string, IPaymentConfirmation>) => Promise<string[]>;
}

export interface IPaymentReconciliation {
  /** undefined: chưa đọc xong Số bút toán đã lưu. */
  isRefColumnAvailable: boolean | undefined;
  refError: string;
  loadRefs: () => void;
  statementAccount: string;
  matchingAccount: string;
  isAccountMismatch: boolean;
  result: IReconcileResult | undefined;
  entriesByGroup: Record<string, IReconcileEntry[]>;
  activeTab: TReconcileTab;
  setActiveTab: (tab: TReconcileTab) => void;
  canWrite: boolean;
  takenOrderIds: Record<string, string>;
  assignments: Record<string, string>;
  selectedKeys: Record<string, boolean>;
  selectedItems: ISelectedReconcileItem[];
  toggleSelected: (key: string) => void;
  assignOrder: (key: string, orderId: string) => void;
  confirmSelected: (onDone: () => void) => void;
}

/** Ghép giao dịch trong sao kê với đơn hàng và xác nhận thanh toán các dòng đã chọn. */
export function usePaymentReconciliation(options: IPaymentReconciliationOptions): IPaymentReconciliation {
  const { parseResult } = options;
  const [refState, setRefState] = React.useState<IPaymentRefState | undefined>(undefined);
  const [refError, setRefError] = React.useState<string>('');
  const [activeTab, setActiveTab] = React.useState<TReconcileTab>('matched');
  const [selectedKeys, setSelectedKeys] = React.useState<Record<string, boolean>>({});
  const [assignments, setAssignments] = React.useState<Record<string, string>>({});

  const loadRefs = React.useCallback((): void => {
    setRefError('');
    loadPaymentRefs(options.siteUrl, options.spHttpClient)
      .then((state: IPaymentRefState): void => setRefState(state))
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể đọc Số bút toán đã lưu', error);
        setRefError('Không đọc được Số bút toán đã lưu trên đơn hàng.');
      });
  }, [options.siteUrl, options.spHttpClient]);

  React.useEffect(() => {
    loadRefs();
  }, [loadRefs]);

  const knownAccounts: string[] = React.useMemo(
    () =>
      Object.keys(options.bankInfoMap)
        .map((key: string) => normalizeAccountNumber(options.bankInfoMap[key].accountNumber))
        .filter((account: string) => !!account),
    [options.bankInfoMap]
  );
  const statementAccount: string = parseResult ? parseResult.accountNumber : '';
  const isAccountMismatch: boolean = !!statementAccount && knownAccounts.length > 0 && knownAccounts.indexOf(statementAccount) < 0;
  // Chỉ so theo tài khoản khi biết chắc tài khoản trong file là tài khoản nhận tiền của app.
  const matchingAccount: string = statementAccount && knownAccounts.indexOf(statementAccount) >= 0 ? statementAccount : '';

  const result: IReconcileResult | undefined = React.useMemo(() => {
    if (!parseResult || parseResult.errorMessage || !refState) {
      return undefined;
    }
    return reconcileTransactions(parseResult.transactions, options.orders, {
      accountNumber: matchingAccount,
      paymentRefs: refState.refs
    });
  }, [matchingAccount, parseResult, options.orders, refState]);

  // Chỉ khởi tạo lại khi có file mới (hoặc vừa đọc xong Số bút toán), không phải mỗi lần danh sách đơn cập nhật:
  // nếu không, xác nhận xong một phần sẽ xóa mất các đơn admin đã gán tay.
  const hasRefState: boolean = !!refState;
  React.useEffect(() => {
    const initial: Record<string, boolean> = {};
    if (result) {
      result.entries.forEach((entry: IReconcileEntry): void => {
        if (entry.preselected) {
          initial[entry.key] = true;
        }
      });
    }
    setSelectedKeys(initial);
    setAssignments({});
    setActiveTab('matched');
  }, [parseResult, hasRefState]);

  const entriesByGroup: Record<string, IReconcileEntry[]> = React.useMemo(() => groupReconcileEntries(result), [result]);
  const canWrite: boolean = !!refState && refState.isColumnAvailable && !isAccountMismatch && !options.isProcessing;
  const takenOrderIds: Record<string, string> = React.useMemo(
    () => getTakenOrderIds(result, assignments),
    [assignments, result]
  );
  const selectedItems: ISelectedReconcileItem[] = React.useMemo(
    () => getSelectedReconcileItems(result, assignments, selectedKeys),
    [assignments, result, selectedKeys]
  );

  React.useEffect(() => {
    if (!selectedItems.length) {
      return undefined;
    }
    const handleBeforeUnload = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return (): void => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [selectedItems.length]);

  function toggleSelected(key: string): void {
    setSelectedKeys((previous: Record<string, boolean>) => ({ ...previous, [key]: !previous[key] }));
  }

  function assignOrder(key: string, orderId: string): void {
    setAssignments((previous: Record<string, string>) => ({ ...previous, [key]: orderId }));
    setSelectedKeys((previous: Record<string, boolean>) => ({ ...previous, [key]: !!orderId }));
  }

  function confirmSelected(onDone: () => void): void {
    const confirmations: Record<string, IPaymentConfirmation> = {};
    const orderIds: string[] = selectedItems.map((item: ISelectedReconcileItem): string => {
      confirmations[item.order.orderId] = {
        paymentRef: joinTransactionRefs(item.entry.transactions),
        expectedTotalAmount: item.order.totalAmount
      };
      return item.order.orderId;
    });

    options
      .onConfirm(orderIds, confirmations)
      .then((successIds: string[]): void => {
        // Ghi nhận ngay để lần tải file sau, giao dịch này rơi vào "Đã xử lý".
        setRefState((previous: IPaymentRefState | undefined) => {
          if (!previous) {
            return previous;
          }
          const refs: Record<string, string> = { ...previous.refs };
          successIds.forEach((orderId: string): void => {
            refs[orderId] = confirmations[orderId].paymentRef;
          });
          return { ...previous, refs };
        });
      })
      .catch((): undefined => undefined)
      .then(
        onDone,
        (): undefined => undefined
      );
  }

  return {
    isRefColumnAvailable: refState ? refState.isColumnAvailable : undefined,
    refError,
    loadRefs,
    statementAccount,
    matchingAccount,
    isAccountMismatch,
    result,
    entriesByGroup,
    activeTab,
    setActiveTab,
    canWrite,
    takenOrderIds,
    assignments,
    selectedKeys,
    selectedItems,
    toggleSelected,
    assignOrder,
    confirmSelected
  };
}
