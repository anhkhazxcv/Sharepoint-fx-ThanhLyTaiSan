import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import {
  AppButton,
  ConfirmDialog,
  DataTable,
  DialogSection,
  EmptyState,
  NoticeBanner,
  PageHeader,
  StatCard,
  type IDataTableColumn
} from '../common';
import type { IBankInfoRecord } from '../services/bankInfoService';
import {
  readBankStatementFile,
  type IBankStatementParseResult,
  type IBankTransaction
} from '../services/bankStatementParser';
import { loadPaymentRefs, type IPaymentRefState } from '../services/paymentRefService';
import { exportReconciliationToExcel } from '../services/transactionExportService';
import { useToast } from '../ToastProvider';
import { copyText } from '../utils/clipboard';
import { formatCurrency, formatDate } from '../utils/format';
import type { IPaymentConfirmation } from '../workspace/orderActions';
import type { IOrderDetail } from './types';
import {
  getExpectedAmount,
  normalizeAccountNumber,
  reconcileTransactions,
  splitPaymentRefs,
  type IReconcileEntry,
  type IReconcileResult,
  type TReconcileGroup
} from './utils/paymentReconciliationUtils';
import { buildReconciliationExportSheets, collectEmails } from './utils/reconciliationExportUtils';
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

type TTab = TReconcileGroup | 'unpaid';

const TABS: { key: TTab; label: string }[] = [
  { key: 'matched', label: 'Khớp' },
  { key: 'mismatch', label: 'Lệch tiền' },
  { key: 'needsSelection', label: 'Cần chọn đơn' },
  { key: 'processed', label: 'Đã xử lý' },
  { key: 'unrelated', label: 'Không liên quan' },
  { key: 'unpaid', label: 'Đơn chưa thấy tiền' }
];

const ACCEPTED_EXTENSIONS: string[] = ['.xls', '.xlsx'];

interface ISelectedItem {
  entry: IReconcileEntry;
  order: IOrderDetail;
}

function maskAccount(account: string): string {
  return account.length > 8 ? account.slice(0, 4) + '…' + account.slice(-4) : account;
}

