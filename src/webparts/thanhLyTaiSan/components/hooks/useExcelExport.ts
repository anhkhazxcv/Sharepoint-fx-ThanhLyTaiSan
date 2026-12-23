import * as React from 'react';
import type { IPurchasedItemRow } from '../domain/purchasedItemUtils';
import type { IExportSheet } from '../domain/reconciliationExportUtils';
import {
  exportPurchasedItemsToExcel,
  exportReconciliationToExcel,
  exportTransactionsToExcel
} from '../services/transactionExportService';
import { useToast } from '../ToastProvider';
import type { IOrderDetail } from '../types';

export interface IExcelExport {
  isExporting: boolean;
  /** Các hàm trả về true khi đã xuất xong; lỗi được báo bằng toast. */
  exportTransactions: (orders: IOrderDetail[], fromDate?: Date, toDate?: Date) => Promise<boolean>;
  exportPurchasedItems: (rows: IPurchasedItemRow[]) => Promise<boolean>;
  exportReconciliation: (sheets: IExportSheet[], accountNumber: string) => Promise<boolean>;
}

export function useExcelExport(): IExcelExport {
  const { showToast } = useToast();
  const [isExporting, setIsExporting] = React.useState<boolean>(false);

  async function run(task: () => Promise<number>, getSuccessMessage: (count: number) => string): Promise<boolean> {
    let isExported: boolean = false;
    setIsExporting(true);

    try {
      const count: number = await task();
      isExported = true;
      showToast(getSuccessMessage(count), 'success');
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Không thể xuất Excel', error);
      showToast('Xuất Excel thất bại. Vui lòng thử lại.', 'error');
    }

    setIsExporting(false);
    return isExported;
  }

  return {
    isExporting,
    exportTransactions: (orders: IOrderDetail[], fromDate?: Date, toDate?: Date): Promise<boolean> =>
      run(
        () => exportTransactionsToExcel(orders, fromDate, toDate),
        (count: number) => 'Đã xuất ' + String(count) + ' dòng giao dịch.'
      ),
    exportPurchasedItems: (rows: IPurchasedItemRow[]): Promise<boolean> =>
      run(
        () => exportPurchasedItemsToExcel(rows),
        (count: number) => 'Đã xuất ' + String(count) + ' dòng sản phẩm đã mua.'
      ),
    exportReconciliation: (sheets: IExportSheet[], accountNumber: string): Promise<boolean> =>
      run(
        () => exportReconciliationToExcel(sheets, accountNumber),
        (count: number) => 'Đã xuất kết quả đối soát (' + String(count) + ' giao dịch).'
      )
  };
}
