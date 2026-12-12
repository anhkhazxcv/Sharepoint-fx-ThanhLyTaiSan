import * as React from 'react';
import { FiAlertTriangle, FiCheckCircle, FiClipboard, FiLock } from 'react-icons/fi';
import type { IOrderItem } from './types';
import { CopyButton } from '../common';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { formatCurrency } from './utils/format';
import { buildVietQrImageUrl, DEFAULT_QR_BANK_SLUG } from '../services/bankInfoService';
import styles from './PaymentManagementTable.module.scss';

// Phải khớp với DEFAULT_QR_BANK_SLUG dùng để sinh mã QR.
const QR_BANK_NAME: string = DEFAULT_QR_BANK_SLUG.charAt(0).toUpperCase() + DEFAULT_QR_BANK_SLUG.slice(1);

export interface IPaymentManagementTableProps {
  items: IOrderItem[];
  /** Đơn đã thanh toán: ẩn mã QR để tránh chuyển khoản lần hai. */
  isPaid?: boolean;
}

interface IPaymentGroupData {
  legalEntity: string;
  bankAccountName: string;
  bankAccountNumber: string;
  groupTotal: number;
  qrImageUrl: string;
  transferContent: string;
  items: IOrderItem[];
}

function buildGroups(items: IOrderItem[]): IPaymentGroupData[] {
  const groupMap: Map<string, IPaymentGroupData> = new Map<string, IPaymentGroupData>();
  const order: string[] = [];

  items.forEach(function (item: IOrderItem): void {
    const key: string = item.legalEntity || '';
    if (!groupMap.has(key)) {
      order.push(key);
      groupMap.set(key, {
        legalEntity: key,
        bankAccountName: item.bankAccountName || '',
        bankAccountNumber: item.bankAccountNumber || '',
        groupTotal: 0,
        qrImageUrl: '',
        transferContent: item.transferContent || '',
        items: []
      });
    }
    const group: IPaymentGroupData = groupMap.get(key) as IPaymentGroupData;
    group.groupTotal += item.amount;
    group.items.push(item);
  });

  order.forEach(function (key: string): void {
    const group: IPaymentGroupData = groupMap.get(key) as IPaymentGroupData;
    if (group.bankAccountNumber) {
      group.qrImageUrl = buildVietQrImageUrl(
        DEFAULT_QR_BANK_SLUG,
        group.bankAccountNumber,
        'compact2',
        group.groupTotal,
        group.transferContent,
        group.bankAccountName
      );
    }
  });

  return order.map(function (key: string): IPaymentGroupData {
    return groupMap.get(key) as IPaymentGroupData;
  });
}

function VietQrBadge(): React.ReactElement {
  return (
    <span className={styles.vietqrBadge}>
      <svg className={styles.vietqrIcon} viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="6" fill="#00A95C" />
        <rect x="4" y="4" width="10" height="10" rx="1.5" fill="white" />
        <rect x="5.5" y="5.5" width="7" height="7" rx="1" fill="#00A95C" />
        <rect x="7" y="7" width="4" height="4" fill="white" />
        <rect x="18" y="4" width="10" height="10" rx="1.5" fill="white" />
        <rect x="19.5" y="5.5" width="7" height="7" rx="1" fill="#00A95C" />
        <rect x="21" y="7" width="4" height="4" fill="white" />
        <rect x="4" y="18" width="10" height="10" rx="1.5" fill="white" />
        <rect x="5.5" y="19.5" width="7" height="7" rx="1" fill="#00A95C" />
        <rect x="7" y="21" width="4" height="4" fill="white" />
        <rect x="18" y="18" width="4" height="4" fill="white" />
        <rect x="24" y="18" width="4" height="4" fill="white" />
        <rect x="18" y="24" width="4" height="4" fill="white" />
        <rect x="24" y="24" width="4" height="4" fill="white" />
      </svg>
      VietQR
    </span>
  );
}