function joinRefs(transactions: IBankTransaction[]): string {
  return transactions.map((transaction: IBankTransaction) => transaction.txnNo).join(', ');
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
  const [parseResult, setParseResult] = React.useState<IBankStatementParseResult | undefined>(undefined);
  const [fileName, setFileName] = React.useState<string>('');
  const [isReading, setIsReading] = React.useState<boolean>(false);
  const [fileError, setFileError] = React.useState<string>('');
  const [isDragging, setIsDragging] = React.useState<boolean>(false);
  const [refState, setRefState] = React.useState<IPaymentRefState | undefined>(undefined);
  const [refError, setRefError] = React.useState<string>('');
  const [activeTab, setActiveTab] = React.useState<TTab>('matched');
  const [selectedKeys, setSelectedKeys] = React.useState<Record<string, boolean>>({});
  const [assignments, setAssignments] = React.useState<Record<string, string>>({});
  const [isConfirmOpen, setIsConfirmOpen] = React.useState<boolean>(false);
  const [isExporting, setIsExporting] = React.useState<boolean>(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const { showToast } = useToast();

  const loadRefs = React.useCallback((): void => {
    setRefError('');
    loadPaymentRefs(props.siteUrl, props.spHttpClient)
      .then((state: IPaymentRefState): void => setRefState(state))
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể đọc Số bút toán đã lưu', error);
        setRefError('Không đọc được Số bút toán đã lưu trên đơn hàng.');
      });
  }, [props.siteUrl, props.spHttpClient]);

  React.useEffect(() => {
    loadRefs();
  }, [loadRefs]);

  const knownAccounts: string[] = React.useMemo(
    () =>
      Object.keys(props.bankInfoMap)
        .map((key: string) => normalizeAccountNumber(props.bankInfoMap[key].accountNumber))
        .filter((account: string) => !!account),
    [props.bankInfoMap]
  );
  const statementAccount: string = parseResult ? parseResult.accountNumber : '';
  const isAccountMismatch: boolean = !!statementAccount && knownAccounts.length > 0 && knownAccounts.indexOf(statementAccount) < 0;
  // Chỉ so theo tài khoản khi biết chắc tài khoản trong file là tài khoản nhận tiền của app.
  const matchingAccount: string = statementAccount && knownAccounts.indexOf(statementAccount) >= 0 ? statementAccount : '';

  const result: IReconcileResult | undefined = React.useMemo(() => {
    if (!parseResult || parseResult.errorMessage || !refState) {
      return undefined;
    }
    return reconcileTransactions(parseResult.transactions, props.orders, {
      accountNumber: matchingAccount,
      paymentRefs: refState.refs
    });
  }, [matchingAccount, parseResult, props.orders, refState]);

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

  const entriesByGroup = React.useMemo(() => {
    const groups: Record<string, IReconcileEntry[]> = {};
    TABS.forEach((tab: { key: TTab }): void => {
      groups[tab.key] = [];
    });
    if (result) {
      result.entries.forEach((entry: IReconcileEntry): void => {
        groups[entry.group].push(entry);
      });
    }
    return groups;
  }, [result]);

  const canWrite: boolean = !!refState && refState.isColumnAvailable && !isAccountMismatch && !props.isProcessing;

  /** Đơn đang được chọn ở dòng khác (khớp sẵn hoặc gán tay): không cho gán thêm lần nữa. */
  const takenOrderIds: Record<string, string> = React.useMemo(() => {
    const taken: Record<string, string> = {};
    if (result) {
      result.entries.forEach((entry: IReconcileEntry): void => {
        if (entry.order && entry.group !== 'processed' && entry.group !== 'needsSelection') {
          taken[entry.order.orderId] = entry.key;
        }
      });
    }
    Object.keys(assignments).forEach((key: string): void => {
      if (assignments[key]) {
        taken[assignments[key]] = key;
      }
    });
    return taken;
  }, [assignments, result]);

  const selectedItems: ISelectedItem[] = React.useMemo(() => {
    if (!result) {
      return [];
    }
    const items: ISelectedItem[] = [];
    result.entries.forEach((entry: IReconcileEntry): void => {
      if (!selectedKeys[entry.key]) {
        return;
      }
      if (entry.group === 'needsSelection') {
        const orderId: string | undefined = assignments[entry.key];
        const order: IOrderDetail | undefined = entry.candidates.filter((candidate: IOrderDetail) => candidate.orderId === orderId)[0];
        if (order) {
          items.push({ entry, order });
        }
      } else if (entry.canConfirm && entry.order) {
        items.push({ entry, order: entry.order });
      }
    });
    return items;
  }, [assignments, result, selectedKeys]);

  const selectedAmount: number = selectedItems.reduce((sum: number, item: ISelectedItem) => sum + item.entry.receivedAmount, 0);
  const overpaidItems: ISelectedItem[] = selectedItems.filter((item: ISelectedItem) => item.entry.group === 'mismatch');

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

  function handleFile(file: File | undefined): void {
    if (!file) {
      return;
    }
    const lowerName: string = file.name.toLowerCase();
    if (!ACCEPTED_EXTENSIONS.some((extension: string): boolean => lowerName.slice(-extension.length) === extension)) {
      setFileError('Chỉ nhận file Excel (.xls, .xlsx).');
      return;
    }

    setIsReading(true);
    setFileError('');
    setFileName(file.name);
    readBankStatementFile(file)
      .then((parsed: IBankStatementParseResult): void => {
        setParseResult(parsed);
        setFileError(parsed.errorMessage);
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể đọc file sao kê', error);
        setParseResult(undefined);
        setFileError('Không đọc được file. Hãy dùng file Excel tải từ Internet Banking.');
      })
      .then(
        (): void => setIsReading(false),
        (): undefined => undefined
      );
  }

  function resetFile(): void {
    setParseResult(undefined);
    setFileName('');
    setFileError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function toggleSelected(key: string): void {
    setSelectedKeys((previous: Record<string, boolean>) => ({ ...previous, [key]: !previous[key] }));
  }

  function assignOrder(key: string, orderId: string): void {
    setAssignments((previous: Record<string, string>) => ({ ...previous, [key]: orderId }));
    setSelectedKeys((previous: Record<string, boolean>) => ({ ...previous, [key]: !!orderId }));
  }

  function handleConfirm(): void {
    const confirmations: Record<string, IPaymentConfirmation> = {};
    const orderIds: string[] = selectedItems.map((item: ISelectedItem): string => {
      confirmations[item.order.orderId] = {
        paymentRef: joinRefs(item.entry.transactions),
        expectedTotalAmount: item.order.totalAmount
      };
      return item.order.orderId;
    });

    props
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
        (): void => setIsConfirmOpen(false),
        (): undefined => undefined
      );
  }

  /** Đơn của từng dòng trong tab đang mở: đơn khớp sẵn, hoặc đơn admin đã chọn ở tab "Cần chọn đơn". */
  function getActiveTabOrders(): IOrderDetail[] {
    if (!result) {
      return [];
    }
    if (activeTab === 'unpaid') {
      return result.unpaidWithoutTransfer;
    }
    const orders: IOrderDetail[] = [];
    entriesByGroup[activeTab].forEach((entry: IReconcileEntry): void => {
      const orderId: string | undefined = assignments[entry.key];
      const order: IOrderDetail | undefined =
        entry.order || entry.candidates.filter((candidate: IOrderDetail) => candidate.orderId === orderId)[0];
      if (order && orders.indexOf(order) < 0) {
        orders.push(order);
      }
    });
    return orders;
  }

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

  function handleExport(): void {
    if (!result) {
      return;
    }
    setIsExporting(true);
    exportReconciliationToExcel(
      buildReconciliationExportSheets(result, { accountNumber: matchingAccount, assignments, selectedKeys }),
      statementAccount
    )
      .then((count: number): void => showToast('Đã xuất kết quả đối soát (' + String(count) + ' giao dịch).', 'success'))
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể xuất kết quả đối soát', error);
        showToast('Xuất Excel thất bại. Vui lòng thử lại.', 'error');
      })
      .then(
        (): void => setIsExporting(false),
        (): undefined => undefined
      );
  }

  function renderTabToolbar(): React.ReactNode {
    const orders: IOrderDetail[] = getActiveTabOrders();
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

  function renderUploadZone(): React.ReactElement {
    return (
      <div
        className={styles.dropZone + (isDragging ? ' ' + styles.dropZoneActive : '')}
        onDragOver={(event: React.DragEvent<HTMLDivElement>): void => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(): void => setIsDragging(false)}
        onDrop={(event: React.DragEvent<HTMLDivElement>): void => {
          event.preventDefault();
          setIsDragging(false);
          handleFile(event.dataTransfer.files[0]);
        }}
      >
        <strong>Kéo thả file sao kê Techcombank (.xls, .xlsx) vào đây</strong>
        <AppButton variant="secondary" disabled={isReading} onClick={(): void => fileInputRef.current?.click()}>
          {isReading ? 'Đang đọc file...' : 'Chọn file'}
        </AppButton>
        <ol className={styles.guide}>
          <li>Vào Internet Banking, mở sao kê tài khoản nhận tiền thanh lý.</li>
          <li>Chọn khoảng ngày cần đối soát, xuất file Excel.</li>
          <li>Kéo file vào đây. Có thể tải lại file đã đối soát: giao dịch đã xử lý không bị xác nhận lần nữa.</li>
        </ol>
        <span className={styles.muted}>File chỉ được đọc trên máy bạn, không tải lên SharePoint.</span>
      </div>
    );
  }

  const hasResult: boolean = !!result && !!parseResult;

  return (
    <section className={styles.card}>
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_EXTENSIONS.join(',')}
        className={styles.hiddenInput}
        onChange={(event: React.ChangeEvent<HTMLInputElement>): void => handleFile(event.target.files ? event.target.files[0] : undefined)}
      />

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

      {refState && !refState.isColumnAvailable && (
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
          {renderUploadZone()}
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
          {!refState && !refError && <div className={styles.muted}>Đang đọc Số bút toán đã lưu...</div>}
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

          <div className={styles.tabs} role="tablist" aria-label="Nhóm kết quả đối soát">
            {TABS.map((tab: { key: TTab; label: string }) => {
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

      <ConfirmDialog
        isOpen={isConfirmOpen}
        title={'Xác nhận thanh toán ' + String(selectedItems.length) + ' đơn'}
        titleId="payment-reconcile-dialog-title"
        isBlocking={props.isProcessing}
        onDismiss={(): void => {
          if (!props.isProcessing) {
            setIsConfirmOpen(false);
          }
        }}
        secondaryAction={{ label: 'Hủy', onClick: (): void => setIsConfirmOpen(false), disabled: props.isProcessing }}
        primaryAction={{
          label: 'Xác nhận',
          loadingLabel: props.isProcessing ? 'Đang xác nhận...' : undefined,
          onClick: handleConfirm,
          disabled: props.isProcessing || !selectedItems.length
        }}
      >
        <DialogSection>
          Xác nhận thanh toán {selectedItems.length} đơn, tổng tiền nhận {formatCurrency(selectedAmount)}. Hệ thống sẽ gửi email
          xác nhận cho {selectedItems.length} người mua và lưu Số bút toán vào từng đơn.
        </DialogSection>
        {overpaidItems.length > 0 && (
          <DialogSection warning>
            Có {overpaidItems.length} đơn chuyển thừa:{' '}
            {overpaidItems
              .map((item: ISelectedItem) => item.order.orderCode + ' (' + formatCurrency(item.entry.receivedAmount - item.entry.expectedAmount) + ')')
              .join(', ')}
            .
          </DialogSection>
        )}
        {selectedItems.some((item: ISelectedItem) => splitPaymentRefs(joinRefs(item.entry.transactions)).length > 1) && (
          <DialogSection>Một số đơn được xác nhận bằng nhiều giao dịch cộng lại.</DialogSection>
        )}
      </ConfirmDialog>
    </section>
  );
}
