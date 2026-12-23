import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { AppButton, NoticeBanner, PageHeader, StatCard } from '../common';
import type { IBankTransaction } from '../domain/bankStatementParser';
import { buildReconciliationExportSheets } from '../domain/reconciliationExportUtils';
import type { ISelectedReconcileItem } from '../domain/reconciliationSelection';
import { useBankStatementFile } from '../hooks/useBankStatementFile';
import { useExcelExport } from '../hooks/useExcelExport';
import { usePaymentReconciliation, type IPaymentReconciliation } from '../hooks/usePaymentReconciliation';
import type { IBankInfoRecord, IOrderDetail, IPaymentConfirmation } from '../types';
import { formatCurrency, formatDate } from '../utils/format';
import { ReconciliationConfirmDialog } from './reconciliation/ReconciliationConfirmDialog';
import { ReconciliationResults } from './reconciliation/ReconciliationResults';
import { StatementUploadZone } from './reconciliation/StatementUploadZone';
import styles from './AdminPaymentReconciliationPage.module.scss';

export interface IAdminPaymentReconciliationPageProps {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  orders: IOrderDetail[];
  bankInfoMap: Record<string, IBankInfoRecord>;
  isProcessing: boolean;
  onConfirm: (orderIds: string[], confirmations: Record<string, IPaymentConfirmation>) => Promise<string[]>;
  onOpenOrder: (order: IOrderDetail) => void;
}

function maskAccount(account: string): string {
  return account.length > 8 ? account.slice(0, 4) + '…' + account.slice(-4) : account;
}

function formatPeriod(transactions: IBankTransaction[]): string {
  const times: number[] = transactions
    .filter((transaction: IBankTransaction) => !!transaction.date)
    .map((transaction: IBankTransaction) => (transaction.date as Date).getTime());
  if (!times.length) {
    return '';
  }
  const from: string = formatDate(new Date(Math.min(...times)).toISOString());
  const to: string = formatDate(new Date(Math.max(...times)).toISOString());
  return from === to ? from : from + ' – ' + to;
}

