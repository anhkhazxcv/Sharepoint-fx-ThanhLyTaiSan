import type { Dispatch, SetStateAction } from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import type { IOrderDetail } from '../orderDetail/types';
import type { IDeleteOrderResult, IUserTransactionRecord } from '../services/orderTransactionService';
import {
  deleteUnpaidTransactionOrder,
  updateOrderPaymentStatus,
  updateTransactionStatus
} from '../services/orderTransactionService';
import {
  editUnpaidOrder,
  type IEditUnpaidOrderResult,
  type IOrderLineChange,
  type IStockReturn
} from '../services/orderEditService';
import { createOperationId, writeAuditLog, type TAuditResult } from '../services/auditLogService';
import { runWithConcurrency } from '../services/batchConcurrencyUtils';
import { sendOrderEmail } from '../services/emailService';
import type { TToastVariant } from '../ToastProvider';
import type { IAssetItem } from '../types';
import { applyRestockToAssetState } from './orderMappers';

export type TAdminActionLoading = 'payment' | 'handover' | 'delete' | 'edit' | undefined;

const ADMIN_BULK_ACTION_CONCURRENCY: number = 4;

export interface IOrderActionsContext {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  powerAutomateEmailUrl?: string;
  hasAdminRole: boolean;
  adminActionLoading: TAdminActionLoading;
  adminTransactionRecords: IUserTransactionRecord[];
  currentAdminOrderId: string | undefined;
  getOrderById: (orderId: string) => IOrderDetail | undefined;
  updatePaymentStatusInState: (orderId: string, paymentStatus: string) => void;
  updateTransactionStatusInState: (orderId: string, status: string) => void;
  setTransactionRecords: Dispatch<SetStateAction<IUserTransactionRecord[]>>;
  setAdminTransactionRecords: Dispatch<SetStateAction<IUserTransactionRecord[]>>;
  setAssets: Dispatch<SetStateAction<IAssetItem[]>>;
  reloadAdminOrders: () => void;
  navigateToAdminOrderList: () => void;
  setAdminActionLoading: Dispatch<SetStateAction<TAdminActionLoading>>;
  showToast: (message: string, variant?: TToastVariant) => void;
}

function logStatusChange(ctx: IOrderActionsContext, orderId: string, action: string, result: TAuditResult, detail?: string): void {
  writeAuditLog(ctx.siteUrl, ctx.spHttpClient, [
    { operationId: createOperationId(), action, result, orderId, detail }
  ]);
}

/** Số bút toán ngân hàng dùng để xác nhận (từ màn Đối soát). */
export interface IPaymentConfirmation {
  paymentRef: string;
  expectedTotalAmount: number;
}

export function confirmPaymentForOrder(
  ctx: IOrderActionsContext,
  orderId: string,
  confirmation?: IPaymentConfirmation
): Promise<string> {
  const targetOrder: IOrderDetail | undefined = ctx.getOrderById(orderId);

  if (!targetOrder || !targetOrder.items.length) {
    return Promise.reject(new Error('Không tìm thấy đơn hàng hợp lệ để xác nhận thanh toán.'));
  }

  return updateOrderPaymentStatus({
    siteUrl: ctx.siteUrl,
    spHttpClient: ctx.spHttpClient,
    orderId: targetOrder.orderCode,
    paymentStatus: 'Đã thanh toán',
    paymentRef: confirmation ? confirmation.paymentRef : undefined,
    expectedTotalAmount: confirmation ? confirmation.expectedTotalAmount : undefined
  })
    .then((): Promise<void> => {
      return updateTransactionStatus({
        siteUrl: ctx.siteUrl,
        spHttpClient: ctx.spHttpClient,
        orderId: targetOrder.orderCode,
        status: 'Chờ bàn giao'
      });
    })
    .then(
      (): void =>
        logStatusChange(
          ctx,
          targetOrder.orderCode,
          'Xác nhận thanh toán',
          'Thành công',
          confirmation ? 'Đối soát sao kê. Số bút toán: ' + confirmation.paymentRef : undefined
        ),
      (error: Error): void => {
        logStatusChange(ctx, targetOrder.orderCode, 'Xác nhận thanh toán', 'Cần kiểm tra', String(error));
        throw error;
      }
    )
    .then((): string => {
      ctx.updatePaymentStatusInState(orderId, 'Đã thanh toán');
      ctx.updateTransactionStatusInState(orderId, 'Chờ bàn giao');

      sendOrderEmail(ctx.powerAutomateEmailUrl, 'XacNhanThanhToan', targetOrder.buyerEmail, targetOrder);

      return orderId;
    });
}

