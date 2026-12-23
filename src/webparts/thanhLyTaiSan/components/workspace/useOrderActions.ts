import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { useNavigate } from 'react-router-dom';
import type { IOrderLineChange, IPaymentConfirmation } from '../types';
import {
  handleConfirmBulkHandover as runConfirmBulkHandover,
  handleConfirmBulkPayment as runConfirmBulkPayment,
  handleDeleteOrders as runDeleteOrders,
  handleEditOrder as runEditOrder,
  type IOrderActionsContext
} from './orderActions';
import { ROUTE_PATHS } from './routePaths';
import type { IWorkspaceData } from './useWorkspaceData';

export interface IOrderActionsOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  powerAutomateEmailUrl?: string;
  workspace: IWorkspaceData;
}

export interface IOrderActions {
  handleConfirmBulkPayment: (orderIds: string[]) => Promise<string[]>;
  handleConfirmReconciledPayments: (
    orderIds: string[],
    confirmations: Record<string, IPaymentConfirmation>
  ) => Promise<string[]>;
  handleConfirmBulkHandover: (orderIds: string[]) => Promise<string[]>;
  handleDeleteOrders: (orderIds: string[]) => Promise<string[]>;
  handleConfirmPayment: (orderId: string) => void;
  handleConfirmHandover: (orderId: string) => void;
  handleEditOrder: (orderId: string, changes: IOrderLineChange[]) => void;
}

/** Hành động admin trên đơn hàng, gắn sẵn dữ liệu và state của app. */
export function useOrderActions(options: IOrderActionsOptions): IOrderActions {
  const { workspace } = options;
  const navigate = useNavigate();

  const orderActionsContext: IOrderActionsContext = React.useMemo(
    (): IOrderActionsContext => ({
      siteUrl: options.siteUrl,
      spHttpClient: options.spHttpClient,
      powerAutomateEmailUrl: options.powerAutomateEmailUrl,
      hasAdminRole: workspace.hasAdminRole,
      adminActionLoading: workspace.adminActionLoading,
      adminTransactionRecords: workspace.adminTransactionRecords,
      currentAdminOrderId: workspace.currentAdminOrderId,
      getOrderById: workspace.getOrderById,
      updatePaymentStatusInState: workspace.updatePaymentStatusInState,
      updateTransactionStatusInState: workspace.updateTransactionStatusInState,
      setTransactionRecords: workspace.setTransactionRecords,
      setAdminTransactionRecords: workspace.setAdminTransactionRecords,
      setAssets: workspace.setAssets,
      reloadAdminOrders: workspace.reloadAdminOrders,
      navigateToAdminOrderList: (): void => {
        navigate(ROUTE_PATHS.admin);
      },
      setAdminActionLoading: workspace.setAdminActionLoading,
      showToast: workspace.showToast
    }),
    [
      navigate,
      options.siteUrl,
      options.spHttpClient,
      options.powerAutomateEmailUrl,
      workspace.hasAdminRole,
      workspace.adminActionLoading,
      workspace.adminTransactionRecords,
      workspace.currentAdminOrderId,
      workspace.getOrderById,
      workspace.updatePaymentStatusInState,
      workspace.updateTransactionStatusInState,
      workspace.setTransactionRecords,
      workspace.setAdminTransactionRecords,
      workspace.setAssets,
      workspace.reloadAdminOrders,
      workspace.setAdminActionLoading,
      workspace.showToast
    ]
  );

  const handleConfirmBulkPayment = React.useCallback(
    (orderIds: string[]): Promise<string[]> => {
      return runConfirmBulkPayment(orderActionsContext, orderIds);
    },
    [orderActionsContext]
  );

  const handleConfirmReconciledPayments = React.useCallback(
    (orderIds: string[], confirmations: Record<string, IPaymentConfirmation>): Promise<string[]> => {
      return runConfirmBulkPayment(orderActionsContext, orderIds, confirmations);
    },
    [orderActionsContext]
  );

  const handleConfirmBulkHandover = React.useCallback(
    (orderIds: string[]): Promise<string[]> => {
      return runConfirmBulkHandover(orderActionsContext, orderIds);
    },
    [orderActionsContext]
  );

  const handleDeleteOrders = React.useCallback(
    (orderIds: string[]): Promise<string[]> => {
      return runDeleteOrders(orderActionsContext, orderIds);
    },
    [orderActionsContext]
  );

  const handleConfirmPayment = React.useCallback(
    (orderId: string): void => {
      handleConfirmBulkPayment([orderId]).then((): undefined => undefined, (): undefined => undefined);
    },
    [handleConfirmBulkPayment]
  );

  const handleConfirmHandover = React.useCallback(
    (orderId: string): void => {
      handleConfirmBulkHandover([orderId]).then((): undefined => undefined, (): undefined => undefined);
    },
    [handleConfirmBulkHandover]
  );

  const handleEditOrder = React.useCallback(
    (orderId: string, changes: IOrderLineChange[]): void => {
      runEditOrder(orderActionsContext, orderId, changes).then((): undefined => undefined, (): undefined => undefined);
    },
    [orderActionsContext]
  );

  return {
    handleConfirmBulkPayment,
    handleConfirmReconciledPayments,
    handleConfirmBulkHandover,
    handleDeleteOrders,
    handleConfirmPayment,
    handleConfirmHandover,
    handleEditOrder
  };
}
