import type { SPHttpClient } from '@microsoft/sp-http';
import { createOperationId } from './auditLogService';
import {
  applyStockChanges,
  type IAppliedStockChange,
  type IStockChange,
  type IStockChangeResult
} from './stockChangeService';

export const STOCK_INSUFFICIENT_ERROR: string = 'Insufficient stock for selected items.';
export const STOCK_CONFLICT_ERROR: string = 'Stock conflict: item was modified by another user.';

export interface IStockReservationItem {
  productCode: string;
  quantity: number;
  assetName?: string;
}

export interface IAppliedStockDeduction {
  itemId: number;
  productCode: string;
  previousStock: number;
  deductedQuantity: number;
}

export interface IReserveStockForOrderOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  items: IStockReservationItem[];
  operationId?: string;
}

export interface IReserveStockForOrderResult {
  deductions: IAppliedStockDeduction[];
}

export class StockReservationError extends Error {
  public readonly code: 'INSUFFICIENT' | 'CONFLICT';
  public readonly productNames?: string[];

  constructor(code: 'INSUFFICIENT' | 'CONFLICT', productNames?: string[]) {
    super(code === 'INSUFFICIENT' ? STOCK_INSUFFICIENT_ERROR : STOCK_CONFLICT_ERROR);
    this.code = code;
    this.productNames = productNames;
    this.name = 'StockReservationError';
  }
}

export function isStockReservationError(error: unknown): error is StockReservationError {
  if (error instanceof StockReservationError) {
    return true;
  }

  if (!error || typeof error !== 'object') {
    return false;
  }

  const candidate: Partial<StockReservationError> = error as Partial<StockReservationError>;

  return (
    candidate.name === 'StockReservationError' ||
    candidate.code === 'CONFLICT' ||
    candidate.code === 'INSUFFICIENT' ||
    candidate.message === STOCK_CONFLICT_ERROR ||
    candidate.message === STOCK_INSUFFICIENT_ERROR
  );
}

export function getStockReservationErrorMessage(error: StockReservationError): string {
  if (error.code === 'CONFLICT') {
    return 'Sản phẩm vừa được người khác đăng ký. Vui lòng kiểm tra lại giỏ hàng.';
  }

  const unavailableNames: string = (error.productNames || []).join(', ');

  return unavailableNames
    ? 'Sản phẩm không còn đủ số lượng: ' + unavailableNames
    : 'Sản phẩm không còn đủ số lượng.';
}

export interface IStockOperationContext {
  operationId: string;
  orderId?: string;
}

/** Cộng trả tồn kho đã trừ. Phần chưa hoàn được đã ghi vào bảng log để admin xử lý. */
export async function restoreStockDeductions(
  siteUrl: string,
  spHttpClient: SPHttpClient,
  deductions: IAppliedStockDeduction[],
  context?: IStockOperationContext
): Promise<void> {
  if (!deductions.length) {
    return;
  }

  const result: IStockChangeResult = await applyStockChanges({
    siteUrl,
    spHttpClient,
    changes: deductions.map((deduction: IAppliedStockDeduction): IStockChange => ({
      productCode: deduction.productCode,
      delta: deduction.deductedQuantity
    })),
    action: 'Hoàn tồn do đặt hàng lỗi',
    operationId: context ? context.operationId : createOperationId(),
    orderId: context ? context.orderId : undefined
  });

  if (result.notApplied.length || result.unresolved.length) {
    // eslint-disable-next-line no-console
    console.error('Không thể hoàn tác đủ tồn kho', result.notApplied.concat(result.unresolved));
  }
}

export async function reserveStockForOrder(options: IReserveStockForOrderOptions): Promise<IReserveStockForOrderResult> {
  if (options.items.some((item: IStockReservationItem) => !(item.quantity > 0))) {
    throw new Error('Số lượng trừ tồn không hợp lệ.');
  }

  const operationId: string = options.operationId || createOperationId();
  const result: IStockChangeResult = await applyStockChanges({
    siteUrl: options.siteUrl,
    spHttpClient: options.spHttpClient,
    changes: options.items.map((item: IStockReservationItem): IStockChange => ({
      productCode: item.productCode,
      delta: -item.quantity
    })),
    action: 'Trừ tồn khi đặt hàng',
    operationId
  });
  const deductions: IAppliedStockDeduction[] = result.applied.map(
    (change: IAppliedStockChange): IAppliedStockDeduction => ({
      itemId: change.itemId,
      productCode: change.productCode,
      previousStock: change.previousStock,
      deductedQuantity: -change.delta
    })
  );

  if (deductions.length === options.items.length) {
    return { deductions };
  }

  await restoreStockDeductions(options.siteUrl, options.spHttpClient, deductions, { operationId });

  if (result.insufficient.length) {
    throw new StockReservationError(
      'INSUFFICIENT',
      options.items
        .filter((item: IStockReservationItem) => result.insufficient.indexOf(item.productCode) >= 0)
        .map((item: IStockReservationItem) => item.assetName || item.productCode)
    );
  }

  if (result.lastError) {
    throw result.lastError;
  }

  throw new StockReservationError('CONFLICT');
}
