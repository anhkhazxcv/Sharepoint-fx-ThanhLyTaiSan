import * as React from 'react';
import { IconButton } from '@fluentui/react';
import { CheckboxField, DataTable, StatusBadge, getStatusBadgeVariantFromOrderStatus, type IDataTableColumn } from '../../common';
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

export function AdminOrderList(props: IAdminOrderListProps): React.ReactElement {
  const { list } = props;
  const columns: IDataTableColumn<IOrderDetail>[] = [
  {
    key: 'select',
    header: 'Chọn',
    headerClassName: styles.checkboxCell,
    cellClassName: styles.checkboxCell,
    renderHeader: (): React.ReactElement => (
      <CheckboxField
        checked={list.isAllSelected}
        indeterminate={!!list.selectedCount}
        disabled={!list.selectableCount || !!props.isProcessing}
        onChange={list.handleSelectAllFilteredOrders}
        ariaLabel="Chọn tất cả đơn hợp lệ"
      />
    ),
    render: (order: IOrderDetail): React.ReactElement => (
      <CheckboxField
        checked={list.isSelected(order.orderId)}
        disabled={isOrderCompleted(order) || !!props.isProcessing}
        onChange={(): void => list.handleOrderSelectionChange(order.orderId)}
        ariaLabel={'Chọn đơn ' + order.orderCode}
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
    render: (order: IOrderDetail) => (
      <div className={styles.buyer}>
        <span>{order.buyerName}</span>
        {order.buyerEmail && <span className={styles.email}>{order.buyerEmail}</span>}
      </div>
    )
  },
  {
    key: 'purchaseDate',
    header: 'Ngày mua',
    render: (order: IOrderDetail) => formatDate(order.purchaseDate)
  },
  {
    key: 'quantity',
    header: 'SL',
    align: 'right',
    render: (order: IOrderDetail) => getOrderQuantity(order)
  },
  {
    key: 'totalAmount',
    header: 'Tổng tiền',
    align: 'right',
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
    align: 'right',
    render: (order: IOrderDetail): React.ReactElement => (
      <>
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
      </>
    )
  }
  ];

  return (
    <DataTable
      items={list.pageItems}
      columns={columns}
      getRowKey={(order: IOrderDetail) => order.orderId}
      getRowClassName={(order: IOrderDetail) => (isOrderCompleted(order) ? styles.disabledRow : undefined)}
      tableClassName={styles.adminTable}
      ariaLabel="Danh sách giao dịch"
    />
  );
}
