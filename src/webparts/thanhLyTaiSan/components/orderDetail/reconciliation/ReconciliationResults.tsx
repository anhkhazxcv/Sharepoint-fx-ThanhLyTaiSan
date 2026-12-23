import * as React from 'react';
import { AppButton, DataTable, EmptyState, type IDataTableColumn } from '../../common';
import type { IBankTransaction } from '../../domain/bankStatementParser';
import { getExpectedAmount, type IReconcileEntry, type IReconcileResult } from '../../domain/paymentReconciliationUtils';
import { collectEmails } from '../../domain/reconciliationExportUtils';
import { RECONCILE_TABS, getTabOrders, type TReconcileTab } from '../../domain/reconciliationSelection';
import type { IPaymentReconciliation } from '../../hooks/usePaymentReconciliation';
import { useToast } from '../../ToastProvider';
import type { IOrderDetail } from '../../types';
import { copyText } from '../../utils/clipboard';
import { formatCurrency, formatDate } from '../../utils/format';
import styles from '../AdminPaymentReconciliationPage.module.scss';

export interface IReconciliationResultsProps {
  reconciliation: IPaymentReconciliation;
  result: IReconcileResult;
  onOpenOrder: (order: IOrderDetail) => void;
}

/** Các tab kết quả đối soát và bảng giao dịch của từng tab. */
export function ReconciliationResults(props: IReconciliationResultsProps): React.ReactElement {
  const { showToast } = useToast();
  const { result } = props;
  const {
    activeTab,
    setActiveTab,
    entriesByGroup,
    assignments,
    selectedKeys,
    takenOrderIds,
    canWrite,
    matchingAccount,
    toggleSelected,
    assignOrder
  } = props.reconciliation;

  function copyToClipboard(value: string, label: string): void {
    copyText(value).then(
      (isCopied: boolean): void =>
        showToast(
          isCopied ? 'Đã sao chép ' + label + '.' : 'Không sao chép được. Vui lòng xuất Excel để lấy danh sách.',
          isCopied ? 'success' : 'error'
        ),
      (): void => undefined
    );
  }

  function renderTabToolbar(): React.ReactNode {
    const orders: IOrderDetail[] = getTabOrders(activeTab, result, entriesByGroup[activeTab], assignments);
    const emails: string = collectEmails(orders);
    const emailCount: number = emails ? emails.split('; ').length : 0;
    const codes: string = orders.map((order: IOrderDetail) => order.orderCode).join('\n');
    return (
      <div className={styles.tabToolbar}>
        <AppButton variant="secondary" disabled={!emailCount} onClick={(): void => copyToClipboard(emails, String(emailCount) + ' email')}>
          Sao chép email ({emailCount})
        </AppButton>
        <AppButton
          variant="secondary"
          disabled={!orders.length}
          onClick={(): void => copyToClipboard(codes, String(orders.length) + ' mã đơn')}
        >
          Sao chép mã đơn ({orders.length})
        </AppButton>
      </div>
    );
  }

  function renderOrderCell(order: IOrderDetail | undefined): React.ReactNode {
    if (!order) {
      return '-';
    }
    return (
      <div className={styles.stack}>
        <button type="button" className={styles.codeButton} onClick={(): void => props.onOpenOrder(order)}>
          {order.orderCode}
        </button>
        <span className={styles.muted}>{order.buyerName}</span>
      </div>
    );
  }

  function renderSelectCell(entry: IReconcileEntry): React.ReactNode {
    if (entry.group === 'needsSelection') {
      const options: IOrderDetail[] = entry.candidates.filter(
        (candidate: IOrderDetail) => !takenOrderIds[candidate.orderId] || takenOrderIds[candidate.orderId] === entry.key
      );
      return (
        <select
          className={styles.orderSelect}
          value={assignments[entry.key] || ''}
          disabled={!canWrite}
          aria-label={'Chọn đơn cho giao dịch ' + entry.transactions[0].txnNo}
          onChange={(event: React.ChangeEvent<HTMLSelectElement>): void => assignOrder(entry.key, event.target.value)}
        >
          <option value="">Chọn đơn…</option>
          {options.map((candidate: IOrderDetail) => (
            <option key={candidate.orderId} value={candidate.orderId}>
              {(candidate.orderId === entry.suggestedOrderId ? '★ ' : '') +
                candidate.orderCode +
                ' · ' +
                candidate.buyerName +
                (candidate.buyerEmail ? ' (' + candidate.buyerEmail + ')' : '')}
            </option>
          ))}
        </select>
      );
    }

    if (!entry.canConfirm) {
      return null;
    }

    return (
      <input
        type="checkbox"
        checked={!!selectedKeys[entry.key]}
        disabled={!canWrite}
        aria-label={'Chọn xác nhận đơn ' + (entry.order ? entry.order.orderCode : '')}
        onChange={(): void => toggleSelected(entry.key)}
      />
    );
  }

  const entryColumns: IDataTableColumn<IReconcileEntry>[] = [
    { key: 'select', header: 'Chọn', render: renderSelectCell },
    {
      key: 'date',
      header: 'Thời gian',
      cellClassName: styles.nowrap,
      render: (entry: IReconcileEntry) =>
        entry.transactions.map((transaction: IBankTransaction) => <div key={transaction.txnNo}>{transaction.dateText || '-'}</div>)
    },
    {
      key: 'txnNo',
      header: 'Số bút toán',
      cellClassName: styles.nowrap,
      render: (entry: IReconcileEntry) =>
        entry.transactions.map((transaction: IBankTransaction) => <div key={transaction.txnNo}>{transaction.txnNo}</div>)
    },
    {
      key: 'details',
      header: 'Nội dung chuyển khoản',
      cellClassName: styles.details,
      render: (entry: IReconcileEntry) =>
        entry.transactions.map((transaction: IBankTransaction) => <div key={transaction.txnNo}>{transaction.details}</div>)
    },
    {
      key: 'received',
      header: 'Tiền nhận',
      align: 'right',
      cellClassName: styles.nowrap,
      render: (entry: IReconcileEntry) => formatCurrency(entry.receivedAmount)
    },
    { key: 'order', header: 'Đơn hàng', render: (entry: IReconcileEntry) => renderOrderCell(entry.order) },
    {
      key: 'expected',
      header: 'Phải trả',
      align: 'right',
      cellClassName: styles.nowrap,
      render: (entry: IReconcileEntry) => (entry.order ? formatCurrency(entry.expectedAmount) : '-')
    },
    { key: 'note', header: 'Ghi chú', cellClassName: styles.note, render: (entry: IReconcileEntry) => entry.note || '-' }
  ];

  const unpaidColumns: IDataTableColumn<IOrderDetail>[] = [
    { key: 'order', header: 'Đơn hàng', render: (order: IOrderDetail) => renderOrderCell(order) },
    { key: 'email', header: 'Email', render: (order: IOrderDetail) => order.buyerEmail || '-' },
    {
      key: 'date',
      header: 'Ngày đặt',
      cellClassName: styles.nowrap,
      render: (order: IOrderDetail) => formatDate(order.purchaseDate)
    },
    {
      key: 'expected',
      header: 'Phải trả vào tài khoản này',
      align: 'right',
      cellClassName: styles.nowrap,
      render: (order: IOrderDetail) => formatCurrency(getExpectedAmount(order, matchingAccount))
    }
  ];

  return (
    <>
      <div className={styles.tabs} role="tablist" aria-label="Nhóm kết quả đối soát">
        {RECONCILE_TABS.map((tab: { key: TReconcileTab; label: string }) => {
          const count: number = tab.key === 'unpaid' ? result.unpaidWithoutTransfer.length : entriesByGroup[tab.key].length;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              className={styles.tab + (activeTab === tab.key ? ' ' + styles.tabActive : '')}
              onClick={(): void => setActiveTab(tab.key)}
            >
              {tab.label} <span className={styles.tabCount}>{count}</span>
            </button>
          );
        })}
      </div>

      {renderTabToolbar()}

      {activeTab === 'unpaid' ? (
        result.unpaidWithoutTransfer.length ? (
          <>
            <p className={styles.muted}>
              Đơn chờ xác nhận đặt trong khoảng ngày của file mà chưa thấy giao dịch nào. Chỉ đúng khi file bao trọn thời
              gian đặt đơn.
            </p>
            <DataTable<IOrderDetail>
              items={result.unpaidWithoutTransfer}
              columns={unpaidColumns}
              getRowKey={(order: IOrderDetail) => order.orderId}
              ariaLabel="Đơn chưa thấy tiền"
            />
          </>
        ) : (
          <EmptyState title="Không có đơn nào chưa thấy tiền" />
        )
      ) : entriesByGroup[activeTab].length ? (
        <DataTable<IReconcileEntry>
          items={entriesByGroup[activeTab]}
          columns={entryColumns}
          getRowKey={(entry: IReconcileEntry) => entry.key}
          tableClassName={styles.table}
          ariaLabel="Kết quả đối soát"
        />
      ) : (
        <EmptyState title="Không có giao dịch nào trong nhóm này" />
      )}
    </>
  );
}