function AssetInfo(props: { item: IOrderItem }): React.ReactElement {
  const { item } = props;

  return (
    <div className={styles.assetCell}>
      <div className={styles.thumbnailWrap}>
        <img
          className={styles.thumbnail}
          src={item.imageUrl}
          alt={item.assetName}
        />
      </div>
      <div className={styles.assetInfo}>
        <div className={styles.assetName}>{item.assetName}</div>
        <div className={styles.assetMeta}>Mã TS: <strong>{item.assetCode}</strong></div>
        <div className={styles.assetMeta}>Tình trạng: {item.condition}</div>
        <div className={styles.assetMeta}>Site: {item.site}</div>
        <div className={styles.assetQty}>× {item.quantity}</div>
      </div>
    </div>
  );
}

interface IPaymentGroupProps {
  group: IPaymentGroupData;
  isPaid: boolean;
}

function BankInfo(props: IPaymentGroupProps): React.ReactElement {
  const { group } = props;

  if (props.isPaid) {
    return <strong className={styles.accountValue}>{group.legalEntity || 'Không xác định'}</strong>;
  }

  if (!group.bankAccountNumber) {
    return (
      <div className={styles.adminError}>
        <FiAlertTriangle className={styles.adminErrorIcon} aria-hidden="true" />
        <span className={styles.adminErrorTitle}>Chưa có thông tin thanh toán</span>
        <span className={styles.adminErrorMsg}>
          Vui lòng liên hệ admin để cấu hình tài khoản cho pháp nhân <strong>{group.legalEntity || 'này'}</strong>.
        </span>
      </div>
    );
  }

  return (
    <div className={styles.legalCell}>
      <div className={styles.accountRow}>
        <span className={styles.accountLabel}>Ngân hàng:</span>
        <strong className={styles.accountValue}>{QR_BANK_NAME}</strong>
      </div>
      <div className={styles.accountRow}>
        <span className={styles.accountLabel}>Tên TK:</span>
        <strong className={styles.accountValue}>{group.bankAccountName}</strong>
      </div>
      <div className={styles.accountRow}>
        <span className={styles.accountLabel}>Số TK:</span>
        <strong className={styles.accountNumber}>{group.bankAccountNumber}</strong>
        <CopyButton value={group.bankAccountNumber} label="số tài khoản" />
      </div>
      <div className={styles.accountRow}>
        <span className={styles.accountLabel}>Số tiền:</span>
        <strong className={styles.accountValue}>{formatCurrency(group.groupTotal)}</strong>
        <CopyButton value={String(Math.round(group.groupTotal))} label="số tiền" />
      </div>
      {group.transferContent && (
        <div className={styles.accountRow}>
          <span className={styles.accountLabel}>Nội dung:</span>
          <strong className={styles.accountValue}>{group.transferContent}</strong>
          <CopyButton value={group.transferContent} label="nội dung chuyển khoản" />
        </div>
      )}
    </div>
  );
}

function QrInfo(props: IPaymentGroupProps): React.ReactElement {
  const { group } = props;

  if (props.isPaid) {
    return (
      <div className={styles.paidNote}>
        <FiCheckCircle size={22} aria-hidden="true" />
        <span>Đã thanh toán</span>
      </div>
    );
  }

  return (
    <div className={styles.qrCell}>
      {group.qrImageUrl ? (
        <>
          <img
            className={styles.qrImage}
            src={group.qrImageUrl}
            alt={'QR ' + (group.legalEntity || 'thanh toán')}
          />
          <VietQrBadge />
        </>
      ) : (
        <div className={styles.qrAdminError}>
          <FiLock className={styles.qrAdminErrorIcon} aria-hidden="true" />
          <span className={styles.qrAdminErrorMsg}>Không thể tạo mã QR</span>
          <span className={styles.qrAdminErrorSub}>Vui lòng liên hệ admin</span>
        </div>
      )}
    </div>
  );
}

