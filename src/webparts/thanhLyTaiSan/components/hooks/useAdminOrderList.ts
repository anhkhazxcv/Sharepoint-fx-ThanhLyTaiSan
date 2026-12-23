import * as React from 'react';
import { checkBulkOrders, type IBulkOrderCheck } from '../domain/bulkOrderCheck';
import { canDeleteOrder, isOrderCompleted, type TOrderAction } from '../domain/orderWorkflow';
import type { IOrderDetail } from '../types';
import { usePagination, type IPaginationProps } from './usePagination';

const PAGE_SIZE_OPTIONS: number[] = [10, 20, 50];

export interface IAdminOrderListOptions {
  orders: IOrderDetail[];
  isProcessing?: boolean;
  onConfirmBulkPayment: (orderIds: string[]) => Promise<string[]>;
  onConfirmBulkHandover: (orderIds: string[]) => Promise<string[]>;
  onDeleteOrders: (orderIds: string[]) => Promise<string[]>;
  onPageChanged: () => void;
}

export interface IAdminOrderList {
  searchValue: string;
  setSearchValue: (value: string) => void;
  paymentFilter: string;
  setPaymentFilter: (value: string) => void;
  handoverFilter: string;
  setHandoverFilter: (value: string) => void;
  clearFilters: () => void;
  paymentStatuses: string[];
  handoverStatuses: string[];
  filteredOrders: IOrderDetail[];
  pageItems: IOrderDetail[];
  paginationProps: IPaginationProps;
  selectedCount: number;
  selectableCount: number;
  isAllSelected: boolean;
  isSelected: (orderId: string) => boolean;
  handleOrderSelectionChange: (orderId: string) => void;
  handleSelectAllFilteredOrders: () => void;
  bulkDialogState: IBulkOrderCheck | undefined;
  openBulkDialog: (actionType: TOrderAction) => void;
  closeBulkDialog: () => void;
  handleBulkConfirm: () => void;
  isDeleteDialogOpen: boolean;
  deleteTargetOrder: IOrderDetail | undefined;
  requestDeleteOrder: (order: IOrderDetail) => void;
  closeDeleteDialog: () => void;
  confirmDeleteOrder: () => void;
}

function normalizeValue(value: string): string {
  return value.trim().toLowerCase();
}