export function confirmHandoverForOrder(ctx: IOrderActionsContext, orderId: string): Promise<string> {
  const targetOrder: IOrderDetail | undefined = ctx.getOrderById(orderId);

  if (!targetOrder) {
    return Promise.reject(new Error('Không tìm thấy đơn hàng hợp lệ để xác nhận bàn giao.'));
  }

  return updateTransactionStatus({
    siteUrl: ctx.siteUrl,
    spHttpClient: ctx.spHttpClient,
    orderId: targetOrder.orderCode,
    status: 'Đã bàn giao'
  }).then(
    (): void => logStatusChange(ctx, targetOrder.orderCode, 'Xác nhận bàn giao', 'Thành công'),
    (error: Error): void => {
      logStatusChange(ctx, targetOrder.orderCode, 'Xác nhận bàn giao', 'Cần kiểm tra', String(error));
      throw error;
    }
  ).then((): string => {
    ctx.updateTransactionStatusInState(orderId, 'Đã bàn giao');

    sendOrderEmail(ctx.powerAutomateEmailUrl, 'XacNhanBanGiao', targetOrder.buyerEmail, targetOrder);

    return orderId;
  });
}

export function handleConfirmBulkPayment(
  ctx: IOrderActionsContext,
  orderIds: string[],
  confirmations?: Record<string, IPaymentConfirmation>
): Promise<string[]> {
  if (!ctx.hasAdminRole || ctx.adminActionLoading !== undefined || !orderIds.length) {
    return Promise.resolve([]);
  }

  ctx.setAdminActionLoading('payment');

  return runWithConcurrency(
    orderIds,
    ADMIN_BULK_ACTION_CONCURRENCY,
    (orderId: string): Promise<{ orderId: string; success: boolean }> => {
      return confirmPaymentForOrder(ctx, orderId, confirmations ? confirmations[orderId] : undefined)
        .then((confirmedOrderId: string): { orderId: string; success: boolean } => ({
          orderId: confirmedOrderId,
          success: true
        }))
        .catch((error: Error): { orderId: string; success: boolean } => {
          // eslint-disable-next-line no-console
          console.error('Không thể xác nhận thanh toán', error);
          return { orderId, success: false };
        });
    }
  )
    .then((results: { orderId: string; success: boolean }[]): string[] => {
      const successOrderIds: string[] = results
        .filter((result: { orderId: string; success: boolean }): boolean => result.success)
        .map((result: { orderId: string; success: boolean }): string => result.orderId);
      const failedCount: number = results.length - successOrderIds.length;

      if (successOrderIds.length) {
        ctx.showToast(
          successOrderIds.length === 1
            ? 'Xác nhận thanh toán đơn hàng thành công.'
            : 'Xác nhận thanh toán thành công ' + String(successOrderIds.length) + ' đơn hàng.',
          'success'
        );
      }

      if (failedCount) {
        ctx.showToast(
          orderIds.length === 1
            ? 'Không thể xác nhận thanh toán. Vui lòng thử lại.'
            : 'Có ' + String(failedCount) + ' đơn hàng không thể xác nhận thanh toán. Vui lòng thử lại.',
          'error'
        );
      }

      return successOrderIds;
    })
    .then((successOrderIds: string[]): string[] => {
      ctx.setAdminActionLoading(undefined);
      return successOrderIds;
    })
    .catch((error: Error): Promise<string[]> => {
      // eslint-disable-next-line no-console
      console.error('Không thể xác nhận thanh toán hàng loạt', error);
      ctx.setAdminActionLoading(undefined);
      ctx.showToast('Không thể xác nhận thanh toán. Vui lòng thử lại.', 'error');
      return Promise.resolve([]);
    });
}