export function AdminPaymentReconciliationPage(props: IAdminPaymentReconciliationPageProps): React.ReactElement {
  const [isConfirmOpen, setIsConfirmOpen] = React.useState<boolean>(false);
  const { isExporting, exportReconciliation } = useExcelExport();
  const { parseResult, fileName, fileError, isReading, handleFile, resetFile } = useBankStatementFile();
  const reconciliation: IPaymentReconciliation = usePaymentReconciliation({
    siteUrl: props.siteUrl,
    spHttpClient: props.spHttpClient,
    orders: props.orders,
    bankInfoMap: props.bankInfoMap,
    isProcessing: props.isProcessing,
    parseResult,
    onConfirm: props.onConfirm
  });
  const {
    isRefColumnAvailable,
    refError,
    loadRefs,
    statementAccount,
    matchingAccount,
    isAccountMismatch,
    result,
    entriesByGroup,
    canWrite,
    selectedItems
  } = reconciliation;
  const selectedAmount: number = selectedItems.reduce(
    (sum: number, item: ISelectedReconcileItem) => sum + item.entry.receivedAmount,
    0
  );
  const hasResult: boolean = !!result && !!parseResult;

  function handleExport(): void {
    if (!result) {
      return;
    }
    exportReconciliation(
      buildReconciliationExportSheets(result, {
        accountNumber: matchingAccount,
        assignments: reconciliation.assignments,
        selectedKeys: reconciliation.selectedKeys
      }),
      statementAccount
    ).then((): undefined => undefined, (): undefined => undefined);
  }

  return (
    <section className={styles.card}>
      <PageHeader
        title="Đối soát thanh toán"
        subtitle="Đọc sao kê ngân hàng, ghép giao dịch với đơn hàng và xác nhận thanh toán."
        actions={
          hasResult ? (
            <div className={styles.headerActions}>
              <AppButton variant="secondary" disabled={isExporting} onClick={handleExport}>
                {isExporting ? 'Đang xuất...' : 'Xuất Excel'}
              </AppButton>
              <AppButton variant="secondary" disabled={props.isProcessing} onClick={resetFile}>
                Chọn file khác
              </AppButton>
            </div>
          ) : undefined
        }
      />

      {isRefColumnAvailable === false && (
        <NoticeBanner variant="warning">
          List đơn hàng chưa có cột Số bút toán (PaymentRef), nên màn này chỉ cho xem, chưa cho xác nhận. Nhờ quản trị site
          chạy scriptSharePoint/Add-ThanhLyPaymentRefColumn.ps1 rồi tải lại trang.
        </NoticeBanner>
      )}
      {refError && (
        <NoticeBanner variant="error">
          {refError}{' '}
          <button type="button" className={styles.linkButton} onClick={loadRefs}>
            Thử lại
          </button>
        </NoticeBanner>
      )}

      {!hasResult && (
        <>
          <StatementUploadZone isReading={isReading} onFile={handleFile} />
          {fileError && (
            <NoticeBanner variant="error">
              <div>
                {fileName ? fileName + ': ' : ''}
                {fileError}
              </div>
              {parseResult && parseResult.headerLabels.length > 0 && (
                <div className={styles.muted}>Tiêu đề đọc được: {parseResult.headerLabels.join(' | ')}</div>
              )}
            </NoticeBanner>
          )}
          {isRefColumnAvailable === undefined && !refError && <div className={styles.muted}>Đang đọc Số bút toán đã lưu...</div>}
        </>
      )}

      {hasResult && result && parseResult && (
        <>
          <div className={styles.summary}>
            <strong>{fileName}</strong>
            <span>Tài khoản {statementAccount ? maskAccount(statementAccount) : 'không xác định'}</span>
            <span>{formatPeriod(parseResult.transactions)}</span>
            <span>{parseResult.transactions.length} giao dịch tiền vào</span>
            {parseResult.duplicateCount > 0 && <span>đã bỏ {parseResult.duplicateCount} dòng trùng</span>}
          </div>

          {isAccountMismatch && (
            <NoticeBanner variant="error">
              Tài khoản trong file ({maskAccount(statementAccount)}) không phải tài khoản nhận tiền khai báo trong
              lstThongTinNganHang. Không cho xác nhận để tránh đối soát nhầm sao kê.
            </NoticeBanner>
          )}
          {!statementAccount && (
            <NoticeBanner variant="warning">
              Không xác định được số tài khoản trong file: số tiền được so với tổng tiền đơn.
            </NoticeBanner>
          )}

          <div className={styles.kpiGrid}>
            <StatCard label="Khớp" value={entriesByGroup.matched.length} />
            <StatCard label="Lệch tiền" value={entriesByGroup.mismatch.length} />
            <StatCard label="Cần chọn đơn" value={entriesByGroup.needsSelection.length} />
            <StatCard label="Đơn chưa thấy tiền" value={result.unpaidWithoutTransfer.length} />
          </div>

          <ReconciliationResults reconciliation={reconciliation} result={result} onOpenOrder={props.onOpenOrder} />

          <div className={styles.footerBar}>
            <span>
              Đã chọn <strong>{selectedItems.length}</strong> đơn · <strong>{formatCurrency(selectedAmount)}</strong>
            </span>
            <AppButton disabled={!canWrite || !selectedItems.length} onClick={(): void => setIsConfirmOpen(true)}>
              {props.isProcessing ? 'Đang xác nhận...' : 'Xác nhận thanh toán'}
            </AppButton>
          </div>
        </>
      )}

      <ReconciliationConfirmDialog
        isOpen={isConfirmOpen}
        isProcessing={props.isProcessing}
        selectedItems={selectedItems}
        selectedAmount={selectedAmount}
        onDismiss={(): void => setIsConfirmOpen(false)}
        onConfirm={(): void => reconciliation.confirmSelected((): void => setIsConfirmOpen(false))}
      />
    </section>
  );
}
