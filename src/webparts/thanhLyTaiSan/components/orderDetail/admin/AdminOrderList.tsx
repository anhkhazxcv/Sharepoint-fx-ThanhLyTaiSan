import * as React from 'react';
import { IconButton } from '@fluentui/react';
import { DataTable, StatusBadge, getStatusBadgeVariantFromOrderStatus, type IDataTableColumn } from '../../common';
import { getOrderQuantity } from '../../domain/orderQuantity';
import { canDeleteOrder, isOrderCompleted } from '../../domain/orderWorkflow';
import type { IAdminOrderList } from '../../hooks/useAdminOrderList';
import { DeleteIcon } from '../../MagIcons';
import type { IOrderDetail } from '../../types';
import { formatCurrency, formatDate } from '../../utils/format';
import styles from '../AdminTransactionPage.module.scss';

export interface IAdminOrderListProps {
  list: IAdminOrderList;
  isProcessing?: boolean;
  onOpenOrder: (order: IOrderDetail) => void;
}

/** Danh sách đơn: bảng trên màn hình rộng, thẻ trên màn hình hẹp. */
export function AdminOrderList(props: IAdminOrderListProps): React.ReactElement {
  const { list } = props;
  const columns: IDataTableColumn<IOrderDetail>[] = [
  {
    key: 'select',
    header: '',
    headerClassName: styles.checkboxCell,
    cellClassName: styles.checkboxCell,
    renderHeader: (): React.ReactElement => (
      <input
        type="checkbox"
        className={styles.bulkCheckbox}
        checked={list.isAllSelected}
        disabled={!list.selectableCount || !!props.isProcessing}
        onChange={list.handleSelectAllFilteredOrders}
        aria-label="Chọn tất cả đơn hợp lệ"
      />
    ),
    render: (order: IOrderDetail): React.ReactElement => (
      <input
        type="checkbox"
        className={styles.bulkCheckbox}
        checked={list.isSelected(order.orderId)}
        disabled={isOrderCompleted(order) || !!props.isProcessing}
        onChange={(): void => list.handleOrderSelectionChange(order.orderId)}
        aria-label={'Chọn đơn ' + order.orderCode}
      />
    )
  },
  {
    key: 'orderCode',
    header: 'Mã đơn',
    cellClassName: styles.codeCell,
    render: (order: IOrderDetail): React.ReactElement => (
      <button type="button" className={styles.orderCodeLink} onClick={(): void => props.onOpenOrder(order)}>
        {order.orderCode}
      </button>
    )
  },
  {
    key: 'buyerName',
    header: 'Người mua',
    render: (order: IOrderDetail) => order.buyerName
  },
  {
    key: 'buyerEmail',
    header: 'Email',
    cellClassName: styles.emailCell,
    render: (order: IOrderDetail) => order.buyerEmail || '-'
  },
  {
    key: 'purchaseDate',
    header: 'Ngày mua',
    render: (order: IOrderDetail) => formatDate(order.purchaseDate)
  },
  {
    key: 'quantity',
    header: 'Số lượng',
    render: (order: IOrderDetail) => getOrderQuantity(order)
  },
  {
    key: 'totalAmount',
    header: 'Tổng tiền',
    render: (order: IOrderDetail) => formatCurrency(order.totalAmount)
  },
  {
    key: 'paymentStatus',
    header: 'Thanh toán',
    render: (order: IOrderDetail): React.ReactElement => (
      <StatusBadge
        label={order.paymentStatus}
        variant={getStatusBadgeVariantFromOrderStatus(order.paymentStatus, 'payment')}
      />
    )
  },
  {
    key: 'handoverStatus',
    header: 'Bàn giao',
    render: (order: IOrderDetail): React.ReactElement => (
      <StatusBadge
        label={order.handoverStatus}
        variant={getStatusBadgeVariantFromOrderStatus(order.handoverStatus, 'handover')}
      />
    )
  },
  {
    key: 'actions',
    header: 'Thao tác',
    render: (order: IOrderDetail): React.ReactElement => (
      <div className={styles.actionCell}>
        {canDeleteOrder(order.paymentStatus) && (
          <IconButton
            onRenderIcon={(): React.ReactElement => <DeleteIcon size={14} />}
            title="Xóa đơn"
            ariaLabel={'Xóa đơn ' + order.orderCode}
            disabled={!!props.isProcessing}
            onClick={(): void => list.requestDeleteOrder(order)}
            className={styles.deleteIconButton}
          />
        )}
      </div>
    )
  }
  ];

  return (
    <>
      <div className={styles.desktopTable}>
        <DataTable
          items={list.pageItems}
          columns={columns}
          getRowKey={(order: IOrderDetail) => order.orderId}
          getRowClassName={(order: IOrderDetail) => (isOrderCompleted(order) ? styles.disabledRow : undefined)}
          tableClassName={styles.adminTable}
          ariaLabel="Danh sách giao dịch admin"
        />
      </div>

      <div className={styles.mobileList}>
        {list.pageItems.map((order: IOrderDetail): React.ReactElement => (
          <article key={order.orderId} className={`${styles.mobileCard} ${isOrderCompleted(order) ? styles.disabledCard : ''}`}>
            <div className={styles.mobileHeader}>
              <div className={styles.mobileHeaderInfo}>
                <input
                  type="checkbox"
                  className={styles.bulkCheckbox}
                  checked={list.isSelected(order.orderId)}
                  disabled={isOrderCompleted(order) || !!props.isProcessing}
                  onChange={(): void => list.handleOrderSelectionChange(order.orderId)}
                  aria-label={'Chọn đơn ' + order.orderCode}
                />
                <button type="button" className={styles.orderCodeLink} onClick={(): void => props.onOpenOrder(order)}>
                  {order.orderCode}
                </button>
              </div>
              <div className={styles.mobileActionRow}>
                {canDeleteOrder(order.paymentStatus) && (
                  <IconButton
                    onRenderIcon={(): React.ReactElement => <DeleteIcon size={14} />}
                    title="Xóa đơn"
                    ariaLabel={'Xóa đơn ' + order.orderCode}
                    disabled={!!props.isProcessing}
                    onClick={(): void => list.requestDeleteOrder(order)}
                    className={styles.deleteIconButton}
                  />
                )}
              </div>
            </div>

            <div className={styles.mobileRow}>
              <span className={styles.mobileLabel}>Người mua</span>
              <strong>{order.buyerName}</strong>
            </div>
            <div className={styles.mobileRow}>
              <span className={styles.mobileLabel}>Email</span>
              <strong className={styles.emailCell}>{order.buyerEmail || '-'}</strong>
            </div>
            <div className={styles.mobileRow}>
              <span className={styles.mobileLabel}>Ngày mua</span>
              <strong>{formatDate(order.purchaseDate)}</strong>
            </div>
            <div className={styles.mobileRow}>
              <span className={styles.mobileLabel}>Số lượng</span>
              <strong>{getOrderQuantity(order)}</strong>
            </div>
            <div className={styles.mobileRow}>
              <span className={styles.mobileLabel}>Tổng tiền</span>
              <strong>{formatCurrency(order.totalAmount)}</strong>
            </div>
            <div className={styles.mobileRow}>
              <span className={styles.mobileLabel}>Thanh toán</span>
              <StatusBadge
                label={order.paymentStatus}
                variant={getStatusBadgeVariantFromOrderStatus(order.paymentStatus, 'payment')}
              />
            </div>
            <div className={styles.mobileRow}>
              <span className={styles.mobileLabel}>Bàn giao</span>
              <StatusBadge
                label={order.handoverStatus}
                variant={getStatusBadgeVariantFromOrderStatus(order.handoverStatus, 'handover')}
              />
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
