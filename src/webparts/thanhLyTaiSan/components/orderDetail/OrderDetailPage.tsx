import * as React from 'react';
import { ProcessStepper } from './ProcessStepper';
import { OrderSummaryCard } from './OrderSummaryCard';
import { ActionToolbar } from './ActionToolbar';
import { OrderEditDialog } from './OrderEditDialog';
import { PaymentManagementTable } from './PaymentManagementTable';
import { AppButton, ConfirmDialog, DialogSection, NoticeBanner, StatusBadge, getStatusBadgeVariantFromOrderStatus } from '../common';
import { formatCurrency } from './utils/format';
import type { IOrderLineChange } from '../services/orderEditService';
import type { IOrderDetail } from './types';
import styles from './OrderDetailPage.module.scss';

export interface IOrderDetailPageProps {
  orderDetail?: IOrderDetail;
  isAdmin?: boolean;
  /** Admin đang xem đơn của người khác: không hiện hướng dẫn dành cho người mua. */
  isAdminView?: boolean;
  isActionProcessing?: boolean;
  onBack?: () => void;
  onConfirmPayment?: (orderId: string) => void;
  onConfirmHandover?: (orderId: string) => void;
  onEditOrder?: (orderId: string, changes: IOrderLineChange[]) => void;
}

type TOrderAdminAction = 'payment' | 'handover';

function getNextStepMessage(order: IOrderDetail): string {
  if (order.currentStep === 'Hoàn tất') {
    return 'Đơn hàng đã hoàn tất.';
  }

  if (order.currentStep === 'Bàn giao') {
    return 'Đơn đã được xác nhận thanh toán. Vui lòng chờ bàn giao tài sản.';
  }

  if (order.totalAmount <= 0) {
    return 'Đơn không phát sinh thanh toán. Vui lòng chờ ban quản trị xác nhận.';
  }

  const legalEntities: string[] = order.items
    .map((item) => item.legalEntity || '')
    .filter((value: string, index: number, values: string[]) => values.indexOf(value) === index);
  const splitNote: string =
    legalEntities.length > 1
      ? 'Đơn thuộc ' + String(legalEntities.length) + ' pháp nhân nên cần chuyển ' + String(legalEntities.length) + ' khoản riêng. '
      : '';

  return (
    'Bước tiếp theo: quét mã QR hoặc chuyển khoản theo thông tin bên dưới. ' +
    splitNote +
    'Giữ nguyên nội dung chuyển khoản để đơn được đối soát đúng.'
  );
}

export function OrderDetailPage(props: IOrderDetailPageProps): React.ReactElement {
  const [pendingAction, setPendingAction] = React.useState<TOrderAdminAction | undefined>(undefined);

  const [isEditing, setIsEditing] = React.useState<boolean>(false);

  if (!props.orderDetail) {
    return (
      <div className={styles.page}>
        Không có dữ liệu đơn hàng.
      </div>
    );
  }

  const orderDetail: IOrderDetail = props.orderDetail;

  function handleConfirmAction(): void {
    const action: TOrderAdminAction | undefined = pendingAction;
    setPendingAction(undefined);

    if (action === 'payment' && props.onConfirmPayment) {
      props.onConfirmPayment(orderDetail.orderId);
    }

    if (action === 'handover' && props.onConfirmHandover) {
      props.onConfirmHandover(orderDetail.orderId);
    }
  }

  const isPayment: boolean = pendingAction === 'payment';
  const confirmLabel: string = isPayment ? 'Xác nhận thanh toán' : 'Xác nhận bàn giao';

  return (
    <div className={styles.page}>
      <ProcessStepper currentStep={orderDetail.currentStep} />

      <header className={styles.pageHeader}>
        {props.onBack && (
          <AppButton variant="ghost" onClick={props.onBack}>
            Quay lại danh sách đơn
          </AppButton>
        )}
        <h1 className={styles.title}>Chi tiết Đơn hàng: {orderDetail.orderCode}</h1>
        <div className={styles.statusRow}>
          <StatusBadge
            label={orderDetail.paymentStatus}
            variant={getStatusBadgeVariantFromOrderStatus(orderDetail.paymentStatus, 'payment')}
          />
          <StatusBadge
            label={orderDetail.handoverStatus}
            variant={getStatusBadgeVariantFromOrderStatus(orderDetail.handoverStatus, 'handover')}
          />
        </div>
      </header>

      {!props.isAdminView && (
        <NoticeBanner variant={orderDetail.currentStep === 'Thanh toán' ? 'warning' : 'success'}>
          {getNextStepMessage(orderDetail)}
        </NoticeBanner>
      )}

      <OrderSummaryCard
        buyerName={orderDetail.buyerName}
        purchaseDate={orderDetail.purchaseDate}
        totalAmount={orderDetail.totalAmount}
      />

      <div className={styles.toolbarRow}>
        <ActionToolbar
          currentStep={orderDetail.currentStep}
          paymentStatus={orderDetail.paymentStatus}
          handoverStatus={orderDetail.handoverStatus}
          isAdmin={!!props.isAdmin}
          isProcessing={!!props.isActionProcessing}
          onConfirmPayment={function (): void {
            setPendingAction('payment');
          }}
          onConfirmHandover={function (): void {
            setPendingAction('handover');
          }}
          onEditOrder={
            props.isAdminView && props.onEditOrder
              ? function (): void {
                  setIsEditing(true);
                }
              : undefined
          }
        />
      </div>

      <div className={styles.tableSection}>
        <PaymentManagementTable items={orderDetail.items} isPaid={orderDetail.currentStep !== 'Thanh toán'} />
      </div>

      {isEditing && (
        <OrderEditDialog
          orderDetail={orderDetail}
          onDismiss={(): void => setIsEditing(false)}
          onSubmit={(changes: IOrderLineChange[]): void => {
            setIsEditing(false);

            if (props.onEditOrder) {
              props.onEditOrder(orderDetail.orderId, changes);
            }
          }}
        />
      )}

      <ConfirmDialog
        isOpen={!!pendingAction}
        title={confirmLabel}
        titleId="order-detail-action-dialog-title"
        onDismiss={(): void => setPendingAction(undefined)}
        secondaryAction={{ label: 'Hủy', onClick: (): void => setPendingAction(undefined) }}
        primaryAction={{ label: confirmLabel, onClick: handleConfirmAction, disabled: !!props.isActionProcessing }}
      >
        <DialogSection>
          Đơn <strong>{orderDetail.orderCode}</strong> của <strong>{orderDetail.buyerName}</strong>, tổng tiền{' '}
          <strong>{formatCurrency(orderDetail.totalAmount)}</strong>.
        </DialogSection>
        <DialogSection warning>
          {isPayment
            ? 'Đơn sẽ chuyển sang đã thanh toán, chờ bàn giao. Người mua có thể nhận được email thông báo.'
            : 'Đơn sẽ chuyển sang đã bàn giao. Người mua có thể nhận được email thông báo.'}
        </DialogSection>
      </ConfirmDialog>
    </div>
  );
}