export function handleConfirmBulkHandover(ctx: IOrderActionsContext, orderIds: string[]): Promise<string[]> {
  if (!ctx.hasAdminRole || ctx.adminActionLoading !== undefined || !orderIds.length) {
    return Promise.resolve([]);
  }

  ctx.setAdminActionLoading('handover');

  return runWithConcurrency(
    orderIds,
    ADMIN_BULK_ACTION_CONCURRENCY,
    (orderId: string): Promise<{ orderId: string; success: boolean }> => {
      return confirmHandoverForOrder(ctx, orderId)
        .then((confirmedOrderId: string): { orderId: string; success: boolean } => ({
          orderId: confirmedOrderId,
          success: true
        }))
        .catch((error: Error): { orderId: string; success: boolean } => {
          // eslint-disable-next-line no-console
          console.error('Không thể xác nhận bàn giao', error);
          return { orderId, success: false };
        });
    }
  )
    .then((results: { orderId: string; success: boolean }[]): string[] => {
      const successOrderIds: string[] = results
        .filter((result: { orderId: string; success: boolean }): boolean => result.success)
        .map((result: { orderId: string; success: boolean }): string => result.orderId);
      const failedCount: number = results.length - successOrderIds.length;

      if (successOrderIds.length) {
        ctx.showToast(
          successOrderIds.length === 1
            ? 'Xác nhận bàn giao tài sản thành công.'
            : 'Xác nhận bàn giao thành công ' + String(successOrderIds.length) + ' đơn hàng.',
          'success'
        );
      }

      if (failedCount) {
        ctx.showToast(
          orderIds.length === 1
            ? 'Không thể xác nhận bàn giao. Vui lòng thử lại.'
            : 'Có ' + String(failedCount) + ' đơn hàng không thể xác nhận bàn giao. Vui lòng thử lại.',
          'error'
        );
      }

      return successOrderIds;
    })
    .then((successOrderIds: string[]): string[] => {
      ctx.setAdminActionLoading(undefined);
      return successOrderIds;
    })
    .catch((error: Error): Promise<string[]> => {
      // eslint-disable-next-line no-console
      console.error('Không thể xác nhận bàn giao hàng loạt', error);
      ctx.setAdminActionLoading(undefined);
      ctx.showToast('Không thể xác nhận bàn giao. Vui lòng thử lại.', 'error');
      return Promise.resolve([]);
    });
}