/** Lọc, chọn nhiều, xác nhận hàng loạt và xóa đơn ở màn Quản lý giao dịch. */
export function useAdminOrderList(options: IAdminOrderListOptions): IAdminOrderList {
  const [searchValue, setSearchValue] = React.useState<string>('');
  const [paymentFilter, setPaymentFilter] = React.useState<string>('');
  const [handoverFilter, setHandoverFilter] = React.useState<string>('');
  const [selectedOrderIds, setSelectedOrderIds] = React.useState<string[]>([]);
  const [bulkDialogState, setBulkDialogState] = React.useState<IBulkOrderCheck | undefined>(undefined);
  const [deleteTargetOrderId, setDeleteTargetOrderId] = React.useState<string | undefined>(undefined);

  const clearFilters = React.useCallback((): void => {
    setSearchValue('');
    setPaymentFilter('');
    setHandoverFilter('');
  }, []);

  const paymentStatuses: string[] = React.useMemo(() => {
    return options.orders
      .map((order: IOrderDetail) => order.paymentStatus)
      .filter((value: string, index: number, values: string[]) => !!value && values.indexOf(value) === index);
  }, [options.orders]);

  const handoverStatuses: string[] = React.useMemo(() => {
    return options.orders
      .map((order: IOrderDetail) => order.handoverStatus)
      .filter((value: string, index: number, values: string[]) => !!value && values.indexOf(value) === index);
  }, [options.orders]);

  const filteredOrders: IOrderDetail[] = React.useMemo(() => {
    const normalizedSearch: string = normalizeValue(searchValue);

    return options.orders.filter((order: IOrderDetail) => {
      const matchesCode: boolean = !normalizedSearch ||
        [order.orderCode, order.buyerName, order.buyerEmail || ''].some(
          (value: string): boolean => normalizeValue(value).indexOf(normalizedSearch) >= 0
        );
      const matchesPayment: boolean = !paymentFilter || order.paymentStatus === paymentFilter;
      const matchesHandover: boolean = !handoverFilter || order.handoverStatus === handoverFilter;

      return matchesCode && matchesPayment && matchesHandover;
    });
  }, [handoverFilter, paymentFilter, options.orders, searchValue]);

  const { pageItems, paginationProps } = usePagination<IOrderDetail>(
    filteredOrders,
    PAGE_SIZE_OPTIONS,
    [handoverFilter, paymentFilter, searchValue],
    options.onPageChanged
  );

  const deleteTargetOrder: IOrderDetail | undefined = options.orders.filter(
    (order: IOrderDetail): boolean => order.orderId === deleteTargetOrderId
  )[0];

  const selectedOrderIdSet: Set<string> = React.useMemo(() => {
    return new Set<string>(selectedOrderIds);
  }, [selectedOrderIds]);

  const selectableFilteredOrders: IOrderDetail[] = React.useMemo(() => {
    return filteredOrders.filter((order: IOrderDetail): boolean => !isOrderCompleted(order));
  }, [filteredOrders]);

  const allSelectableFilteredOrdersSelected: boolean = React.useMemo(() => {
    return selectableFilteredOrders.length > 0 && selectableFilteredOrders.every((order: IOrderDetail): boolean => selectedOrderIdSet.has(order.orderId));
  }, [selectableFilteredOrders, selectedOrderIdSet]);

  React.useEffect(() => {
    setSelectedOrderIds((prevSelectedOrderIds: string[]): string[] => {
      return prevSelectedOrderIds.filter((orderId: string): boolean => {
        return options.orders.some((order: IOrderDetail): boolean => order.orderId === orderId && !isOrderCompleted(order));
      });
    });
  }, [options.orders]);

  function handleOrderSelectionChange(orderId: string): void {
    if (options.isProcessing) {
      return;
    }

    setSelectedOrderIds((prevSelectedOrderIds: string[]): string[] => {
      if (prevSelectedOrderIds.indexOf(orderId) >= 0) {
        return prevSelectedOrderIds.filter((selectedOrderId: string): boolean => selectedOrderId !== orderId);
      }

      return prevSelectedOrderIds.concat(orderId);
    });
  }

  function handleSelectAllFilteredOrders(): void {
    if (options.isProcessing || !selectableFilteredOrders.length) {
      return;
    }

    setSelectedOrderIds((prevSelectedOrderIds: string[]): string[] => {
      if (allSelectableFilteredOrdersSelected) {
        return prevSelectedOrderIds.filter((orderId: string): boolean => {
          return !selectableFilteredOrders.some((order: IOrderDetail): boolean => order.orderId === orderId);
        });
      }

      const nextSelection: string[] = prevSelectedOrderIds.slice();

      selectableFilteredOrders.forEach((order: IOrderDetail): void => {
        if (nextSelection.indexOf(order.orderId) < 0) {
          nextSelection.push(order.orderId);
        }
      });

      return nextSelection;
    });
  }

  function openBulkDialog(actionType: TOrderAction): void {
    const selectedOrders: IOrderDetail[] = options.orders.filter((order: IOrderDetail): boolean => selectedOrderIdSet.has(order.orderId));

    if (!selectedOrders.length || options.isProcessing) {
      return;
    }

    setBulkDialogState(checkBulkOrders(actionType, selectedOrders));
  }

  function closeBulkDialog(): void {
    if (options.isProcessing) {
      return;
    }

    setBulkDialogState(undefined);
  }

  function handleBulkConfirm(): void {
    if (!bulkDialogState || !bulkDialogState.validOrderIds.length || options.isProcessing) {
      return;
    }

    const confirmHandlers: Record<TOrderAction, (orderIds: string[]) => Promise<string[]>> = {
      payment: options.onConfirmBulkPayment,
      handover: options.onConfirmBulkHandover,
      delete: options.onDeleteOrders
    };

    confirmHandlers[bulkDialogState.actionType](bulkDialogState.validOrderIds).then((confirmedOrderIds: string[]): void => {
      setSelectedOrderIds((prevSelectedOrderIds: string[]): string[] => {
        return prevSelectedOrderIds.filter((orderId: string): boolean => confirmedOrderIds.indexOf(orderId) < 0);
      });
      setBulkDialogState(undefined);
    }, (): void => undefined);
  }

  function requestDeleteOrder(order: IOrderDetail): void {
    if (options.isProcessing || !canDeleteOrder(order.paymentStatus)) {
      return;
    }

    setDeleteTargetOrderId(order.orderId);
  }

  function closeDeleteDialog(): void {
    if (options.isProcessing) {
      return;
    }

    setDeleteTargetOrderId(undefined);
  }

  function confirmDeleteOrder(): void {
    if (!deleteTargetOrderId || options.isProcessing) {
      return;
    }

    options.onDeleteOrders([deleteTargetOrderId]).then((deletedIds: string[]): void => {
      if (deletedIds.length) {
        setSelectedOrderIds((prevSelectedOrderIds: string[]): string[] => {
          return prevSelectedOrderIds.filter((orderId: string): boolean => orderId !== deleteTargetOrderId);
        });
        setDeleteTargetOrderId(undefined);
      }
    }, (): void => undefined);
  }

  return {
    searchValue,
    setSearchValue,
    paymentFilter,
    setPaymentFilter,
    handoverFilter,
    setHandoverFilter,
    clearFilters,
    paymentStatuses,
    handoverStatuses,
    filteredOrders,
    pageItems,
    paginationProps,
    selectedCount: selectedOrderIds.length,
    selectableCount: selectableFilteredOrders.length,
    isAllSelected: allSelectableFilteredOrdersSelected,
    isSelected: (orderId: string): boolean => selectedOrderIdSet.has(orderId),
    handleOrderSelectionChange,
    handleSelectAllFilteredOrders,
    bulkDialogState,
    openBulkDialog,
    closeBulkDialog,
    handleBulkConfirm,
    isDeleteDialogOpen: !!deleteTargetOrderId,
    deleteTargetOrder,
    requestDeleteOrder,
    closeDeleteDialog,
    confirmDeleteOrder
  };
}
