import type { IOrderDetail } from '../orderDetail/types';
import {
  buildTransactionExportRows,
  filterOrdersByDateRange,
  type ITransactionExportRow
} from '../orderDetail/utils/transactionExportUtils';
import {
  buildPurchasedItemExportRows,
  type IPurchasedItemExportRow,
  type IPurchasedItemRow
} from '../orderDetail/utils/purchasedItemUtils';
import { ALL_ROWS_SHEET_NAME, type IExportSheet, type TExportRow } from '../orderDetail/utils/reconciliationExportUtils';

function formatDateForFileName(date?: Date): string {
  if (!date) {
    return 'tatca';
  }

  const day: string = ('0' + String(date.getDate())).slice(-2);
  const month: string = ('0' + String(date.getMonth() + 1)).slice(-2);
  const year: number = date.getFullYear();

  return day + month + String(year);
}

export async function exportTransactionsToExcel(orders: IOrderDetail[], fromDate?: Date, toDate?: Date): Promise<number> {
  const filteredOrders: IOrderDetail[] = filterOrdersByDateRange(orders, fromDate, toDate);
  const rows: ITransactionExportRow[] = buildTransactionExportRows(filteredOrders);

  const XLSX = await import(/* webpackChunkName: 'xlsx-export' */ 'xlsx');
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Giao dich');

  const fileName: string = 'GiaoDich_' + formatDateForFileName(fromDate) + '_' + formatDateForFileName(toDate) + '.xlsx';
  XLSX.writeFile(workbook, fileName);

  return rows.length;
}

/** Xuất đúng các dòng sản phẩm đã mua đang hiển thị (đã lọc, đã sắp xếp). */
export async function exportPurchasedItemsToExcel(rows: IPurchasedItemRow[]): Promise<number> {
  const exportRows: IPurchasedItemExportRow[] = buildPurchasedItemExportRows(rows);

  const XLSX = await import(/* webpackChunkName: 'xlsx-export' */ 'xlsx');
  const worksheet = XLSX.utils.json_to_sheet(exportRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'San pham da mua');
  XLSX.writeFile(workbook, 'SanPhamDaMua_' + formatDateForFileName(new Date()) + '.xlsx');

  return exportRows.length;
}

/** Mỗi sheet một nhóm kết quả đối soát; có bộ lọc và độ rộng cột theo nội dung để mở ra là dùng được. */
export async function exportReconciliationToExcel(sheets: IExportSheet[], accountNumber: string): Promise<number> {
  const XLSX = await import(/* webpackChunkName: 'xlsx-export' */ 'xlsx');
  const workbook = XLSX.utils.book_new();

  sheets.forEach((sheet: IExportSheet): void => {
    const worksheet = XLSX.utils.json_to_sheet(sheet.rows);
    if (sheet.rows.length) {
      const headers: string[] = Object.keys(sheet.rows[0]);
      worksheet['!cols'] = headers.map((header: string) => {
        const longest: number = sheet.rows.reduce(
          (max: number, row: TExportRow): number => Math.max(max, String(row[header]).length),
          header.length
        );
        return { wch: Math.min(Math.max(longest + 2, 10), 60) };
      });
      if (worksheet['!ref']) {
        worksheet['!autofilter'] = { ref: worksheet['!ref'] };
      }
    }
    XLSX.utils.book_append_sheet(workbook, worksheet, sheet.name);
  });

  const allRowsSheet: IExportSheet | undefined = sheets.filter((sheet: IExportSheet) => sheet.name === ALL_ROWS_SHEET_NAME)[0];
  const rowCount: number = allRowsSheet ? allRowsSheet.rows.length : 0;
  const accountSuffix: string = accountNumber ? '_' + accountNumber.slice(-4) : '';
  XLSX.writeFile(workbook, 'DoiSoat' + accountSuffix + '_' + formatDateForFileName(new Date()) + '.xlsx');
  return rowCount;
}