export function handleDeleteOrder(ctx: IOrderActionsContext, orderId: string): Promise<boolean> {
  if (!ctx.hasAdminRole || ctx.adminActionLoading !== undefined) {
    return Promise.resolve(false);
  }

  const targetRecord: IUserTransactionRecord | undefined = ctx.adminTransactionRecords.filter(
    (record: IUserTransactionRecord): boolean => record.orderId === orderId
  )[0];

  if (!targetRecord) {
    ctx.showToast('Không tìm thấy đơn hàng để xóa.', 'error');
    return Promise.resolve(false);
  }

  if (targetRecord.paymentStatus === 'Đã thanh toán') {
    ctx.showToast('Chỉ có thể xóa đơn chưa được xác nhận thanh toán.', 'error');
    return Promise.resolve(false);
  }

  ctx.setAdminActionLoading('delete');

  return deleteUnpaidTransactionOrder({
    siteUrl: ctx.siteUrl,
    spHttpClient: ctx.spHttpClient,
    orderId: targetRecord.orderCode
  })
    .then((result: IDeleteOrderResult): boolean => {
      ctx.setTransactionRecords((prevRecords: IUserTransactionRecord[]): IUserTransactionRecord[] => {
        return prevRecords.filter((record: IUserTransactionRecord): boolean => record.orderId !== orderId);
      });
      ctx.setAdminTransactionRecords((prevRecords: IUserTransactionRecord[]): IUserTransactionRecord[] => {
        return prevRecords.filter((record: IUserTransactionRecord): boolean => record.orderId !== orderId);
      });
      ctx.setAssets((prevAssets: IAssetItem[]): IAssetItem[] => {
        return applyRestockToAssetState(prevAssets, result.restoredStock);
      });

      if (ctx.currentAdminOrderId === orderId) {
        ctx.navigateToAdminOrderList();
      }

      if (result.unresolvedStock.length) {
        ctx.showToast(
          'Đã xóa đơn nhưng chưa hoàn được tồn kho: ' +
            result.unresolvedStock
              .map((entry: IStockReturn) => entry.productCode + ' (+' + String(entry.quantity) + ')')
              .join(', ') +
            '. Vui lòng kiểm tra bảng log.',
          'error'
        );
      } else {
        ctx.showToast('Xóa đơn hàng thành công.', 'success');
      }
      return true;
    })
    .catch((error: Error): boolean => {
      // eslint-disable-next-line no-console
      console.error('Không thể xóa đơn hàng chưa thanh toán', error);
      ctx.showToast('Không thể xóa đơn hàng. Vui lòng thử lại.', 'error');
      return false;
    })
    .then((result: boolean): boolean => {
      ctx.setAdminActionLoading(undefined);
      return result;
    });
}

export function handleEditOrder(
  ctx: IOrderActionsContext,
  orderId: string,
  changes: IOrderLineChange[]
): Promise<boolean> {
  if (!ctx.hasAdminRole || ctx.adminActionLoading !== undefined) {
    return Promise.resolve(false);
  }

  ctx.setAdminActionLoading('edit');

  return editUnpaidOrder({ siteUrl: ctx.siteUrl, spHttpClient: ctx.spHttpClient, orderId, changes })
    .then((result: IEditUnpaidOrderResult): boolean => {
      if (!result.isEdited) {
        ctx.showToast(result.message, 'error');
        ctx.reloadAdminOrders();
        return false;
      }

      const applyResult = (records: IUserTransactionRecord[]): IUserTransactionRecord[] =>
        records.map(
          (record: IUserTransactionRecord): IUserTransactionRecord =>
            record.orderId === orderId
              ? { ...record, items: result.items, totalAmount: result.totalAmount, totalQuantity: result.totalQuantity }
              : record
        );

      ctx.setTransactionRecords(applyResult);
      ctx.setAdminTransactionRecords(applyResult);
      ctx.setAssets((prevAssets: IAssetItem[]): IAssetItem[] => applyRestockToAssetState(prevAssets, result.restoredStock));

      if (result.unresolvedStock.length) {
        ctx.showToast(
          'Đã sửa đơn nhưng chưa xác nhận được việc hoàn tồn kho: ' +
            result.unresolvedStock
              .map((entry: IStockReturn) => entry.productCode + ' (+' + String(entry.quantity) + ')')
              .join(', ') +
            '. Vui lòng kiểm tra tồn kho các sản phẩm này.',
          'error'
        );
      }

      if (result.message) {
        ctx.showToast(result.message, 'error');
      } else if (!result.unresolvedStock.length) {
        ctx.showToast('Đã sửa đơn hàng và hoàn lại tồn kho.', 'success');
      }

      return true;
    })
    .catch((error: Error): boolean => {
      // eslint-disable-next-line no-console
      console.error('Không thể sửa đơn hàng', error);
      ctx.showToast('Không thể sửa đơn hàng. Vui lòng kiểm tra lại đơn rồi thử lại.', 'error');
      ctx.reloadAdminOrders();
      return false;
    })
    .then((result: boolean): boolean => {
      ctx.setAdminActionLoading(undefined);
      return result;
    });
}