export function PaymentManagementTable(props: IPaymentManagementTableProps): React.ReactElement {
  const isMobileLayout: boolean = useMediaQuery('(max-width: 768px)');

  if (!props.items.length) {
    return (
      <div className={styles.emptyState}>
        <FiClipboard className={styles.emptyIcon} aria-hidden="true" />
        <strong>Chưa có tài sản trong đơn hàng</strong>
        <span>Dữ liệu sẽ hiển thị tại đây khi đơn hàng được tạo.</span>
      </div>
    );
  }

  const groups: IPaymentGroupData[] = buildGroups(props.items);

  if (isMobileLayout) {
    return (
      <div className={styles.mobileGroups}>
        {groups.map((group: IPaymentGroupData) => (
          <section key={group.legalEntity} className={styles.mobileGroup}>
            <h2 className={styles.mobileGroupTitle}>{group.legalEntity || 'Không xác định'}</h2>
            {group.items.map((item: IOrderItem) => (
              <div key={item.id} className={styles.mobileItem}>
                <AssetInfo item={item} />
                <strong className={styles.paymentAmount}>{formatCurrency(item.amount)}</strong>
              </div>
            ))}
            <div className={styles.mobileTotal}>
              <span>Tổng thanh toán</span>
              <strong>{formatCurrency(group.groupTotal)}</strong>
            </div>
            <QrInfo group={group} isPaid={!!props.isPaid} />
            {!props.isPaid && <BankInfo group={group} isPaid={false} />}
          </section>
        ))}
      </div>
    );
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.tableHeader}>
        <h2 className={styles.tableTitle}>Bảng Quản Lý Thanh Toán Tài Sản</h2>
      </div>

      <div className={styles.tableScroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.thAsset}>Tài sản</th>
              <th className={styles.thLegal}>Thông tin pháp nhân</th>
              <th className={styles.thPayment}>Thanh toán</th>
              <th className={styles.thQr}>Mã QR</th>
            </tr>
          </thead>
          <tbody>
            {groups.map(function (group: IPaymentGroupData): React.ReactElement {
              const rowSpanCount: number = group.items.length;

              return (
                <React.Fragment key={group.legalEntity}>
                  {group.items.map(function (item: IOrderItem, itemIndex: number): React.ReactElement {
                    return (
                      <tr key={item.id}>
                        {/* Cột Tài sản - mỗi hàng */}
                        <td className={styles.tdAsset}>
                          <AssetInfo item={item} />
                        </td>

                        {/* Cột Thông tin pháp nhân - chỉ render ở hàng đầu, dùng rowSpan */}
                        {itemIndex === 0 && (
                          <td className={styles.tdLegal} rowSpan={rowSpanCount}>
                            <BankInfo group={group} isPaid={!!props.isPaid} />
                          </td>
                        )}

                        {/* Cột Thanh toán - từng sản phẩm */}
                        <td className={styles.tdPayment}>
                          <div className={styles.paymentCell}>
                            <div className={styles.paymentAmount}>{formatCurrency(item.amount)}</div>
                          </div>
                        </td>

                        {/* Cột Mã QR - chỉ render ở hàng đầu, dùng rowSpan */}
                        {itemIndex === 0 && (
                          <td className={styles.tdQr} rowSpan={rowSpanCount}>
                            <QrInfo group={group} isPaid={!!props.isPaid} />
                          </td>
                        )}
                      </tr>
                    );
                  })}

                  {/* Hàng tổng nhóm */}
                  <tr className={styles.groupTotalRow}>
                    <td colSpan={2} className={styles.groupTotalLabel}>
                      Tổng thanh toán — <strong>{group.legalEntity || 'Không xác định'}</strong>
                      {!props.isPaid && group.transferContent && (
                        <span className={styles.groupTransferContent}>{group.transferContent}</span>
                      )}
                    </td>
                    <td className={styles.groupTotalAmount}>
                      {formatCurrency(group.groupTotal)}
                    </td>
                    <td />
                  </tr>
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
