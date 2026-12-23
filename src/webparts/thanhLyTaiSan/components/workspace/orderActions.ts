import { ORDER_TRANSITIONS, canConfirmHandover, canConfirmPayment, canDeleteOrder } from '../domain/orderWorkflow';
import type {
  IAssetItem,
  IOrderDetail,
  IOrderLineChange,
  IPaymentConfirmation,
  IStockReturn,
  IUserTransactionRecord
} from '../types';
import type { Dispatch, SetStateAction } from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { deleteUnpaidTransactionOrder, type IDeleteOrderResult } from '../services/orderDeleteService';
import { updateOrderPaymentStatus, updateTransactionStatus } from '../services/orderTransactionService';
import { editUnpaidOrder, type IEditUnpaidOrderResult } from '../services/orderEditService';
import { createOperationId, writeAuditLog, type TAuditResult } from '../services/auditLogService';
import { runWithConcurrency } from '../services/batchConcurrencyUtils';
import { sendOrderEmail } from '../services/emailService';
import type { TToastVariant } from '../ToastProvider';
import { applyRestockToAssetState } from '../domain/orderMappers';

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

export function confirmPaymentForOrder(
  ctx: IOrderActionsContext,
  orderId: string,
  confirmation?: IPaymentConfirmation
): Promise<string> {
  const targetOrder: IOrderDetail | undefined = ctx.getOrderById(orderId);

  if (!targetOrder || !targetOrder.items.length) {
    return Promise.reject(new Error('Không tìm thấy đơn hàng hợp lệ để xác nhận thanh toán.'));
  }

  if (!canConfirmPayment(targetOrder)) {
    return Promise.reject(new Error('Đơn hàng đã được xác nhận thanh toán hoặc đã bàn giao.'));
  }

  return updateOrderPaymentStatus({
    siteUrl: ctx.siteUrl,
    spHttpClient: ctx.spHttpClient,
    orderId: targetOrder.orderCode,
    paymentStatus: ORDER_TRANSITIONS.payment.paymentStatus,
    paymentRef: confirmation ? confirmation.paymentRef : undefined,
    expectedTotalAmount: confirmation ? confirmation.expectedTotalAmount : undefined
  })
    .then((): Promise<void> => {
      return updateTransactionStatus({
        siteUrl: ctx.siteUrl,
        spHttpClient: ctx.spHttpClient,
        orderId: targetOrder.orderCode,
        status: ORDER_TRANSITIONS.payment.handoverStatus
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
      ctx.updatePaymentStatusInState(orderId, ORDER_TRANSITIONS.payment.paymentStatus);
      ctx.updateTransactionStatusInState(orderId, ORDER_TRANSITIONS.payment.handoverStatus);

      sendOrderEmail(ctx.powerAutomateEmailUrl, 'XacNhanThanhToan', targetOrder.buyerEmail, targetOrder);

      return orderId;
    });
}

export function confirmHandoverForOrder(ctx: IOrderActionsContext, orderId: string): Promise<string> {
  const targetOrder: IOrderDetail | undefined = ctx.getOrderById(orderId);

  if (!targetOrder) {
    return Promise.reject(new Error('Không tìm thấy đơn hàng hợp lệ để xác nhận bàn giao.'));
  }

  if (!canConfirmHandover(targetOrder)) {
    return Promise.reject(new Error('Đơn hàng chưa thanh toán hoặc đã bàn giao.'));
  }

  return updateTransactionStatus({
    siteUrl: ctx.siteUrl,
    spHttpClient: ctx.spHttpClient,
    orderId: targetOrder.orderCode,
    status: ORDER_TRANSITIONS.handover.handoverStatus
  }).then(
    (): void => logStatusChange(ctx, targetOrder.orderCode, 'Xác nhận bàn giao', 'Thành công'),
    (error: Error): void => {
      logStatusChange(ctx, targetOrder.orderCode, 'Xác nhận bàn giao', 'Cần kiểm tra', String(error));
      throw error;
    }
  ).then((): string => {
    ctx.updateTransactionStatusInState(orderId, ORDER_TRANSITIONS.handover.handoverStatus);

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

function formatStockReturns(entries: IStockReturn[]): string {
  const quantities: Record<string, number> = {};

  entries.forEach((entry: IStockReturn): void => {
    quantities[entry.productCode] = (quantities[entry.productCode] || 0) + entry.quantity;
  });

  return Object.keys(quantities)
    .map((productCode: string) => productCode + ' (+' + String(quantities[productCode]) + ')')
    .join(', ');
}

/**
 * Xóa các đơn chưa thanh toán và hoàn tồn kho. Trả về mã các đơn đã xóa.
 * Xóa lần lượt từng đơn: các đơn thường chung sản phẩm, chạy song song sẽ tranh nhau cập nhật tồn kho.
 */
export async function handleDeleteOrders(ctx: IOrderActionsContext, orderIds: string[]): Promise<string[]> {
  if (!ctx.hasAdminRole || ctx.adminActionLoading !== undefined || !orderIds.length) {
    return [];
  }

  const deletedIds: string[] = [];
  const failedCodes: string[] = [];
  let unresolvedStock: IStockReturn[] = [];

  ctx.setAdminActionLoading('delete');

  for (let index: number = 0; index < orderIds.length; index += 1) {
    const orderId: string = orderIds[index];
    const record: IUserTransactionRecord | undefined = ctx.adminTransactionRecords.filter(
      (item: IUserTransactionRecord): boolean => item.orderId === orderId
    )[0];

    if (!record || !canDeleteOrder(record.paymentStatus)) {
      failedCodes.push(record ? record.orderCode : orderId);
      continue;
    }

    try {
      const result: IDeleteOrderResult = await deleteUnpaidTransactionOrder({
        siteUrl: ctx.siteUrl,
        spHttpClient: ctx.spHttpClient,
        orderId: record.orderCode
      });
      const removeOrder = (records: IUserTransactionRecord[]): IUserTransactionRecord[] =>
        records.filter((item: IUserTransactionRecord): boolean => item.orderId !== orderId);

      deletedIds.push(orderId);
      unresolvedStock = unresolvedStock.concat(result.unresolvedStock);
      ctx.setTransactionRecords(removeOrder);
      ctx.setAdminTransactionRecords(removeOrder);
      ctx.setAssets((assets: IAssetItem[]): IAssetItem[] => applyRestockToAssetState(assets, result.restoredStock));
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Không thể xóa đơn hàng chưa thanh toán', error);
      failedCodes.push(record.orderCode);
    }
  }

  ctx.setAdminActionLoading(undefined);

  if (ctx.currentAdminOrderId && deletedIds.indexOf(ctx.currentAdminOrderId) >= 0) {
    ctx.navigateToAdminOrderList();
  }

  if (unresolvedStock.length) {
    ctx.showToast(
      'Đã xóa ' +
        String(deletedIds.length) +
        ' đơn nhưng chưa hoàn được tồn kho: ' +
        formatStockReturns(unresolvedStock) +
        '. Vui lòng kiểm tra bảng log.',
      'error'
    );
  } else if (deletedIds.length) {
    ctx.showToast('Đã xóa ' + String(deletedIds.length) + ' đơn hàng và hoàn lại tồn kho.', 'success');
  }

  if (failedCodes.length) {
    ctx.showToast(
      'Không xóa được ' + String(failedCodes.length) + ' đơn: ' + failedCodes.join(', ') + '. Vui lòng tải lại rồi kiểm tra.',
      'error'
    );
  }

  return deletedIds;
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
            formatStockReturns(result.unresolvedStock) +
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
